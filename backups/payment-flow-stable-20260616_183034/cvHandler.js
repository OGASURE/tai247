const { getFeatureFlag } = require('../config/database');
const { getQueue } = require('../config/queue');
const { safeSendMessage, safeQueueAdd } = require('../utils/messageHelpers');
const config = require('../config/env');
const logger = require('../utils/logger');

async function handleCVIntent(from, user, userInput, messageId, cvFeature) {
  if (!cvFeature?.is_enabled) {
    await safeSendMessage(from, '📄 CV service is temporarily unavailable. Please try again later.', 'cv_disabled');
    return;
  }

  // Preview generation is allowed. Payment controls clean CV delivery.

  try {
    const queue = getQueue();
    if (!queue) throw new Error('Queue unavailable');
    await safeQueueAdd(
      queue,
      'cv-generation',
      { from, userId: user.id, userInput, messageId },
      { jobId: `cv-generation-${String(messageId).replace(/[^a-zA-Z0-9_-]/g, '-')}` }
    );
  } catch (queueError) {
    logger.error({ queueError: queueError.message, messageId }, 'Failed to queue CV generation');
    await safeSendMessage(from, '❌ CV service is busy. Please try again shortly.', 'cv_queue_failed');
    return;
  }

  await safeSendMessage(from, '📄 Your CV is being generated. You will receive it shortly.', 'cv_queued');
}

module.exports = { handleCVIntent };
