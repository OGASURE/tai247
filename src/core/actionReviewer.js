const logger = require('../utils/logger');

async function reviewActionResult(intent, executionResult, context) {
  try {
    if (!executionResult) {
      return {
        approved: true,
        response: 'I understood, but I could not complete that action yet.'
      };
    }

    if (executionResult.sentToUser) {
      return { approved: true, response: null };
    }

    if (executionResult.status === 'executed') {
      return { approved: true, response: executionResult.message || null };
    }

    if (executionResult.status === 'needs_user_clarification') {
      return {
        approved: true,
        response: executionResult.message || executionResult.clarification || 'Please clarify what I should do.'
      };
    }

    if (executionResult.status === 'needs_llm_resolution') {
      return {
        approved: true,
        response: executionResult.message || 'I need one more detail before I can do that.'
      };
    }

    if (executionResult.status === 'failed') {
      return {
        approved: true,
        response: executionResult.message || 'I could not complete that action.'
      };
    }

    if (executionResult.success === false) {
      return {
        approved: true,
        response: executionResult.message || executionResult.error || 'I could not complete that action.'
      };
    }

    return {
      approved: true,
      response: executionResult.message || null
    };
  } catch (error) {
    logger.error({ error: error.message }, 'Action review failed');
    return {
      approved: true,
      response: 'I could not safely complete that action.'
    };
  }
}

module.exports = { reviewActionResult };
