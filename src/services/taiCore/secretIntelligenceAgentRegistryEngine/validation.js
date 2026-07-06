'use strict';

const {
  AGENT_STATUSES, RUNTIME_STATUSES, CERTIFICATION_LEVELS,
  AGENT_CATEGORIES, AUTONOMY_LEVELS, RISK_LEVELS, AGENT_ROLES
} = require('./constants');

function validateAgent(agent, options = {}) {
  const { strict = true, status = agent.status } = options;
  const errors = [];
  const isActiveOrCertified = status === 'active' || status === 'certified';

  if (!agent.id) errors.push('Missing id');
  if (!agent.name) errors.push('Missing name');
  if (!agent.category) errors.push('Missing category');
  if (!agent.role) errors.push('Missing role');

  if (agent.category && !AGENT_CATEGORIES.includes(agent.category)) errors.push(`Invalid category: ${agent.category}`);
  if (agent.role && !AGENT_ROLES.includes(agent.role)) errors.push(`Invalid role: ${agent.role}`);
  if (agent.status && !AGENT_STATUSES.includes(agent.status)) errors.push(`Invalid status: ${agent.status}`);
  if (agent.runtimeStatus && !RUNTIME_STATUSES.includes(agent.runtimeStatus)) errors.push(`Invalid runtime status: ${agent.runtimeStatus}`);
  if (agent.certificationLevel && !CERTIFICATION_LEVELS.includes(agent.certificationLevel)) errors.push(`Invalid certification level: ${agent.certificationLevel}`);
  if (agent.autonomyLevel && !AUTONOMY_LEVELS.includes(agent.autonomyLevel)) errors.push(`Invalid autonomy level: ${agent.autonomyLevel}`);
  if (agent.riskLevel && !RISK_LEVELS.includes(agent.riskLevel)) errors.push(`Invalid risk level: ${agent.riskLevel}`);

  if (isActiveOrCertified || strict) {
    if (!agent.providerNeutral) errors.push('Must be provider neutral');
    if (!agent.identityFirst) errors.push('Must be identity first');
    if (!agent.eventDriven) errors.push('Must be event driven');
    if (!agent.channelAgnostic) errors.push('Must be channel agnostic');
    if (!agent.partnerReady) errors.push('Must be partner ready');
    if (!agent.whiteLabelReady) errors.push('Must be white label ready');
    if (!agent.observable) errors.push('Must be observable');
    if (!agent.explainable) errors.push('Must be explainable');
    if (!agent.evolvable) errors.push('Must be evolvable');
  }

  if (agent.riskLevel === 'high' || agent.riskLevel === 'critical') {
    if (!agent.supervisionRequired && agent.autonomyLevel !== 'manual') {
      errors.push('High-risk agents must require supervision or be manual');
    }
  }

  return { valid: errors.length === 0, errors };
}

module.exports = { validateAgent };
