'use strict';

const AGENT_STATUSES = Object.freeze([
  'draft', 'review', 'certified', 'active', 'deprecated', 'archived', 'blocked'
]);
const RUNTIME_STATUSES = Object.freeze([
  'running', 'stopped', 'maintenance', 'paused'
]);
const CERTIFICATION_LEVELS = Object.freeze([
  'internal', 'certified', 'experimental', 'community', 'deprecated'
]);
const AGENT_CATEGORIES = Object.freeze([
  'core', 'business', 'sales', 'marketing', 'customer', 'operations',
  'finance', 'legal', 'hr', 'healthcare', 'education', 'government',
  'hospitality', 'logistics', 'fashion', 'restaurant', 'partner',
  'enterprise', 'factory', 'industry', 'developer'
]);
const AUTONOMY_LEVELS = Object.freeze([
  'manual', 'assisted', 'supervised', 'semi-autonomous', 'autonomous'
]);
const RISK_LEVELS = Object.freeze([
  'low', 'medium', 'high', 'critical'
]);
const AGENT_ROLES = Object.freeze([
  'sales', 'customer_care', 'receptionist', 'hr', 'accountant', 'legal',
  'procurement', 'marketing', 'clinic', 'hospital', 'hotel', 'school',
  'church', 'estate', 'insurance', 'logistics', 'fashion', 'restaurant',
  'pos', 'government', 'pharmacy', 'partner_support', 'investor_relations',
  'business_factory', 'product_factory'
]);
const MAX_REGISTRY_SIZE = 1000000;
const AUDIT_LOG_MAX = 10000;

module.exports = {
  AGENT_STATUSES, RUNTIME_STATUSES, CERTIFICATION_LEVELS,
  AGENT_CATEGORIES, AUTONOMY_LEVELS, RISK_LEVELS, AGENT_ROLES,
  MAX_REGISTRY_SIZE, AUDIT_LOG_MAX
};
