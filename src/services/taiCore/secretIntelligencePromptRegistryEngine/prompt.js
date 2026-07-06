'use strict';

const {
  PROMPT_STATUSES, RUNTIME_STATUSES, CERTIFICATION_LEVELS,
  PROMPT_CATEGORIES, PROMPT_TYPES,
  MAX_REGISTRY_SIZE, AUDIT_LOG_MAX
} = require('./constants');
const {
  now, safeSlug, normalizeArray, normalizeString,
  normalizeBoolean, normalizeNumber, generateId
} = require('./helpers');
const { validatePrompt } = require('./validation');

function appendAuditLog(registry, event, promptId, actor, details = {}) {
  if (!registry.auditLog) registry.auditLog = [];
  registry.auditLog.push({
    id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    event, promptId, actor: actor || 'system', details, timestamp: now()
  });
  if (registry.auditLog.length > AUDIT_LOG_MAX) registry.auditLog = registry.auditLog.slice(-5000);
  return registry;
}

function rebuildIndexes(registry) {
  const indexes = {
    byId: {}, byCategory: {}, byType: {}, byAgent: {},
    byCapability: {}, byTool: {}, byModel: {},
    byProvider: {}, byCountry: {}, byCompliance: {},
    byPackage: {}, byStatus: {}, byRuntimeStatus: {}, byCertificationLevel: {},
    byTag: {}, byLanguage: {}, byPermission: {},
    byDependency: {}, byRequiredPrompt: {}, byRequiredAgent: {}, byRequiredCapability: {}, byRequiredTool: {}, byRequiredModel: {}
  };
  for (const prompt of registry.prompts) {
    indexes.byId[prompt.id] = prompt;
    if (!indexes.byCategory[prompt.category]) indexes.byCategory[prompt.category] = [];
    indexes.byCategory[prompt.category].push(prompt.id);
    if (!indexes.byType[prompt.type]) indexes.byType[prompt.type] = [];
    indexes.byType[prompt.type].push(prompt.id);
    if (prompt.agent) {
      if (!indexes.byAgent[prompt.agent]) indexes.byAgent[prompt.agent] = [];
      indexes.byAgent[prompt.agent].push(prompt.id);
    }
    for (const cap of prompt.capabilities) {
      if (!indexes.byCapability[cap]) indexes.byCapability[cap] = [];
      indexes.byCapability[cap].push(prompt.id);
    }
    for (const tool of prompt.tools) {
      if (!indexes.byTool[tool]) indexes.byTool[tool] = [];
      indexes.byTool[tool].push(prompt.id);
    }
    for (const model of prompt.models) {
      if (!indexes.byModel[model]) indexes.byModel[model] = [];
      indexes.byModel[model].push(prompt.id);
    }
    for (const provider of prompt.providers) {
      if (!indexes.byProvider[provider]) indexes.byProvider[provider] = [];
      indexes.byProvider[provider].push(prompt.id);
    }
    for (const country of prompt.countries) {
      if (!indexes.byCountry[country]) indexes.byCountry[country] = [];
      indexes.byCountry[country].push(prompt.id);
    }
    for (const comp of prompt.compliance) {
      if (!indexes.byCompliance[comp]) indexes.byCompliance[comp] = [];
      indexes.byCompliance[comp].push(prompt.id);
    }
    if (prompt.package) {
      if (!indexes.byPackage[prompt.package]) indexes.byPackage[prompt.package] = [];
      indexes.byPackage[prompt.package].push(prompt.id);
    }
    if (!indexes.byStatus[prompt.status]) indexes.byStatus[prompt.status] = [];
    indexes.byStatus[prompt.status].push(prompt.id);
    if (!indexes.byRuntimeStatus[prompt.runtimeStatus]) indexes.byRuntimeStatus[prompt.runtimeStatus] = [];
    indexes.byRuntimeStatus[prompt.runtimeStatus].push(prompt.id);
    if (!indexes.byCertificationLevel[prompt.certificationLevel]) indexes.byCertificationLevel[prompt.certificationLevel] = [];
    indexes.byCertificationLevel[prompt.certificationLevel].push(prompt.id);
    for (const tag of prompt.tags) {
      if (!indexes.byTag[tag]) indexes.byTag[tag] = [];
      indexes.byTag[tag].push(prompt.id);
    }
    if (prompt.language) {
      if (!indexes.byLanguage[prompt.language]) indexes.byLanguage[prompt.language] = [];
      indexes.byLanguage[prompt.language].push(prompt.id);
    }
    for (const perm of prompt.permissions) {
      if (!indexes.byPermission[perm]) indexes.byPermission[perm] = [];
      indexes.byPermission[perm].push(prompt.id);
    }
    for (const dep of prompt.dependencies) {
      if (!indexes.byDependency[dep]) indexes.byDependency[dep] = [];
      indexes.byDependency[dep].push(prompt.id);
    }
    for (const dep of prompt.requiredPrompts) {
      if (!indexes.byRequiredPrompt[dep]) indexes.byRequiredPrompt[dep] = [];
      indexes.byRequiredPrompt[dep].push(prompt.id);
    }
    for (const dep of prompt.requiredAgents) {
      if (!indexes.byRequiredAgent[dep]) indexes.byRequiredAgent[dep] = [];
      indexes.byRequiredAgent[dep].push(prompt.id);
    }
    for (const dep of prompt.requiredCapabilities) {
      if (!indexes.byRequiredCapability[dep]) indexes.byRequiredCapability[dep] = [];
      indexes.byRequiredCapability[dep].push(prompt.id);
    }
    for (const dep of prompt.requiredTools) {
      if (!indexes.byRequiredTool[dep]) indexes.byRequiredTool[dep] = [];
      indexes.byRequiredTool[dep].push(prompt.id);
    }
    for (const dep of prompt.requiredModels) {
      if (!indexes.byRequiredModel[dep]) indexes.byRequiredModel[dep] = [];
      indexes.byRequiredModel[dep].push(prompt.id);
    }
  }
  registry.indexes = indexes;
  return registry;
}

