const { sendWhatsAppMessage } = require('../services/whatsappSender');
const logger = require('./logger');

class DuplicateJobError extends Error {
  constructor(message) {
    super(message);
    this.name = 'DuplicateJobError';
    this.code = 'DUPLICATE_JOB';
  }
}

function formatWalletBalance(balance) {
  const num = Number(balance);
  return Number.isFinite(num) ? num.toLocaleString() : '0';
}

function isValidShortId(id) {
  return typeof id === 'string' && /^[a-zA-Z0-9-]{6,12}$/.test(id);
}

async function safeSendMessage(to, message, context = 'message') {
  if (!to) {
    logger.warn({ context }, 'No recipient provided for safeSendMessage');
    return null;
  }
  try {
    return await sendWhatsAppMessage(to, message);
  } catch (error) {
    logger.error({ to: String(to).slice(-6), error: error.message, context }, 'Failed to send WhatsApp message');
    return null;
  }
}

async function safeQueueAdd(queue, name, data, options) {
  if (!queue) {
    throw new Error('Queue unavailable');
  }
  try {
    return await queue.add(name, data, options);
  } catch (error) {
    if (error.message && error.message.includes('already exists')) {
      logger.warn({ jobId: options.jobId, error: error.message }, 'Duplicate job detected');
      throw new DuplicateJobError(`Job ${options.jobId} already exists`);
    }
    throw error;
  }
}

module.exports = {
  DuplicateJobError,
  formatWalletBalance,
  isValidShortId,
  safeSendMessage,
  safeQueueAdd
};
