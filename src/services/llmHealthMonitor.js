const logger = require('../utils/logger');

let groqFailures = 0;
let geminiFailures = 0;
let lastAlertAt = 0;

function recordGroqFailure(error) {
  groqFailures += 1;
  logger.error({ count: groqFailures, error }, 'GROQ_DOWN');
}

function recordGeminiFailure(error) {
  geminiFailures += 1;
  logger.error({ count: geminiFailures, error }, 'GEMINI_DOWN');
}

function resetGroq() {
  groqFailures = 0;
}

function resetGemini() {
  geminiFailures = 0;
}

function bothDown() {
  return groqFailures >= 1 && geminiFailures >= 1;
}

function shouldAlert(intervalMs = 10 * 60 * 1000) {
  const now = Date.now();
  if (now - lastAlertAt < intervalMs) return false;
  lastAlertAt = now;
  return true;
}

module.exports = {
  recordGroqFailure,
  recordGeminiFailure,
  resetGroq,
  resetGemini,
  bothDown,
  shouldAlert
};
