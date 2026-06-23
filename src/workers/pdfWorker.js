const { Queue, Worker } = require('bullmq');
const pino = require('pino');
const config = require('../config/env');

const { generateCV } = require('../services/groqClient');
const { generatePDFPreview, generatePDFClean } = require('../services/pdfGenerator');
const { sendWhatsAppMessage, sendWhatsAppDocument } = require('../services/whatsappSender');

const {
  getOrCreateUser,
  saveCV,
  updateCVStatus,
  recordAICost,
  refundWallet,
  getCVTemplates
} = require('../config/database');

const { checkAndSetIdempotency, setUserState } = require('../config/redis');
const { getWhatsAppIdempotencyKey } = require('../services/idempotency');

const logger = pino({
  level: config.LOG_LEVEL || 'info',
  ...(process.env.NODE_ENV !== 'production' && {
    transport: {
      target: 'pino-pretty',
      options: { colorize: true, translateTime: 'SYS:standard' }
    }
  })
});

function getRedisConnection() {
  if (config.REDIS_URL) {
    return { url: config.REDIS_URL };
  }
  return {
    host: config.REDIS_HOST || 'localhost',
    port: Number(config.REDIS_PORT || 6379),
    password: config.REDIS_PASSWORD || undefined
  };
}

const connection = getRedisConnection();

const pdfQueue = new Queue('pdf-jobs', {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 5000 },
    timeout: 120000,
    removeOnComplete: { count: 1000 },
    removeOnFail: { count: 5000 }
  }
});

async function addJob(name, data, options = {}) {
  if (!name || typeof name !== 'string') {
    throw new Error('Job name must be a non-empty string');
  }
  return pdfQueue.add(name, data, options);
}

function detectTemplateTierFromInput(userInput = '') {
  const lowerInput = String(userInput).toLowerCase();
  const executivePattern = /\b(executive)\s+(cv|resume|tier)\b/i;
  const premiumPattern = /\b(premium)\s+(cv|resume|tier)\b/i;
  if (executivePattern.test(lowerInput)) return 'executive';
  if (premiumPattern.test(lowerInput)) return 'premium';
  return 'basic';
}

async function handleCVGenerationJob(job) {
  const { from, userId, userInput, messageId } = job.data || {};

  if (!from || !userId || !userInput || !messageId) {
    throw new Error('Invalid cv-generation payload');
  }

  await job.updateProgress(10);

  const idempotencyKey = getWhatsAppIdempotencyKey(messageId, userId, 'cv_generation');

  try {
    await checkAndSetIdempotency(idempotencyKey, 86400);
  } catch (error) {
    if (error.message === 'Request already processed' || error.code === 'DUPLICATE_REQUEST') {
      logger.info({ jobId: job.id, messageId }, 'Duplicate CV generation job ignored');
      return { success: false, reason: 'duplicate_job' };
    }
    throw error;
  }

  await job.updateProgress(20);

  const user = await getOrCreateUser(from);

  // Preview generation is allowed. Payment controls clean CV delivery.

  await sendWhatsAppMessage(from, '📄 Building your CV now...');
  await job.updateProgress(30);

  const startTime = Date.now();
  const cvData = await generateCV(userInput);

  if (!cvData || typeof cvData !== 'object') {
    throw new Error('Invalid cv_data structure from AI');
  }

  await recordAICost(
    userId,
    'cv_builder',
    'groq_llama_3.3',
    cvData.input_tokens || 0,
    cvData.output_tokens || 0,
    0.005,
    Date.now() - startTime
  );

  await job.updateProgress(50);

  let templateTier = String(cvData.template_tier || detectTemplateTierFromInput(userInput)).toLowerCase();

  const validTiers = ['basic', 'premium', 'executive'];
  if (!validTiers.includes(templateTier)) {
    templateTier = 'basic';
  }

  const templates = await getCVTemplates({ enabledOnly: true });

  if (!templates.length) {
    throw new Error('No enabled CV templates configured');
  }

  const firstPreview = await generatePDFPreview(cvData, userId, templates[0]);

  if (!firstPreview?.url) {
    throw new Error('Preview PDF URL missing');
  }

  await job.updateProgress(70);

  const cvRecord = await saveCV(userId, cvData, firstPreview.url, templates[0].tier);
  const shortId = cvRecord.id.slice(0, 8);

  await job.updateProgress(80);

  await sendWhatsAppMessage(
    from,
    `✅ Your CV draft is ready!\n\n` +
      `🔑 Reference: ${shortId}\n\n` +
      `Please review the styles below and reply with the number of the one you want.`
  );

  for (let i = 0; i < templates.length; i++) {
    const template = templates[i];
    const preview = i === 0 ? firstPreview : await generatePDFPreview(cvData, userId, template);

    await sendWhatsAppDocument(
      from,
      preview.url,
      `CV_Style_${i + 1}_${template.id}_Preview.pdf`
    );

    await sendWhatsAppMessage(
      from,
      `${i + 1}. ${template.name}\n` +
        `💰 ₦${Number(template.price).toLocaleString()}\n` +
        `Reply ${i + 1} to choose this style.`
    );
  }

  await setUserState(from, 'pending_cv_template', { cvId: cvRecord.id, shortId }, 3600);

  await job.updateProgress(100);

  return {
    success: true,
    cvId: cvRecord.id,
    templateTier
  };
}

