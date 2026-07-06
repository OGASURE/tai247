'use strict';

const PROMPT_STATUSES = Object.freeze([
  'draft', 'review', 'certified', 'active', 'deprecated', 'archived', 'blocked'
]);
const RUNTIME_STATUSES = Object.freeze([
  'enabled', 'disabled', 'maintenance', 'paused'
]);
const CERTIFICATION_LEVELS = Object.freeze([
  'internal', 'certified', 'experimental', 'community', 'deprecated'
]);
const PROMPT_CATEGORIES = Object.freeze([
  'system', 'developer', 'user', 'routing', 'reasoning', 'evaluation',
  'reflection', 'repair', 'translation', 'summarization', 'moderation',
  'extraction', 'classification', 'generation', 'workflow', 'tool',
  'agent', 'business', 'product', 'marketing', 'sales', 'finance',
  'legal', 'government', 'healthcare', 'education', 'compliance', 'security'
]);
const PROMPT_TYPES = Object.freeze([
  'system', 'developer', 'user', 'template', 'orchestration', 'instruction'
]);
const MAX_REGISTRY_SIZE = 1000000;
const AUDIT_LOG_MAX = 10000;

module.exports = {
  PROMPT_STATUSES, RUNTIME_STATUSES, CERTIFICATION_LEVELS,
  PROMPT_CATEGORIES, PROMPT_TYPES,
  MAX_REGISTRY_SIZE, AUDIT_LOG_MAX
};
