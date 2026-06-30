const { loadConversationContext } = require('./contextLoader');
const { routeIntent } = require('../services/intentRouter');
const { executeIntent } = require('./intentExecutor');
const { reviewActionResult } = require('./actionReviewer');
const { safeSendMessage } = require('../utils/messageHelpers');
const logger = require('../utils/logger');
const { deleteUserState, getUserState } = require('../config/redis');
const { sendMainMenu } = require('../services/whatsappMenuService');
const { handleIdentityCommand } = require('../services/identityEngine/commandRouter');
const { handleMyBizRouter } = require('../services/identityEngine/myBizRouter');
const { handleQrProductRouter } = require('../services/qrPlatform/qrProductRouter');
const { markHomeMenu, handleHomeMenuChoice } = require('../services/whatsappHomeRouter');
const { isMainMenuTrigger } = require('../services/mainMenuTrigger');
const { isLedgerIntent, looksLikeBusinessRecordMessage, unknownFallbackMessage } = require('../services/businessRecordGuard');

async function routeConversationTurn({ from, user, message, messageId, intent }) {
  try {
    const text = String(message || '').trim();

    // Absolute branded home trigger. This must beat ledger, CV, receipts, LLM, and pending states.
    if (isMainMenuTrigger(text)) {
      await deleteUserState(from);
      await sendMainMenu(from);
      await markHomeMenu(from);
      logger.info({ from, state: await getUserState(from) }, 'TAITAI_STATE_AFTER_MARK');
      return { success: true, source: 'main_menu_trigger' };
    }

    // QR Studio state and commands must beat Home, MyBiz, ledger and LLM.
    const qrProduct = await handleQrProductRouter({ user, from, message });
    if (qrProduct?.handled) {
      if (qrProduct.message) {
        await safeSendMessage(from, qrProduct.message, 'qr_product_router');
      }
      return { success: true, qrProduct };
    }

    // Main menu choices must beat ledger/LLM after TAITAI.
    const homeChoice = await handleHomeMenuChoice({ user, from, message });
    if (homeChoice?.handled) {
      if (homeChoice.message) {
        await safeSendMessage(from, homeChoice.message, 'home_menu_choice');
      }
      return { success: true, homeChoice };
    }

    // MyBiz journey must beat ledger/LLM.
    const myBiz = await handleMyBizRouter({ user, from, message });
    if (myBiz?.handled) {
      if (myBiz.message) {
        await safeSendMessage(from, myBiz.message, 'mybiz_router');
      }
      return { success: true, myBiz };
    }

    const context = await loadConversationContext(from, user, message);

    // Hard business identity commands must beat ledger/LLM.
    const identityCommand = await handleIdentityCommand({ user, message, from });
    if (identityCommand?.handled) {
      await safeSendMessage(from, identityCommand.message, 'identity_command');
      return { success: true, identityCommand };
    }

    const resolvedIntent =
      intent ||
      await routeIntent(message, context);

    if (!resolvedIntent) {
      return {
        success: false,
        error: 'Intent resolution failed'
      };
    }

    if (isLedgerIntent(resolvedIntent) && !looksLikeBusinessRecordMessage(message)) {
      await safeSendMessage(from, unknownFallbackMessage(), 'unknown_request_fallback');
      return {
        success: true,
        source: 'business_record_guard',
        guardedIntent: resolvedIntent
      };
    }

    if (resolvedIntent?.success === false || resolvedIntent?.status === 'planner_failed') {
      return {
        success: false,
        intent: resolvedIntent,
        executionResult: {
          success: false,
          message:
            'I did not understand that yet.\n\n' +
            'Send TAITAI to return to TAI Workspace.'
        }
      };
    }

    const executionResult = await executeIntent(resolvedIntent, context);
    const review = await reviewActionResult(resolvedIntent, executionResult, context);

    if (!review.approved) {
      await safeSendMessage(
        from,
        review.response || 'I could not complete that.\n\nSend TAITAI to return to TAI Workspace.',
        'conversation_review_rejected'
      );
      return { success: false, intent: resolvedIntent, executionResult, review };
    }

    if (review.response) {
      await safeSendMessage(from, review.response, 'conversation_turn_done');
    }

    return { success: true, intent: resolvedIntent, executionResult, review };
  } catch (error) {
    logger.error({ error: error.message, from: from?.slice?.(-6), stack: error.stack }, 'Conversation router failed');
    await safeSendMessage(from, '❌ Something went wrong. Send TAITAI to return to TAI Workspace.', 'conversation_router_failed');
    return { success: false, error: error.message };
  }
}

module.exports = { routeConversationTurn };
