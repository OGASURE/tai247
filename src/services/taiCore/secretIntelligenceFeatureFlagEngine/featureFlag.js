'use strict';

const {
  FEATURE_STATUSES, RUNTIME_STATUSES, CERTIFICATION_LEVELS,
  FEATURE_CATEGORIES, ROLLOUT_STRATEGIES,
  MAX_REGISTRY_SIZE, AUDIT_LOG_MAX
} = require('./constants');
const {
  now, safeSlug, normalizeArray, normalizeString,
  normalizeBoolean, normalizeNumber, generateId
} = require('./helpers');
const { validateFeature } = require('./validation');

function appendAuditLog(registry, event, featureId, actor, details = {}) {
  if (!registry.auditLog) registry.auditLog = [];
  registry.auditLog.push({
    id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    event, featureId, actor: actor || 'system', details, timestamp: now()
  });
  if (registry.auditLog.length > AUDIT_LOG_MAX) registry.auditLog = registry.auditLog.slice(-5000);
  return registry;
}

function rebuildIndexes(registry) {
  const indexes = {
    byId: {}, byCategory: {}, byStrategy: {},
    byPackage: {}, byStatus: {}, byRuntimeStatus: {}, byCertificationLevel: {},
    byTag: {}, byCountry: {}, byPartner: {}, byTenant: {},
    byDependency: {}, byRequiredCapability: {}, byRequiredAgent: {}, byRequiredPrompt: {}, byRequiredModel: {}, byRequiredPolicy: {}, byRequiredTool: {}
  };
  for (const feature of registry.features) {
    indexes.byId[feature.id] = feature;
    if (!indexes.byCategory[feature.category]) indexes.byCategory[feature.category] = [];
    indexes.byCategory[feature.category].push(feature.id);
    if (!indexes.byStrategy[feature.rolloutStrategy]) indexes.byStrategy[feature.rolloutStrategy] = [];
    indexes.byStrategy[feature.rolloutStrategy].push(feature.id);
    if (feature.package) {
      if (!indexes.byPackage[feature.package]) indexes.byPackage[feature.package] = [];
      indexes.byPackage[feature.package].push(feature.id);
    }
    if (!indexes.byStatus[feature.status]) indexes.byStatus[feature.status] = [];
    indexes.byStatus[feature.status].push(feature.id);
    if (!indexes.byRuntimeStatus[feature.runtimeStatus]) indexes.byRuntimeStatus[feature.runtimeStatus] = [];
    indexes.byRuntimeStatus[feature.runtimeStatus].push(feature.id);
    if (!indexes.byCertificationLevel[feature.certificationLevel]) indexes.byCertificationLevel[feature.certificationLevel] = [];
    indexes.byCertificationLevel[feature.certificationLevel].push(feature.id);
    for (const tag of feature.tags) {
      if (!indexes.byTag[tag]) indexes.byTag[tag] = [];
      indexes.byTag[tag].push(feature.id);
    }
    for (const country of feature.countryRules) {
      if (!indexes.byCountry[country]) indexes.byCountry[country] = [];
      indexes.byCountry[country].push(feature.id);
    }
    for (const partner of feature.partnerRules) {
      if (!indexes.byPartner[partner]) indexes.byPartner[partner] = [];
      indexes.byPartner[partner].push(feature.id);
    }
    for (const tenant of feature.tenantRules) {
      if (!indexes.byTenant[tenant]) indexes.byTenant[tenant] = [];
      indexes.byTenant[tenant].push(feature.id);
    }
    for (const dep of feature.dependencies) {
      if (!indexes.byDependency[dep]) indexes.byDependency[dep] = [];
      indexes.byDependency[dep].push(feature.id);
    }
    for (const dep of feature.requiredCapabilities) {
      if (!indexes.byRequiredCapability[dep]) indexes.byRequiredCapability[dep] = [];
      indexes.byRequiredCapability[dep].push(feature.id);
    }
    for (const dep of feature.requiredAgents) {
      if (!indexes.byRequiredAgent[dep]) indexes.byRequiredAgent[dep] = [];
      indexes.byRequiredAgent[dep].push(feature.id);
    }
    for (const dep of feature.requiredPrompts) {
      if (!indexes.byRequiredPrompt[dep]) indexes.byRequiredPrompt[dep] = [];
      indexes.byRequiredPrompt[dep].push(feature.id);
    }
    for (const dep of feature.requiredModels) {
      if (!indexes.byRequiredModel[dep]) indexes.byRequiredModel[dep] = [];
      indexes.byRequiredModel[dep].push(feature.id);
    }
    for (const dep of feature.requiredPolicies) {
      if (!indexes.byRequiredPolicy[dep]) indexes.byRequiredPolicy[dep] = [];
      indexes.byRequiredPolicy[dep].push(feature.id);
    }
    for (const dep of feature.requiredTools) {
      if (!indexes.byRequiredTool[dep]) indexes.byRequiredTool[dep] = [];
      indexes.byRequiredTool[dep].push(feature.id);
    }
  }
  registry.indexes = indexes;
  return registry;
}

