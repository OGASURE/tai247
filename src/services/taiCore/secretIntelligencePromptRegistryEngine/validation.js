'use strict';

const {
  PROMPT_STATUSES, RUNTIME_STATUSES, CERTIFICATION_LEVELS,
  PROMPT_CATEGORIES, PROMPT_TYPES
} = require('./constants');

function validatePrompt(prompt, options = {}) {
  const { strict = true, status = prompt.status } = options;
  const errors = [];
  const isActiveOrCertified = status === 'active' || status === 'certified';

  if (!prompt.id) errors.push('Missing id');
  if (!prompt.slug) errors.push('Missing slug');
  if (!prompt.name) errors.push('Missing name');
  if (!prompt.category) errors.push('Missing category');
  if (!prompt.type) errors.push('Missing type');

  if (prompt.category && !PROMPT_CATEGORIES.includes(prompt.category)) errors.push(`Invalid category: ${prompt.category}`);
  if (prompt.type && !PROMPT_TYPES.includes(prompt.type)) errors.push(`Invalid type: ${prompt.type}`);
  if (prompt.status && !PROMPT_STATUSES.includes(prompt.status)) errors.push(`Invalid status: ${prompt.status}`);
  if (prompt.runtimeStatus && !RUNTIME_STATUSES.includes(prompt.runtimeStatus)) errors.push(`Invalid runtime status: ${prompt.runtimeStatus}`);
  if (prompt.certificationLevel && !CERTIFICATION_LEVELS.includes(prompt.certificationLevel)) errors.push(`Invalid certification level: ${prompt.certificationLevel}`);

  if (isActiveOrCertified || strict) {
    if (!prompt.providerNeutral) errors.push('Must be provider neutral');
    if (!prompt.identityFirst) errors.push('Must be identity first');
    if (!prompt.eventDriven) errors.push('Must be event driven');
    if (!prompt.channelAgnostic) errors.push('Must be channel agnostic');
    if (!prompt.partnerReady) errors.push('Must be partner ready');
    if (!prompt.whiteLabelReady) errors.push('Must be white label ready');
    if (!prompt.observable) errors.push('Must be observable');
    if (!prompt.explainable) errors.push('Must be explainable');
    if (!prompt.evolvable) errors.push('Must be evolvable');
  }

  if (prompt.placeholders && Array.isArray(prompt.placeholders)) {
    for (const ph of prompt.placeholders) {
      if (!ph.key || !ph.description) errors.push(`Placeholder missing key or description`);
    }
  }

  return { valid: errors.length === 0, errors };
}

module.exports = { validatePrompt };
