'use strict';

const {
  AGENT_STATUSES, RUNTIME_STATUSES, CERTIFICATION_LEVELS,
  AGENT_CATEGORIES, AUTONOMY_LEVELS, RISK_LEVELS, AGENT_ROLES,
  MAX_REGISTRY_SIZE, AUDIT_LOG_MAX
} = require('./constants');
const {
  now, safeSlug, normalizeArray, normalizeString,
  normalizeBoolean, normalizeNumber, generateId
} = require('./helpers');
const { validateAgent } = require('./validation');

function appendAuditLog(registry, event, agentId, actor, details = {}) {
  if (!registry.auditLog) registry.auditLog = [];
  registry.auditLog.push({
    id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    event, agentId, actor: actor || 'system', details, timestamp: now()
  });
  if (registry.auditLog.length > AUDIT_LOG_MAX) registry.auditLog = registry.auditLog.slice(-5000);
  return registry;
}

function rebuildIndexes(registry) {
  const indexes = {
    byId: {}, byCategory: {}, byRole: {}, byIndustry: {},
    byCapability: {}, byTool: {}, byPrompt: {}, byModel: {},
    byPackage: {}, byStatus: {}, byRuntimeStatus: {}, byCertificationLevel: {},
    byCountry: {}, byChannel: {}, byProvider: {}, byCompliance: {},
    byTag: {}, byPermission: {}, bySupervisor: {}, byTeam: {}, byTenant: {}
  };
  for (const agent of registry.agents) {
    indexes.byId[agent.id] = agent;
    if (!indexes.byCategory[agent.category]) indexes.byCategory[agent.category] = [];
    indexes.byCategory[agent.category].push(agent.id);
    if (!indexes.byRole[agent.role]) indexes.byRole[agent.role] = [];
    indexes.byRole[agent.role].push(agent.id);
    if (agent.industry) {
      if (!indexes.byIndustry[agent.industry]) indexes.byIndustry[agent.industry] = [];
      indexes.byIndustry[agent.industry].push(agent.id);
    }
    for (const cap of agent.capabilities) {
      if (!indexes.byCapability[cap]) indexes.byCapability[cap] = [];
      indexes.byCapability[cap].push(agent.id);
    }
    for (const tool of agent.tools) {
      if (!indexes.byTool[tool]) indexes.byTool[tool] = [];
      indexes.byTool[tool].push(agent.id);
    }
    for (const prompt of agent.prompts) {
      if (!indexes.byPrompt[prompt]) indexes.byPrompt[prompt] = [];
      indexes.byPrompt[prompt].push(agent.id);
    }
    for (const model of agent.models) {
      if (!indexes.byModel[model]) indexes.byModel[model] = [];
      indexes.byModel[model].push(agent.id);
    }
    if (agent.package) {
      if (!indexes.byPackage[agent.package]) indexes.byPackage[agent.package] = [];
      indexes.byPackage[agent.package].push(agent.id);
    }
    if (!indexes.byStatus[agent.status]) indexes.byStatus[agent.status] = [];
    indexes.byStatus[agent.status].push(agent.id);
    if (!indexes.byRuntimeStatus[agent.runtimeStatus]) indexes.byRuntimeStatus[agent.runtimeStatus] = [];
    indexes.byRuntimeStatus[agent.runtimeStatus].push(agent.id);
    if (!indexes.byCertificationLevel[agent.certificationLevel]) indexes.byCertificationLevel[agent.certificationLevel] = [];
    indexes.byCertificationLevel[agent.certificationLevel].push(agent.id);
    for (const country of agent.countries) {
      if (!indexes.byCountry[country]) indexes.byCountry[country] = [];
      indexes.byCountry[country].push(agent.id);
    }
    for (const channel of agent.channels) {
      if (!indexes.byChannel[channel]) indexes.byChannel[channel] = [];
      indexes.byChannel[channel].push(agent.id);
    }
    for (const provider of agent.providers) {
      if (!indexes.byProvider[provider]) indexes.byProvider[provider] = [];
      indexes.byProvider[provider].push(agent.id);
    }
    for (const compliance of agent.compliance) {
      if (!indexes.byCompliance[compliance]) indexes.byCompliance[compliance] = [];
      indexes.byCompliance[compliance].push(agent.id);
    }
    for (const tag of agent.tags) {
      if (!indexes.byTag[tag]) indexes.byTag[tag] = [];
      indexes.byTag[tag].push(agent.id);
    }
    for (const permission of agent.permissions) {
      if (!indexes.byPermission[permission]) indexes.byPermission[permission] = [];
      indexes.byPermission[permission].push(agent.id);
    }
    if (agent.supervisor) {
      if (!indexes.bySupervisor[agent.supervisor]) indexes.bySupervisor[agent.supervisor] = [];
      indexes.bySupervisor[agent.supervisor].push(agent.id);
    }
    if (agent.team) {
      if (!indexes.byTeam[agent.team]) indexes.byTeam[agent.team] = [];
      indexes.byTeam[agent.team].push(agent.id);
    }
    for (const tenant of agent.allowedTenants) {
      if (!indexes.byTenant[tenant]) indexes.byTenant[tenant] = [];
      indexes.byTenant[tenant].push(agent.id);
    }
  }
  registry.indexes = indexes;
  return registry;
}

