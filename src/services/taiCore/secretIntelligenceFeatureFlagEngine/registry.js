'use strict';

const {
  getRegistry, saveRegistry,
  invalidateGraphCache, invalidateDashboardCache, invalidateReportCache
} = require('./storage');
const { normalizeFeature, appendAuditLog, rebuildIndexes } = require('./featureFlag');
const { validateFeature } = require('./validation');
const { now, normalizeString, normalizeArray, safeSlug, normalizeBoolean, normalizeNumber } = require('./helpers');
const { MAX_REGISTRY_SIZE } = require('./constants');

function getFeature(id) { const r = getRegistry(); return r.indexes?.byId?.[id] || null; }
function featureExists(id) { return getFeature(id) !== null; }

function registerFeature(input = {}, actor = 'system') {
  const feature = normalizeFeature(input);
  const validation = validateFeature(feature);
  if (!validation.valid) throw new Error(`Invalid feature: ${validation.errors.join(', ')}`);
  const registry = getRegistry();
  if (registry.features.length >= MAX_REGISTRY_SIZE) throw new Error(`Registry size limit exceeded: ${MAX_REGISTRY_SIZE}`);
  const existingIndex = registry.features.findIndex(f => f.id === feature.id);
  if (existingIndex >= 0) {
    const existing = registry.features[existingIndex];
    registry.features[existingIndex] = { ...existing, ...feature, createdAt: existing.createdAt || feature.createdAt, updatedAt: now() };
    appendAuditLog(registry, 'feature.updated', feature.id, actor, { previous: existing, current: feature });
  } else {
    registry.features.push(feature);
    appendAuditLog(registry, 'feature.registered', feature.id, actor, { feature });
  }
  rebuildIndexes(registry); saveRegistry(registry);
  invalidateGraphCache(); invalidateDashboardCache(); invalidateReportCache();
  return { success: true, action: existingIndex >= 0 ? 'updated' : 'registered', feature: getFeature(feature.id) };
}

