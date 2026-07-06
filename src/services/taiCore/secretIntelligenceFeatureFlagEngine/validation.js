'use strict';

const {
  FEATURE_STATUSES, RUNTIME_STATUSES, CERTIFICATION_LEVELS,
  FEATURE_CATEGORIES, ROLLOUT_STRATEGIES
} = require('./constants');

function validateFeature(feature, options = {}) {
  const { strict = true, status = feature.status } = options;
  const errors = [];
  const isActiveOrCertified = status === 'active' || status === 'certified';

  if (!feature.id) errors.push('Missing id');
  if (!feature.slug) errors.push('Missing slug');
  if (!feature.name) errors.push('Missing name');
  if (!feature.category) errors.push('Missing category');
  if (!feature.rolloutStrategy) errors.push('Missing rolloutStrategy');

  if (feature.category && !FEATURE_CATEGORIES.includes(feature.category)) errors.push(`Invalid category: ${feature.category}`);
  if (feature.rolloutStrategy && !ROLLOUT_STRATEGIES.includes(feature.rolloutStrategy)) errors.push(`Invalid rollout strategy: ${feature.rolloutStrategy}`);
  if (feature.status && !FEATURE_STATUSES.includes(feature.status)) errors.push(`Invalid status: ${feature.status}`);
  if (feature.runtimeStatus && !RUNTIME_STATUSES.includes(feature.runtimeStatus)) errors.push(`Invalid runtime status: ${feature.runtimeStatus}`);
  if (feature.certificationLevel && !CERTIFICATION_LEVELS.includes(feature.certificationLevel)) errors.push(`Invalid certification level: ${feature.certificationLevel}`);

  if (isActiveOrCertified || strict) {
    if (!feature.providerNeutral) errors.push('Must be provider neutral');
    if (!feature.identityFirst) errors.push('Must be identity first');
    if (!feature.eventDriven) errors.push('Must be event driven');
    if (!feature.channelAgnostic) errors.push('Must be channel agnostic');
    if (!feature.partnerReady) errors.push('Must be partner ready');
    if (!feature.whiteLabelReady) errors.push('Must be white label ready');
    if (!feature.observable) errors.push('Must be observable');
    if (!feature.explainable) errors.push('Must be explainable');
    if (!feature.evolvable) errors.push('Must be evolvable');
  }

  if (feature.rolloutPercentage !== undefined && (feature.rolloutPercentage < 0 || feature.rolloutPercentage > 100)) {
    errors.push('Rollout percentage must be between 0 and 100');
  }

  return { valid: errors.length === 0, errors };
}

module.exports = { validateFeature };
