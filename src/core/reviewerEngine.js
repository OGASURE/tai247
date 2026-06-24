const { reviewLedgerAction } = require('../services/groqClient');
const logger = require('../utils/logger');

async function reviewNativeAction({ userMessage, intent, executionResult, context }) {
  try {
    if (!executionResult || executionResult.success === false) {
      return {
        approved: false,
        reason: executionResult?.error || 'Native execution failed',
        response: executionResult?.message || '❌ I could not complete that action.'
      };
    }

    if (String(intent.intent || '').startsWith('ledger_')) {
      const review = await reviewLedgerAction({
        userMessage,
        intendedAction: intent,
        candidateEntries: context.recentEntries || [],
        plannedAction: executionResult
      });

      if (review && review.approved === false) {
        return {
          approved: false,
          reason: review.reason || 'Reviewer rejected action',
          response: review.user_reply || 'I need to double-check that action.'
        };
      }
    }

    return {
      approved: true,
      reason: 'Approved',
      response: executionResult.message || null
    };
  } catch (error) {
    logger.error({ error: error.message }, 'Reviewer engine failed');

    return {
      approved: true,
      reason: 'Reviewer failed open for non-destructive continuity',
      response: executionResult?.message || null
    };
  }
}

module.exports = { reviewNativeAction };