function normalizeFeature(input = {}) {
  const id = input.id ? (input.id.startsWith('flag_') ? input.id : generateId()) : generateId();
  const slug = safeSlug(input.slug || input.name || id);
  const category = safeSlug(input.category || 'core');
  if (!FEATURE_CATEGORIES.includes(category)) throw new Error(`Unsupported feature category: ${category}`);
  const rolloutStrategy = safeSlug(input.rolloutStrategy || 'manual');
  if (!ROLLOUT_STRATEGIES.includes(rolloutStrategy)) throw new Error(`Unsupported rollout strategy: ${rolloutStrategy}`);
  const status = safeSlug(input.status || 'draft');
  if (!FEATURE_STATUSES.includes(status)) throw new Error(`Unsupported feature status: ${status}`);
  const runtimeStatus = safeSlug(input.runtimeStatus || 'disabled');
  if (!RUNTIME_STATUSES.includes(runtimeStatus)) throw new Error(`Unsupported runtime status: ${runtimeStatus}`);
  const certificationLevel = safeSlug(input.certificationLevel || 'internal');
  if (!CERTIFICATION_LEVELS.includes(certificationLevel)) throw new Error(`Unsupported certification level: ${certificationLevel}`);
  const createdAt = input.createdAt || now();

  return {
    id, slug,
    name: normalizeString(input.name || id),
    title: normalizeString(input.title || input.name || id),
    description: normalizeString(input.description || ''),
    version: normalizeString(input.version || '1.0.0'),
    category, status, runtimeStatus, certificationLevel,
    rolloutStrategy,
    owner: normalizeString(input.owner || 'tai-os'),
    package: normalizeString(input.package || ''),
    defaultState: normalizeBoolean(input.defaultState, false),
    currentState: normalizeBoolean(input.currentState, false),
    rolloutPercentage: normalizeNumber(input.rolloutPercentage, 100),
    priority: normalizeNumber(input.priority, 50),
    killSwitch: normalizeBoolean(input.killSwitch, false),
    countryRules: normalizeArray(input.countryRules || []),
    tenantRules: normalizeArray(input.tenantRules || []),
    partnerRules: normalizeArray(input.partnerRules || []),
    userRules: normalizeArray(input.userRules || []),
    subscriptionRules: normalizeArray(input.subscriptionRules || []),
    timeWindow: input.timeWindow && typeof input.timeWindow === 'object' ? input.timeWindow : {},
    dependencies: normalizeArray(input.dependencies || []),
    requiredCapabilities: normalizeArray(input.requiredCapabilities || []),
    requiredAgents: normalizeArray(input.requiredAgents || []),
    requiredPrompts: normalizeArray(input.requiredPrompts || []),
    requiredModels: normalizeArray(input.requiredModels || []),
    requiredPolicies: normalizeArray(input.requiredPolicies || []),
    requiredTools: normalizeArray(input.requiredTools || []),
    conditions: input.conditions && typeof input.conditions === 'object' ? input.conditions : {},
    evaluationExpression: normalizeString(input.evaluationExpression || ''),
    metadata: input.metadata && typeof input.metadata === 'object' ? input.metadata : {},
    tags: normalizeArray(input.tags || []),
    providerNeutral: normalizeBoolean(input.providerNeutral, true),
    identityFirst: normalizeBoolean(input.identityFirst, true),
    eventDriven: normalizeBoolean(input.eventDriven, true),
    channelAgnostic: normalizeBoolean(input.channelAgnostic, true),
    partnerReady: normalizeBoolean(input.partnerReady, true),
    whiteLabelReady: normalizeBoolean(input.whiteLabelReady, true),
    enterpriseReady: normalizeBoolean(input.enterpriseReady, true),
    pluginReady: normalizeBoolean(input.pluginReady, true),
    countryAware: normalizeBoolean(input.countryAware, true),
    complianceAware: normalizeBoolean(input.complianceAware, true),
    observable: normalizeBoolean(input.observable, true),
    explainable: normalizeBoolean(input.explainable, true),
    evolvable: normalizeBoolean(input.evolvable, true),
    certified: normalizeBoolean(input.certified, false),
    certifiedAt: input.certifiedAt || null,
    certifiedBy: input.certifiedBy || null,
    certificateId: input.certificateId || null,
    createdAt, updatedAt: now()
  };
}

module.exports = { normalizeFeature, appendAuditLog, rebuildIndexes };