async function handleCleanPDFJob(job) {
  const { from, userId, cvId, cvData, price, template } = job.data || {};

  if (!from || !userId || !cvId || !cvData) {
    throw new Error('Invalid pdf-clean payload');
  }

  await job.updateProgress(10);

  try {
    const clean = await generatePDFClean(cvData, userId, cvId, template || {});

    if (!clean?.url) {
      throw new Error('Clean PDF URL missing');
    }

    await job.updateProgress(50);

    await updateCVStatus(cvId, 'paid', clean.url);

    await job.updateProgress(70);

    await sendWhatsAppDocument(from, clean.url, `CV_${cvId.slice(0, 8)}.pdf`);
    await sendWhatsAppMessage(from, '✅ Your clean CV is ready.');

    await job.updateProgress(100);

    return {
      success: true,
      cvId,
      url: clean.url
    };
  } catch (error) {
    logger.error(
      { error: error.message, cvId, userId, templateId: template?.id, stack: error.stack },
      'Clean PDF generation failed after payment'
    );

    if (price) {
      try {
        await refundWallet(userId, price, 'cv_delivery_failure', cvId);
        await sendWhatsAppMessage(
          from,
          '❌ Delivery failed. Your payment has been refunded. Please try again.'
        );
      } catch (refundError) {
        logger.error(
          { refundError: refundError.message, userId, price, cvId },
          'CRITICAL: Refund failed - manual intervention required'
        );
        await sendWhatsAppMessage(
          from,
          `❌ Delivery failed. Please contact support. Reference: ${cvId.slice(0, 8)}`
        );
      }
    } else {
      await sendWhatsAppMessage(
        from,
        '❌ Failed to generate your clean CV. Please contact support.'
      );
    }

    throw error;
  }
}

const pdfWorker = new Worker(
  'pdf-jobs',
  async (job) => {
    logger.info({ jobId: job.id, name: job.name }, 'Processing worker job');

    if (job.name === 'cv-generation') {
      return handleCVGenerationJob(job);
    }

    if (job.name === 'pdf-clean') {
      return handleCleanPDFJob(job);
    }

    throw new Error(`Unsupported job name: ${job.name}`);
  },
  {
    connection,
    concurrency: Number(config.PDF_QUEUE_CONCURRENCY || 2),
    limiter: { max: 5, duration: 10000 }
  }
);

pdfWorker.on('completed', (job) => {
  logger.info({ jobId: job.id, name: job.name }, 'Worker job completed');
});

pdfWorker.on('failed', async (job, err) => {
  logger.error({ jobId: job?.id, name: job?.name, error: err.message }, 'Worker job failed');

  if (job?.name === 'cv-generation' && job?.attemptsMade >= (job?.opts?.attempts || 3) && job?.data?.from) {
    try {
      await sendWhatsAppMessage(
        job.data.from,
        '❌ CV generation failed after multiple attempts. Please try again or type "AGENT" for help.'
      );
    } catch (notifyError) {
      logger.error({ notifyError: notifyError.message }, 'Failed to notify user of job failure');
    }
  }
});

pdfWorker.on('progress', (job, progress) => {
  logger.debug({ jobId: job.id, name: job.name, progress }, 'Worker job progress');
});

async function gracefulShutdown(signal) {
  logger.info({ signal }, 'Closing PDF worker and queue...');

  try {
    await pdfWorker.close();
    await pdfQueue.close();
    logger.info('PDF worker and queue closed successfully');
    process.exit(0);
  } catch (error) {
    logger.error({ error: error.message }, 'Error closing PDF worker');
    process.exit(1);
  }
}

process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);

logger.info('PDF/CV worker started');

module.exports = {
  pdfQueue,
  pdfWorker,
  addJob
};
