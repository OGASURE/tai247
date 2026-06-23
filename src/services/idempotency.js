const crypto = require('crypto');
const pino = require('pino');
const config = require('../config/env');

const logger = pino({ level: config.LOG_LEVEL || 'info' });
const HASH_LENGTH = 64;

/**
 * Normalize one idempotency key part.
 * @param {unknown} part
 * @param {number} index
 * @returns {string}
 */
function normalizePart(part, index) {
  if (part === null || part === undefined) {
    throw new Error(`idempotency part at index ${index} is null or undefined`);
  }

  const value = String(part).trim().toLowerCase();

  if (!value) {
    throw new Error(`idempotency part at index ${index} is empty`);
  }

  return value;
}

/**
 * Generate a deterministic SHA-256 idempotency key.
 * @param {unknown[]} parts
 * @returns {string}
 */
function generateIdempotencyKey(parts) {
  try {
    if (!Array.isArray(parts) || parts.length === 0) {
      throw new Error('parts must be a non-empty array');
    }

    const normalized = parts.map((part, index) => normalizePart(part, index)).join(':');

    const key = crypto.createHash('sha256').update(normalized).digest('hex');

    if (key.length !== HASH_LENGTH) {
      throw new Error(`generated idempotency key length is invalid: ${key.length}`);
    }

    logger.debug({ partCount: parts.length }, 'Generated idempotency key');
    return key;
  } catch (error) {
    logger.error(
      {
        partCount: Array.isArray(parts) ? parts.length : 0,
        error: error.message
      },
      'Idempotency key generation failed'
    );
    throw error;
  }
}

/**
 * @param {string|number} jobId
 * @param {string} service
 * @returns {string}
 */
function getJobIdempotencyKey(jobId, service) {
  return generateIdempotencyKey(['bullmq', service, jobId]);
}

/**
 * @param {string} reference
 * @returns {string}
 */
function getPaystackIdempotencyKey(reference) {
  return generateIdempotencyKey(['paystack', reference]);
}

/**
 * @param {string} messageId
 * @param {string} userId
 * @param {string} service
 * @returns {string}
 */
function getWhatsAppIdempotencyKey(messageId, userId, service) {
  return generateIdempotencyKey(['whatsapp', messageId, userId, service]);
}

/**
 * @param {string} userId
 * @param {string} cvType
 * @param {string} sourceMessageId
 * @returns {string}
 */
function getCVGenerationIdempotencyKey(userId, cvType, sourceMessageId) {
  return generateIdempotencyKey(['cv', userId, cvType, sourceMessageId]);
}

/**
 * @param {string} userId
 * @param {string} period
 * @returns {string}
 */
function getLedgerGenerationIdempotencyKey(userId, period) {
  return generateIdempotencyKey(['ledger', userId, period]);
}

/**
 * @param {string} userId
 * @param {string} ticketType
 * @param {string} sourceMessageId
 * @returns {string}
 */
function getSupportTicketIdempotencyKey(userId, ticketType, sourceMessageId) {
  return generateIdempotencyKey(['support', userId, ticketType, sourceMessageId]);
}

module.exports = {
  generateIdempotencyKey,
  getJobIdempotencyKey,
  getPaystackIdempotencyKey,
  getWhatsAppIdempotencyKey,
  getCVGenerationIdempotencyKey,
  getLedgerGenerationIdempotencyKey,
  getSupportTicketIdempotencyKey
};
