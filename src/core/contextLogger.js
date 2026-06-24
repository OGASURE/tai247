const logger = require('../utils/logger');

async function logConversationTurn(data) {
  try {
    logger.info({
      event: 'conversation_turn',
      from: data.from?.slice?.(-6),
      userMessage: data.userMessage,
      intent: data.intent,
      executionResult: data.executionResult,
      review: data.review
    }, 'Conversation turn logged');
  } catch (_) {}
}

module.exports = { logConversationTurn };
