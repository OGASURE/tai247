'use strict';

const FEATURE_STATUSES = Object.freeze([
  'draft', 'review', 'certified', 'active', 'deprecated', 'archived', 'blocked'
]);
const RUNTIME_STATUSES = Object.freeze([
  'enabled', 'disabled', 'maintenance', 'paused'
]);
const CERTIFICATION_LEVELS = Object.freeze([
  'internal', 'certified', 'experimental', 'community', 'deprecated'
]);
const FEATURE_CATEGORIES = Object.freeze([
  'core', 'ai', 'business', 'workflow', 'pricing', 'payments',
  'security', 'compliance', 'partner', 'country', 'tenant', 'runtime',
  'developer', 'experimental', 'beta', 'enterprise', 'analytics',
  'communication', 'automation'
]);
const ROLLOUT_STRATEGIES = Object.freeze([
  'global', 'country', 'tenant', 'partner', 'percentage',
  'allowlist', 'denylist', 'beta', 'scheduled', 'manual', 'emergency'
]);
const MAX_REGISTRY_SIZE = 1000000;
const AUDIT_LOG_MAX = 10000;

module.exports = {
  FEATURE_STATUSES, RUNTIME_STATUSES, CERTIFICATION_LEVELS,
  FEATURE_CATEGORIES, ROLLOUT_STRATEGIES,
  MAX_REGISTRY_SIZE, AUDIT_LOG_MAX
};
