const { getUserState, getUserLastAction } = require('../config/redis');
const { getLedgerEntries } = require('../config/database');
const logger = require('../utils/logger');

async function loadConversationContext(from, user, message) {
  try {
    const workflowState = await getUserState(from);
    const lastAction = await getUserLastAction(from);

    let recentEntries = [];
    try {
      recentEntries = await getLedgerEntries(user.id, 10);
    } catch (_) {}

    return {
      from,
      user,
      message,
      workflowState: workflowState || null,
      lastAction: lastAction || null,
      recentEntries: recentEntries || [],
      timestamp: Date.now()
    };
  } catch (error) {
    logger.error({ error: error.message, from: from?.slice?.(-6) }, 'Context load failed');

    return {
      from,
      user,
      message,
      workflowState: null,
      lastAction: null,
      recentEntries: [],
      timestamp: Date.now()
    };
  }
}

module.exports = { loadConversationContext };