function updateFeature(id, updates = {}, actor = 'system') {
  const existing = getFeature(id);
  if (!existing) return { success: false, reason: 'FEATURE_NOT_FOUND', id };
  const patched = { ...existing, ...updates, updatedAt: now() };
  for (const key of Object.keys(updates)) {
    switch (key) {
      case 'name': patched.name = normalizeString(updates.name); break;
      case 'title': patched.title = normalizeString(updates.title); break;
      case 'slug': patched.slug = safeSlug(updates.slug); break;
      case 'description': patched.description = normalizeString(updates.description); break;
      case 'version': patched.version = normalizeString(updates.version); break;
      case 'category': patched.category = safeSlug(updates.category); break;
      case 'rolloutStrategy': patched.rolloutStrategy = safeSlug(updates.rolloutStrategy); break;
      case 'status': patched.status = safeSlug(updates.status); break;
      case 'runtimeStatus': patched.runtimeStatus = safeSlug(updates.runtimeStatus); break;
      case 'certificationLevel': patched.certificationLevel = safeSlug(updates.certificationLevel); break;
      case 'defaultState': patched.defaultState = normalizeBoolean(updates.defaultState); break;
      case 'currentState': patched.currentState = normalizeBoolean(updates.currentState); break;
      case 'rolloutPercentage': patched.rolloutPercentage = normalizeNumber(updates.rolloutPercentage, 100); break;
      case 'priority': patched.priority = normalizeNumber(updates.priority, 50); break;
      case 'killSwitch': patched.killSwitch = normalizeBoolean(updates.killSwitch); break;
      case 'countryRules': patched.countryRules = normalizeArray(updates.countryRules); break;
      case 'tenantRules': patched.tenantRules = normalizeArray(updates.tenantRules); break;
      case 'partnerRules': patched.partnerRules = normalizeArray(updates.partnerRules); break;
      case 'userRules': patched.userRules = normalizeArray(updates.userRules); break;
      case 'subscriptionRules': patched.subscriptionRules = normalizeArray(updates.subscriptionRules); break;
      case 'timeWindow': patched.timeWindow = updates.timeWindow; break;
      case 'dependencies': patched.dependencies = normalizeArray(updates.dependencies); break;
      case 'requiredCapabilities': patched.requiredCapabilities = normalizeArray(updates.requiredCapabilities); break;
      case 'requiredAgents': patched.requiredAgents = normalizeArray(updates.requiredAgents); break;
      case 'requiredPrompts': patched.requiredPrompts = normalizeArray(updates.requiredPrompts); break;
      case 'requiredModels': patched.requiredModels = normalizeArray(updates.requiredModels); break;
      case 'requiredPolicies': patched.requiredPolicies = normalizeArray(updates.requiredPolicies); break;
      case 'requiredTools': patched.requiredTools = normalizeArray(updates.requiredTools); break;
      case 'conditions': patched.conditions = updates.conditions; break;
      case 'evaluationExpression': patched.evaluationExpression = normalizeString(updates.evaluationExpression); break;
      case 'metadata': patched.metadata = updates.metadata; break;
      case 'tags': patched.tags = normalizeArray(updates.tags); break;
      case 'package': patched.package = normalizeString(updates.package); break;
      case 'owner': patched.owner = normalizeString(updates.owner); break;
      case 'certified': patched.certified = normalizeBoolean(updates.certified); break;
      case 'certifiedAt': patched.certifiedAt = updates.certifiedAt; break;
      case 'certifiedBy': patched.certifiedBy = updates.certifiedBy; break;
      case 'certificateId': patched.certificateId = updates.certificateId; break;
      default: break;
    }
  }
  const validation = validateFeature(patched);
  if (!validation.valid) throw new Error(`Invalid feature: ${validation.errors.join(', ')}`);
  const registry = getRegistry();
  const index = registry.features.findIndex(f => f.id === id);
  if (index >= 0) registry.features[index] = patched;
  appendAuditLog(registry, 'feature.updated', id, actor, { updates, previous: existing, current: patched });
  rebuildIndexes(registry); saveRegistry(registry);
  invalidateGraphCache(); invalidateDashboardCache(); invalidateReportCache();
  return { success: true, action: 'updated', feature: getFeature(id) };
}

function removeFeature(id, permanent = false, actor = 'system') {
  const existing = getFeature(id);
  if (!existing) return { success: false, reason: 'FEATURE_NOT_FOUND', id };
  const registry = getRegistry();
  if (permanent) {
    registry.features = registry.features.filter(f => f.id !== id);
    appendAuditLog(registry, 'feature.permanently_removed', id, actor, { feature: existing });
  } else {
    const index = registry.features.findIndex(f => f.id === id);
    if (index >= 0) {
      registry.features[index].status = 'archived';
      registry.features[index].updatedAt = now();
      appendAuditLog(registry, 'feature.archived', id, actor, { feature: registry.features[index] });
    }
  }
  rebuildIndexes(registry); saveRegistry(registry);
  invalidateGraphCache(); invalidateDashboardCache(); invalidateReportCache();
  return { success: true, action: permanent ? 'permanently_removed' : 'archived', id };
}