function normalizePrompt(input = {}) {
  const id = input.id ? (input.id.startsWith('prompt_') ? input.id : generateId()) : generateId();
  const slug = safeSlug(input.slug || input.name || id);
  const category = safeSlug(input.category || 'system');
  if (!PROMPT_CATEGORIES.includes(category)) throw new Error(`Unsupported prompt category: ${category}`);
  const type = safeSlug(input.type || 'system');
  if (!PROMPT_TYPES.includes(type)) throw new Error(`Unsupported prompt type: ${type}`);
  const status = safeSlug(input.status || 'draft');
  if (!PROMPT_STATUSES.includes(status)) throw new Error(`Unsupported prompt status: ${status}`);
  const runtimeStatus = safeSlug(input.runtimeStatus || 'enabled');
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
    category, type,
    status, runtimeStatus, certificationLevel,
    owner: normalizeString(input.owner || 'tai-os'),
    package: normalizeString(input.package || ''),
    agent: normalizeString(input.agent || ''),
    capabilities: normalizeArray(input.capabilities || []),
    tools: normalizeArray(input.tools || []),
    models: normalizeArray(input.models || []),
    channels: normalizeArray(input.channels || ['api']),
    providers: normalizeArray(input.providers || []),
    countries: normalizeArray(input.countries || []),
    compliance: normalizeArray(input.compliance || []),
    permissions: normalizeArray(input.permissions || []),
    tags: normalizeArray(input.tags || []),
    language: normalizeString(input.language || 'en'),
    temperature: normalizeNumber(input.temperature, 0.7),
    maxTokens: normalizeNumber(input.maxTokens, 2000),
    topP: normalizeNumber(input.topP, 1.0),
    frequencyPenalty: normalizeNumber(input.frequencyPenalty, 0.0),
    presencePenalty: normalizeNumber(input.presencePenalty, 0.0),
    inputSchema: input.inputSchema && typeof input.inputSchema === 'object' ? input.inputSchema : {},
    outputSchema: input.outputSchema && typeof input.outputSchema === 'object' ? input.outputSchema : {},
    variables: normalizeArray(input.variables || []),
    placeholders: input.placeholders && Array.isArray(input.placeholders) ? input.placeholders : [],
    systemPrompt: normalizeString(input.systemPrompt || ''),
    developerPrompt: normalizeString(input.developerPrompt || ''),
    userTemplate: normalizeString(input.userTemplate || ''),
    examples: input.examples && Array.isArray(input.examples) ? input.examples : [],
    reasoningStyle: normalizeString(input.reasoningStyle || ''),
    chainOfThoughtAllowed: normalizeBoolean(input.chainOfThoughtAllowed, false),
    reflectionAllowed: normalizeBoolean(input.reflectionAllowed, false),
    evaluationPrompt: normalizeString(input.evaluationPrompt || ''),
    repairPrompt: normalizeString(input.repairPrompt || ''),
    fallbackPrompt: normalizeString(input.fallbackPrompt || ''),
    dependencies: normalizeArray(input.dependencies || []),
    requiredPrompts: normalizeArray(input.requiredPrompts || []),
    requiredAgents: normalizeArray(input.requiredAgents || []),
    requiredCapabilities: normalizeArray(input.requiredCapabilities || []),
    requiredTools: normalizeArray(input.requiredTools || []),
    requiredModels: normalizeArray(input.requiredModels || []),
    requiredPolicies: normalizeArray(input.requiredPolicies || []),
    metadata: input.metadata && typeof input.metadata === 'object' ? input.metadata : {},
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

module.exports = { normalizePrompt, appendAuditLog, rebuildIndexes };
