const { setUserState, getUserState, deleteUserState } = require('../config/redis');
const { safeSendMessage } = require('../utils/messageHelpers');

const END = new Set(['end', 'cancel', 'stop', 'quit']);

function sessionState(agent) {
  return `agent_session:${agent.id}`;
}

function agentName(agent) {
  return agent.name || agent.display_name || 'Assistant';
}

class GenericWorkflowAgent {
  async process(from, user, message, messageId, agent) {
    const text = String(message || '').trim();
    const lower = text.toLowerCase();
    const stateKey = sessionState(agent);

    const state = await getUserState(from);

    if (END.has(lower)) {
      await deleteUserState(from);
      await safeSendMessage(from, `✅ ${agentName(agent)} session ended.`, 'generic_agent_ended');
      return true;
    }

    if (!state || state.state !== stateKey) {
      await setUserState(from, stateKey, {
        agentId: agent.id,
        workflowType: agent.workflow_type || 'generic',
        entries: [],
        startedAt: Date.now()
      }, 86400);

      await safeSendMessage(
        from,
        agent.welcome_message || `👋 Hi! I am ${agentName(agent)}. How can I help you?`,
        'generic_agent_started'
      );
      return true;
    }

    const entries = Array.isArray(state.data?.entries) ? state.data.entries : [];
    const nextEntries = [...entries, text].filter(Boolean).slice(-20);

    await setUserState(from, stateKey, {
      ...state.data,
      entries: nextEntries,
      updatedAt: Date.now()
    }, 86400);

    await safeSendMessage(
      from,
      `${agentName(agent)} has noted that.\n\nThis agent is registered, but its full workflow is not yet connected.`,
      'generic_agent_ack'
    );

    return true;
  }
}

module.exports = new GenericWorkflowAgent();
