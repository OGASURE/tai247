const { loadConversationContext } = require('./contextLoader');
const { routeIntent } = require('../services/intentRouter');
const { executeIntent } = require('./intentExecutor');
const { reviewActionResult } = require('./actionReviewer');
const { safeSendMessage } = require('../utils/messageHelpers');
const logger = require('../utils/logger');

async function routeConversationTurn({ from, user, message, messageId, intent }) {
  try {
    const context = await loadConversationContext(from, user, message);

    const resolvedIntent =
      intent ||
      await routeIntent(message, context);

    if (!resolvedIntent) {
      return {
        success: false,
        error: 'Intent resolution failed'
      };
    }

    const executionResult = await executeIntent(resolvedIntent, context);
    const review = await reviewActionResult(resolvedIntent, executionResult, context);

    if (!review.approved) {
      await safeSendMessage(from, review.response || '❌ Action not approved.', 'conversation_review_rejected');
      return { success: false, intent: resolvedIntent, executionResult, review };
    }

    if (review.response) {
      await safeSendMessage(from, review.response, 'conversation_turn_done');
    }

    return { success: true, intent: resolvedIntent, executionResult, review };
  } catch (error) {
    logger.error({ error: error.message, from: from?.slice?.(-6), stack: error.stack }, 'Conversation router failed');
    await safeSendMessage(from, '❌ Something went wrong. Please try again.', 'conversation_router_failed');
    return { success: false, error: error.message };
  }
}

module.exports = { routeConversationTurn };
