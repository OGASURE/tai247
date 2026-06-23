const axios = require('axios');
const crypto = require('crypto');
const config = require('../config/env');
const pino = require('pino');

const logger = pino({ level: config.LOG_LEVEL || 'info' });

const GATEWAY_URL = config.WABA_GATEWAY_URL || 'http://127.0.0.1:7910';
const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 1000;

// =====================================================
// SAFE PHONE NUMBER MASKING
// =====================================================
function maskPhoneNumber(to) {
  const safeTo = String(to || 'unknown');
  if (safeTo === 'unknown') return 'unknown';
  if (safeTo.length <= 6) return '***';
  return safeTo.slice(-6);
}

// =====================================================
// GENERATE IDEMPOTENCY KEY
// =====================================================
function generateIdempotencyKey(operation, to, reference) {
  const combined = `${operation}:${to}:${reference}:${Date.now()}`;
  return crypto.createHash('sha256').update(combined).digest('hex').substring(0, 32);
}

// =====================================================
// HTTP REQUEST WITH RETRY AND IDEMPOTENCY
// =====================================================
async function requestWithRetry(payload, maxRetries = MAX_RETRIES) {
  let lastError;
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const response = await axios.post(`${GATEWAY_URL}/send`, payload, {
        timeout: 30000,
        headers: {
          'Content-Type': 'application/json',
          'X-Idempotency-Key': payload.idempotencyKey
        }
      });
      
      if (!response.data) {
        throw new Error('Empty response from gateway');
      }
      
      if (response.data.success === false) {
        throw new Error(response.data.error || 'Gateway rejected request');
      }
      
      logger.debug({ 
        attempt, 
        to: maskPhoneNumber(payload.to),
        messageId: response.data?.message_id 
      }, 'Gateway request succeeded');
      
      return response.data;
    } catch (error) {
      lastError = error;
      const isRetryable = error.code === 'ECONNREFUSED' || 
                          error.code === 'ECONNRESET' ||
                          error.code === 'ETIMEDOUT' ||
                          error.response?.status === 502 ||
                          error.response?.status === 503 ||
                          error.response?.status === 504;
      
      if (isRetryable && attempt < maxRetries) {
        const delay = RETRY_DELAY_MS * Math.pow(2, attempt - 1);
        logger.warn({ 
          attempt, 
          maxRetries, 
          delay, 
          to: maskPhoneNumber(payload.to),
          error: error.message 
        }, 'Gateway request failed, retrying');
        await new Promise(resolve => setTimeout(resolve, delay));
      } else {
        logger.error({ 
          attempt, 
          to: maskPhoneNumber(payload.to),
          error: error.message,
          stack: error.stack
        }, 'Gateway request failed permanently');
        throw error;
      }
    }
  }
  throw lastError;
}

// =====================================================
// SEND TEXT MESSAGE
// =====================================================
async function sendWhatsAppMessage(to, message) {
  if (!to || !message) {
    throw new Error('Both "to" and "message" are required');
  }
  
  const payload = {
    to: to,
    text: message,
    project_source: 'TAI247',
    idempotencyKey: generateIdempotencyKey('text', to, crypto.createHash('md5').update(message).digest('hex'))
  };
  
  logger.info({ to: maskPhoneNumber(to), messageLength: message.length }, 'Sending WhatsApp message');
  
  return await requestWithRetry(payload);
}

// =====================================================
// SEND DOCUMENT
// =====================================================
async function sendWhatsAppDocument(to, documentUrl, filename, caption = null) {
  if (!to || !documentUrl || !filename) {
    throw new Error('to, documentUrl, and filename are required');
  }
  
  const payload = {
    to: to,
    type: 'document',
    document: { url: documentUrl, filename: filename },
    project_source: 'TAI247',
    idempotencyKey: generateIdempotencyKey('document', to, filename)
  };
  if (caption) payload.caption = caption;
  
  logger.info({ to: maskPhoneNumber(to), filename }, 'Sending WhatsApp document');
  
  return await requestWithRetry(payload);
}

// =====================================================
// SEND IMAGE
// =====================================================
async function sendWhatsAppImage(to, imageUrl, caption = null) {
  if (!to || !imageUrl) {
    throw new Error('to and imageUrl are required');
  }
  
  const payload = {
    to: to,
    type: 'image',
    image: { url: imageUrl },
    project_source: 'TAI247',
    idempotencyKey: generateIdempotencyKey('image', to, imageUrl.split('/').pop() || 'image')
  };
  if (caption) payload.caption = caption;
  
  logger.info({ to: maskPhoneNumber(to) }, 'Sending WhatsApp image');
  
  return await requestWithRetry(payload);
}

// =====================================================
// SEND BUTTONS
// =====================================================
async function sendWhatsAppButtons(to, text, buttons) {
  if (!to || !text || !buttons || buttons.length === 0) {
    throw new Error('to, text, and buttons array are required');
  }
  
  const payload = {
    to: to,
    type: 'interactive',
    interactive: {
      type: 'button',
      body: { text: text.substring(0, 1024) },
      action: {
        buttons: buttons.slice(0, 3).map((btn, idx) => ({
          type: 'reply',
          reply: { id: `btn_${idx}`, title: btn.substring(0, 20) }
        }))
      }
    },
    project_source: 'TAI247',
    idempotencyKey: generateIdempotencyKey('buttons', to, crypto.createHash('md5').update(text).digest('hex'))
  };
  
  logger.info({ to: maskPhoneNumber(to), buttonCount: buttons.length }, 'Sending WhatsApp buttons');
  
  return await requestWithRetry(payload);
}

// =====================================================
// SEND LIST
// =====================================================
async function sendWhatsAppList(to, title, body, sections) {
  if (!to || !title || !body || !sections || sections.length === 0) {
    throw new Error('to, title, body, and sections array are required');
  }
  
  const payload = {
    to: to,
    type: 'interactive',
    interactive: {
      type: 'list',
      header: { text: title.substring(0, 60) },
      body: { text: body.substring(0, 1024) },
      action: { sections: sections }
    },
    project_source: 'TAI247',
    idempotencyKey: generateIdempotencyKey('list', to, crypto.createHash('md5').update(title + body).digest('hex'))
  };
  
  logger.info({ to: maskPhoneNumber(to), sectionCount: sections.length }, 'Sending WhatsApp list');
  
  return await requestWithRetry(payload);
}

// =====================================================
// HEALTH CHECK FOR GATEWAY
// =====================================================
async function checkGatewayHealth() {
  try {
    const response = await axios.get(`${GATEWAY_URL}/health`, { timeout: 5000 });
    return response.status === 200;
  } catch (error) {
    logger.error({ error: error.message, gatewayUrl: GATEWAY_URL }, 'Gateway health check failed');
    return false;
  }
}

module.exports = {
  sendWhatsAppMessage,
  sendWhatsAppDocument,
  sendWhatsAppImage,
  sendWhatsAppButtons,
  sendWhatsAppList,
  checkGatewayHealth
};