function normalizeAgent(input = {}) {
  const id = input.id ? (input.id.startsWith('agent_') ? input.id : generateId()) : generateId();
  const category = safeSlug(input.category || 'core');
  if (!AGENT_CATEGORIES.includes(category)) throw new Error(`Unsupported agent category: ${category}`);
  const status = safeSlug(input.status || 'draft');
  if (!AGENT_STATUSES.includes(status)) throw new Error(`Unsupported agent status: ${status}`);
  const certificationLevel = safeSlug(input.certificationLevel || 'internal');
  if (!CERTIFICATION_LEVELS.includes(certificationLevel)) throw new Error(`Unsupported certification level: ${certificationLevel}`);
  const runtimeStatus = safeSlug(input.runtimeStatus || 'stopped');
  if (!RUNTIME_STATUSES.includes(runtimeStatus)) throw new Error(`Unsupported runtime status: ${runtimeStatus}`);
  const role = safeSlug(input.role || 'sales');
  if (!AGENT_ROLES.includes(role)) throw new Error(`Unsupported agent role: ${role}`);
  const autonomyLevel = safeSlug(input.autonomyLevel || 'assisted');
  if (!AUTONOMY_LEVELS.includes(autonomyLevel)) throw new Error(`Unsupported autonomy level: ${autonomyLevel}`);
  const riskLevel = safeSlug(input.riskLevel || 'low');
  if (!RISK_LEVELS.includes(riskLevel)) throw new Error(`Unsupported risk level: ${riskLevel}`);
  const createdAt = input.createdAt || now();
  return {
    id, name: normalizeString(input.name || id), title: normalizeString(input.title || input.name || id),
    description: normalizeString(input.description || ''),
    version: normalizeString(input.version || '1.0.0'),
    category, role, industry: normalizeString(input.industry || ''),
    status, runtimeStatus, certificationLevel,
    package: normalizeString(input.package || ''),
    engine: normalizeString(input.engine || 'tai-os'),
    owner: normalizeString(input.owner || 'tai-os'),
    team: normalizeString(input.team || ''),
    supervisor: normalizeString(input.supervisor || ''),
    supervisedAgents: normalizeArray(input.supervisedAgents || []),
    capabilities: normalizeArray(input.capabilities || []),
    tools: normalizeArray(input.tools || []),
    prompts: normalizeArray(input.prompts || []),
    models: normalizeArray(input.models || []),
    policies: normalizeArray(input.policies || []),
    dependencies: normalizeArray(input.dependencies || []),
    requiredAgents: normalizeArray(input.requiredAgents || []),
    requiredCapabilities: normalizeArray(input.requiredCapabilities || []),
    requiredTools: normalizeArray(input.requiredTools || []),
    requiredPrompts: normalizeArray(input.requiredPrompts || []),
    requiredModels: normalizeArray(input.requiredModels || []),
    certified: normalizeBoolean(input.certified, false),
    certifiedAt: input.certifiedAt || null,
    certifiedBy: input.certifiedBy || null,
    certificateId: input.certificateId || null,
    certificateVersion: input.certificateVersion || null,
    certificateHash: input.certificateHash || null,
    certificateIssuedAt: input.certificateIssuedAt || null,
    certificateExpiresAt: input.certificateExpiresAt || null,
    channels: normalizeArray(input.channels || ['whatsapp', 'telegram', 'web']),
    providers: normalizeArray(input.providers || []),
    countries: normalizeArray(input.countries || []),
    compliance: normalizeArray(input.compliance || []),
    permissions: normalizeArray(input.permissions || []),
    requiredScopes: normalizeArray(input.requiredScopes || []),
    requiredRoles: normalizeArray(input.requiredRoles || []),
    allowedTenants: normalizeArray(input.allowedTenants || []),
    blockedTenants: normalizeArray(input.blockedTenants || []),
    allowedCountries: normalizeArray(input.allowedCountries || []),
    blockedCountries: normalizeArray(input.blockedCountries || []),
    tags: normalizeArray(input.tags || []),
    metadata: input.metadata && typeof input.metadata === 'object' ? input.metadata : {},
    providerNeutral: normalizeBoolean(input.providerNeutral, true),
    identityFirst: normalizeBoolean(input.identityFirst, true),
    eventDriven: normalizeBoolean(input.eventDriven, true),
    channelAgnostic: normalizeBoolean(input.channelAgnostic, true),
    partnerReady: normalizeBoolean(input.partnerReady, true),
    whiteLabelReady: normalizeBoolean(input.whiteLabelReady, true),
    multiTenant: normalizeBoolean(input.multiTenant, true),
    countryAware: normalizeBoolean(input.countryAware, true),
    complianceAware: normalizeBoolean(input.complianceAware, true),
    enterpriseReady: normalizeBoolean(input.enterpriseReady, true),
    pluginReady: normalizeBoolean(input.pluginReady, true),
    observable: normalizeBoolean(input.observable, true),
    metrics: { source: 'secretObservabilityEngine', profile: input.metricsProfile || 'default' },
    events: normalizeArray(input.events || []),
    lastActivated: null, activationCount: 0, errorCount: 0,
    explainable: normalizeBoolean(input.explainable, true),
    explanation: normalizeString(input.explanation || ''),
    reasoning: normalizeString(input.reasoning || ''),
    decisionTrace: input.decisionTrace && typeof input.decisionTrace === 'object' ? input.decisionTrace : {},
    evolvable: normalizeBoolean(input.evolvable, true),
    previousVersions: input.previousVersions && Array.isArray(input.previousVersions) ? input.previousVersions : [],
    migrationHistory: input.migrationHistory && Array.isArray(input.migrationHistory) ? input.migrationHistory : [],
    deprecatedSince: input.deprecatedSince || null,
    replacementAgent: input.replacementAgent || null,
    supportsSimulation: normalizeBoolean(input.supportsSimulation, false),
    supportsDryRun: normalizeBoolean(input.supportsDryRun, false),
    simulationEngine: input.simulationEngine || 'secretSimulationLab',
    simulationProfile: input.simulationProfile || 'default',
    autonomyLevel,
    supervisionRequired: normalizeBoolean(input.supervisionRequired, autonomyLevel !== 'autonomous' && autonomyLevel !== 'semi-autonomous'),
    humanHandoffRequired: normalizeBoolean(input.humanHandoffRequired, false),
    requiresApproval: normalizeBoolean(input.requiresApproval, false),
    requiresPayment: normalizeBoolean(input.requiresPayment, false),
    requiresHumanReview: normalizeBoolean(input.requiresHumanReview, false),
    riskLevel,
    dataSensitivity: safeSlug(input.dataSensitivity || 'internal'),
    maxSessionMinutes: normalizeNumber(input.maxSessionMinutes, 60),
    maxConcurrentSessions: normalizeNumber(input.maxConcurrentSessions, 1),
    allowedActions: normalizeArray(input.allowedActions || []),
    blockedActions: normalizeArray(input.blockedActions || []),
    escalationRules: input.escalationRules && typeof input.escalationRules === 'object' ? input.escalationRules : {},
    handoffTargets: normalizeArray(input.handoffTargets || []),
    memoryProfile: normalizeString(input.memoryProfile || 'default'),
    knowledgeProfile: normalizeString(input.knowledgeProfile || 'default'),
    personalityProfile: normalizeString(input.personalityProfile || 'default'),
    languageProfile: normalizeString(input.languageProfile || 'default'),
    createdAt, updatedAt: now()
  };
}

module.exports = { normalizeAgent, appendAuditLog, rebuildIndexes };
