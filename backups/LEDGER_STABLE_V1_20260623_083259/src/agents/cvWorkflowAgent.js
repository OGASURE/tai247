const { setUserState, getUserState, deleteUserState } = require('../config/redis');
const { safeSendMessage, safeQueueAdd } = require('../utils/messageHelpers');
const { getQueue } = require('../config/queue');

const DONE = new Set(['done', 'preview', 'generate', 'finish']);
const END = new Set(['end', 'cancel', 'stop', 'quit']);
const RESTART = new Set(['restart', 'restart cv', 'start again', 'new cv']);

function sessionState(agent) {
  return `agent_session:${agent.id}`;
}

function agentName(agent) {
  return agent.name || agent.display_name || 'Assistant';
}

function welcome(agent) {
  return agent.welcome_message || `👋 Hi! I am ${agentName(agent)}, your ${agent.display_name || 'assistant'}.

Send me your details, then type DONE when ready.`;
}

class CVWorkflowAgent {
  async process(from, user, message, messageId, agent) {
    const text = String(message || '').trim();
    const lower = text.toLowerCase();
    const stateKey = sessionState(agent);

    let state = await getUserState(from);

    if (!state || state.state !== stateKey || RESTART.has(lower)) {
      await setUserState(from, stateKey, {
        agentId: agent.id,
        workflowType: agent.workflow_type || 'cv',
        entries: [],
        startedAt: Date.now()
      }, 86400);

      await safeSendMessage(from, welcome(agent), 'agent_cv_started');
      return true;
    }

    const entries = Array.isArray(state.data?.entries) ? state.data.entries : [];

    if (END.has(lower)) {
      await deleteUserState(from);
      await safeSendMessage(from, `✅ ${agentName(agent)} session ended. Type ${agent.default_keyword || 'cv'} anytime to start again.`, 'agent_cv_ended');
      return true;
    }

    if (DONE.has(lower)) {
      if (!entries.length) {
        await safeSendMessage(from, 'Please send at least a little information first, then type DONE.', 'agent_cv_needs_input');
        return true;
      }

      const queue = getQueue();
      await safeQueueAdd(
        queue,
        'cv-generation',
        {
          from,
          userId: user.id,
          userInput: entries.join('\\n\\n'),
          messageId,
          agentId: agent.id,
          agentName: agent.name,
          workflowType: agent.workflow_type || 'cv'
        },
        { jobId: `cv-generation-${String(messageId).replace(/[^a-zA-Z0-9_-]/g, '-')}` }
      );

      await deleteUserState(from);
      await safeSendMessage(from, `Perfect. ${agentName(agent)} will prepare your CV draft now.`, 'agent_cv_generating');
      return true;
    }

    if (!text) {
      await safeSendMessage(from, 'Please send any detail you have, or type DONE when ready.', 'agent_cv_empty');
      return true;
    }

    const nextEntries = [...entries, text].slice(-20);

    await setUserState(from, stateKey, {
      ...state.data,
      entries: nextEntries,
      updatedAt: Date.now()
    }, 86400);

    await safeSendMessage(
      from,
      entries.length === 0
        ? `Good, ${agentName(agent)} has noted that. Send more details, or type DONE when ready.`
        : `Noted. Send more details, or type DONE when ready.`,
      'agent_cv_ack'
    );

    return true;
  }
}

module.exports = new CVWorkflowAgent();