function listFeatures(filter = {}) {
  const registry = getRegistry();
  let features = registry.features.slice();
  if (filter.category) features = features.filter(f => f.category === safeSlug(filter.category));
  if (filter.rolloutStrategy) features = features.filter(f => f.rolloutStrategy === safeSlug(filter.rolloutStrategy));
  if (filter.status) features = features.filter(f => f.status === safeSlug(filter.status));
  if (filter.runtimeStatus) features = features.filter(f => f.runtimeStatus === safeSlug(filter.runtimeStatus));
  if (filter.certificationLevel) features = features.filter(f => f.certificationLevel === safeSlug(filter.certificationLevel));
  if (filter.country) features = features.filter(f => f.countryRules.includes(safeSlug(filter.country)));
  if (filter.tenant) features = features.filter(f => f.tenantRules.includes(safeSlug(filter.tenant)));
  if (filter.partner) features = features.filter(f => f.partnerRules.includes(safeSlug(filter.partner)));
  if (filter.tag) features = features.filter(f => f.tags.includes(safeSlug(filter.tag)));
  if (filter.package) features = features.filter(f => f.package === safeSlug(filter.package));
  if (filter.certified !== undefined) features = features.filter(f => f.certified === Boolean(filter.certified));
  return features.sort((a, b) => a.id.localeCompare(b.id));
}

function enableFeature(id, actor = 'system') {
  const existing = getFeature(id);
  if (!existing) return { success: false, reason: 'FEATURE_NOT_FOUND', id };
  if (existing.killSwitch) return { success: false, reason: 'FEATURE_KILLSWITCH_ENABLED', id };
  return updateFeature(id, { currentState: true, runtimeStatus: 'enabled' }, actor);
}

function disableFeature(id, actor = 'system') {
  const existing = getFeature(id);
  if (!existing) return { success: false, reason: 'FEATURE_NOT_FOUND', id };
  return updateFeature(id, { currentState: false, runtimeStatus: 'disabled' }, actor);
}

function toggleFeature(id, actor = 'system') {
  const existing = getFeature(id);
  if (!existing) return { success: false, reason: 'FEATURE_NOT_FOUND', id };
  const newState = !existing.currentState;
  const newRuntimeStatus = newState ? 'enabled' : 'disabled';
  return updateFeature(id, { currentState: newState, runtimeStatus: newRuntimeStatus }, actor);
}

function evaluateFeature(id, context = {}) {
  const feature = getFeature(id);
  if (!feature) return { success: false, reason: 'FEATURE_NOT_FOUND', id };
  if (feature.killSwitch) return { enabled: false, reason: 'KILL_SWITCH_ACTIVE' };
  if (feature.status !== 'active') return { enabled: feature.currentState === true, reason: 'NOT_ACTIVE_BUT_CURRENT_STATE_TRUE' };
  if (feature.runtimeStatus !== 'enabled') return { enabled: false, reason: 'NOT_ENABLED' };

  // Rollout percentage check
  if (feature.rolloutStrategy === 'percentage') {
    const hash = context.userId ? parseInt(context.userId.slice(0, 8), 16) : Math.random() * 100;
    const percentage = feature.rolloutPercentage || 100;
    if (hash % 100 >= percentage) {
      return { enabled: false, reason: 'PERCENTAGE_ROLLOUT' };
    }
  }

  // Country rules
  if (feature.countryRules && feature.countryRules.length > 0) {
    if (!context.country || !feature.countryRules.includes(context.country)) {
      return { enabled: false, reason: 'COUNTRY_NOT_ALLOWED' };
    }
  }

  // Tenant rules
  if (feature.tenantRules && feature.tenantRules.length > 0) {
    if (!context.tenant || !feature.tenantRules.includes(context.tenant)) {
      return { enabled: false, reason: 'TENANT_NOT_ALLOWED' };
    }
  }

  // Partner rules
  if (feature.partnerRules && feature.partnerRules.length > 0) {
    if (!context.partner || !feature.partnerRules.includes(context.partner)) {
      return { enabled: false, reason: 'PARTNER_NOT_ALLOWED' };
    }
  }

  return { enabled: true, reason: 'ALLOWED' };
}

function isFeatureEnabled(id, context = {}) {
  const result = evaluateFeature(id, context);
  return result.enabled === true;
}

module.exports = {
  getFeature, featureExists, registerFeature, updateFeature, removeFeature, listFeatures,
  enableFeature, disableFeature, toggleFeature, evaluateFeature, isFeatureEnabled
};
