const logger = require('../utils/logger');

async function reviewActionResult(intent, executionResult, context) {
  try {
    if (!executionResult || executionResult.success === false) {
      return {
        approved: false,
        reason: executionResult?.error || 'Execution failed',
        response: executionResult?.message || '❌ I could not complete that action.'
      };
    }

    return {
      approved: true,
      reason: 'Native action completed',
      response: executionResult.message || null
    };
  } catch (error) {
    logger.error({ error: error.message }, 'Action review failed');

    return {
      approved: false,
      reason: 'Review failed',
      response: '❌ I could not safely confirm that action.'
    };
  }
}

module.exports = { reviewActionResult };
