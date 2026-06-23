const agentRegistry = require('../services/agentRegistry');
const { getUserState } = require('../config/redis');
const logger = require('../utils/logger');

class AgentRuntime {
  constructor() {
    this.handlers = new Map();
  }

  registerWorkflow(workflowType, handler) {
    this.handlers.set(workflowType, handler);
    logger.info({ workflowType }, 'Agent workflow registered');
  }

  getSessionState(agent) {
    return `agent_session:${agent.id}`;
  }

  async getActiveAgent(from) {
    const state = await getUserState(from);
    const stateName = String(state?.state || '');

    if (!stateName.startsWith('agent_session:')) {
      return null;
    }

    const agentId = stateName.replace('agent_session:', '');
    const agent = await agentRegistry.getAgentById(agentId);

    return agent ? { agent, state } : null;
  }

  async process(from, user, message, messageId, agent) {
    const workflowType = agent.workflow_type || 'generic';
    const handler = this.handlers.get(workflowType);

    if (!handler) {
      throw new Error(`No workflow handler registered for ${workflowType}`);
    }

    return handler.process(from, user, message, messageId, agent);
  }
}

module.exports = new AgentRuntime();
