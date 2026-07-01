const logger = require('../../../utils/logger');

const subscribers = new Map();

function subscribeScanEvent(name, handler) {
  if (!name || typeof handler !== 'function') {
    throw new Error('Scan event subscriber requires name and handler');
  }

  subscribers.set(name, handler);
  logger.info({ subscriber: name }, 'QR scan subscriber registered');
}

function getScanSubscribers() {
  return Array.from(subscribers.keys());
}

async function dispatchScanEvent(event = {}) {
  const results = [];

  for (const [name, handler] of subscribers.entries()) {
    try {
      const result = await Promise.resolve(handler(event));
      results.push({ name, success: true, result });
    } catch (error) {
      logger.error({ subscriber: name, code: event?.qr?.code, error: error.message }, 'QR scan subscriber failed');
      results.push({ name, success: false, error: error.message });
    }
  }

  return results;
}

module.exports = {
  subscribeScanEvent,
  dispatchScanEvent,
  getScanSubscribers
};
