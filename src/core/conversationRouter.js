const { loadConversationContext } = require('./contextLoader');
const { routeIntent } = require('../services/intentRouter');
const { executeIntent } = require('./intentExecutor');
const { reviewActionResult } = require('./actionReviewer');
const { safeSendMessage } = require('../utils/messageHelpers');
const logger = require('../utils/logger');
const { deleteUserState } = require('../config/redis');


function looksLikeNewTransaction(text = '') {
  const t = String(text || '').toLowerCase();
  const hasAction = /\b(sold|sell|sale|bought|buy|expense|paid|don sell|bin sell|na now|i sold|i bought)\b/i.test(t);
  const numbers = t.match(/\d[\d,]*(?:\.\d+)?/g) || [];
  return hasAction && numbers.length >= 2;
}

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

    if (resolvedIntent?.success === false || resolvedIntent?.status === 'planner_failed') {
      return {
        success: false,
        intent: resolvedIntent,
        executionResult: {
          success: false,
          message: '📋 TAI247 Commands\n\n🎯 CV Builder\n* "cv" - Build your CV\n* "pay REFERENCE" - Pay for CV\n\n📒 Ledger\n* "sales" - Record sale\n* "expense" - Record expense\n* "report" - View summary\n\n📝 Other\n* "cover letter" - Coming soon\n* "receipt" - Coming soon\n* "agent" - Talk to support\n\n⚙️ Technical maintenance mode. AI services will be back shortly.'
        }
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
