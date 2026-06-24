const { routeConversationIntent } = require('./conversationIntentRouter');

async function routeIntent(message, context) {
  return await routeConversationIntent({
    userMessage: message,
    workflowState: context.workflowState,
    lastAction: context.lastAction,
    recentEntries: context.recentEntries || []
  });
}

module.exports = { routeIntent };
