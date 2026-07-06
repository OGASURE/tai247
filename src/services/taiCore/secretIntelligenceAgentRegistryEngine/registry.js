'use strict';

const {
  getRegistry, saveRegistry,
  invalidateGraphCache, invalidateDashboardCache, invalidateReportCache
} = require('./storage');
const { normalizeAgent, appendAuditLog, rebuildIndexes } = require('./agent');
const { validateAgent } = require('./validation');
const { now, normalizeString, normalizeArray, safeSlug, normalizeBoolean, normalizeNumber } = require('./helpers');
const { MAX_REGISTRY_SIZE } = require('./constants');

function getAgent(id) { const r = getRegistry(); return r.indexes?.byId?.[id] || null; }
function agentExists(id) { return getAgent(id) !== null; }

function registerAgent(input = {}, actor = 'system') {
  const agent = normalizeAgent(input);
  const validation = validateAgent(agent);
  if (!validation.valid) throw new Error(`Invalid agent: ${validation.errors.join(', ')}`);
  const registry = getRegistry();
  if (registry.agents.length >= MAX_REGISTRY_SIZE) throw new Error(`Registry size limit exceeded: ${MAX_REGISTRY_SIZE}`);
  const existingIndex = registry.agents.findIndex(a => a.id === agent.id);
  if (existingIndex >= 0) {
    const existing = registry.agents[existingIndex];
    registry.agents[existingIndex] = { ...existing, ...agent, createdAt: existing.createdAt || agent.createdAt, updatedAt: now() };
    appendAuditLog(registry, 'agent.updated', agent.id, actor, { previous: existing, current: agent });
  } else {
    registry.agents.push(agent);
    appendAuditLog(registry, 'agent.registered', agent.id, actor, { agent });
  }
  rebuildIndexes(registry); saveRegistry(registry);
  invalidateGraphCache(); invalidateDashboardCache(); invalidateReportCache();
  return { success: true, action: existingIndex >= 0 ? 'updated' : 'registered', agent: getAgent(agent.id) };
}

function updateAgent(id, updates = {}, actor = 'system') {
  const existing = getAgent(id);
  if (!existing) return { success: false, reason: 'AGENT_NOT_FOUND', id };
  const patched = { ...existing, ...updates, updatedAt: now() };
  for (const key of Object.keys(updates)) {
    switch (key) {
      case 'name': patched.name = normalizeString(updates.name); break;
      case 'title': patched.title = normalizeString(updates.title); break;
      case 'description': patched.description = normalizeString(updates.description); break;
      case 'version': patched.version = normalizeString(updates.version); break;
      case 'category': patched.category = safeSlug(updates.category); break;
      case 'role': patched.role = safeSlug(updates.role); break;
      case 'industry': patched.industry = normalizeString(updates.industry); break;
      case 'status': patched.status = safeSlug(updates.status); break;
      case 'runtimeStatus': patched.runtimeStatus = safeSlug(updates.runtimeStatus); break;
      case 'certificationLevel': patched.certificationLevel = safeSlug(updates.certificationLevel); break;
      case 'autonomyLevel': patched.autonomyLevel = safeSlug(updates.autonomyLevel); break;
      case 'riskLevel': patched.riskLevel = safeSlug(updates.riskLevel); break;
      case 'capabilities': patched.capabilities = normalizeArray(updates.capabilities); break;
      case 'tools': patched.tools = normalizeArray(updates.tools); break;
      case 'prompts': patched.prompts = normalizeArray(updates.prompts); break;
      case 'models': patched.models = normalizeArray(updates.models); break;
      case 'channels': patched.channels = normalizeArray(updates.channels); break;
      case 'providers': patched.providers = normalizeArray(updates.providers); break;
      case 'countries': patched.countries = normalizeArray(updates.countries); break;
      case 'compliance': patched.compliance = normalizeArray(updates.compliance); break;
      case 'permissions': patched.permissions = normalizeArray(updates.permissions); break;
      case 'policies': patched.policies = normalizeArray(updates.policies); break;
      case 'tags': patched.tags = normalizeArray(updates.tags); break;
      case 'metadata': patched.metadata = updates.metadata; break;
      case 'package': patched.package = normalizeString(updates.package); break;
      case 'engine': patched.engine = normalizeString(updates.engine); break;
      case 'owner': patched.owner = normalizeString(updates.owner); break;
      case 'team': patched.team = normalizeString(updates.team); break;
      case 'supervisor': patched.supervisor = normalizeString(updates.supervisor); break;
      case 'supervisedAgents': patched.supervisedAgents = normalizeArray(updates.supervisedAgents); break;
      case 'dependencies': patched.dependencies = normalizeArray(updates.dependencies); break;
      case 'requiredAgents': patched.requiredAgents = normalizeArray(updates.requiredAgents); break;
      case 'requiredCapabilities': patched.requiredCapabilities = normalizeArray(updates.requiredCapabilities); break;
      case 'requiredTools': patched.requiredTools = normalizeArray(updates.requiredTools); break;
      case 'requiredPrompts': patched.requiredPrompts = normalizeArray(updates.requiredPrompts); break;
      case 'requiredModels': patched.requiredModels = normalizeArray(updates.requiredModels); break;
      case 'requiredScopes': patched.requiredScopes = normalizeArray(updates.requiredScopes); break;
      case 'requiredRoles': patched.requiredRoles = normalizeArray(updates.requiredRoles); break;
      case 'allowedTenants': patched.allowedTenants = normalizeArray(updates.allowedTenants); break;
      case 'blockedTenants': patched.blockedTenants = normalizeArray(updates.blockedTenants); break;
      case 'allowedCountries': patched.allowedCountries = normalizeArray(updates.allowedCountries); break;
      case 'blockedCountries': patched.blockedCountries = normalizeArray(updates.blockedCountries); break;
      case 'allowedActions': patched.allowedActions = normalizeArray(updates.allowedActions); break;
      case 'blockedActions': patched.blockedActions = normalizeArray(updates.blockedActions); break;
      case 'handoffTargets': patched.handoffTargets = normalizeArray(updates.handoffTargets); break;
      case 'escalationRules': patched.escalationRules = updates.escalationRules; break;
      case 'supervisionRequired': patched.supervisionRequired = normalizeBoolean(updates.supervisionRequired); break;
      case 'humanHandoffRequired': patched.humanHandoffRequired = normalizeBoolean(updates.humanHandoffRequired); break;
      case 'requiresApproval': patched.requiresApproval = normalizeBoolean(updates.requiresApproval); break;
      case 'requiresPayment': patched.requiresPayment = normalizeBoolean(updates.requiresPayment); break;
      case 'requiresHumanReview': patched.requiresHumanReview = normalizeBoolean(updates.requiresHumanReview); break;
      case 'maxSessionMinutes': patched.maxSessionMinutes = normalizeNumber(updates.maxSessionMinutes, 60); break;
      case 'maxConcurrentSessions': patched.maxConcurrentSessions = normalizeNumber(updates.maxConcurrentSessions, 1); break;
      case 'dataSensitivity': patched.dataSensitivity = safeSlug(updates.dataSensitivity); break;
      case 'memoryProfile': patched.memoryProfile = normalizeString(updates.memoryProfile); break;
      case 'knowledgeProfile': patched.knowledgeProfile = normalizeString(updates.knowledgeProfile); break;
      case 'personalityProfile': patched.personalityProfile = normalizeString(updates.personalityProfile); break;
      case 'languageProfile': patched.languageProfile = normalizeString(updates.languageProfile); break;
      case 'certified': patched.certified = normalizeBoolean(updates.certified); break;
      case 'certifiedAt': patched.certifiedAt = updates.certifiedAt; break;
      case 'certifiedBy': patched.certifiedBy = updates.certifiedBy; break;
      case 'certificateId': patched.certificateId = updates.certificateId; break;
      case 'certificateVersion': patched.certificateVersion = updates.certificateVersion; break;
      case 'certificateHash': patched.certificateHash = updates.certificateHash; break;
      case 'certificateIssuedAt': patched.certificateIssuedAt = updates.certificateIssuedAt; break;
      case 'certificateExpiresAt': patched.certificateExpiresAt = updates.certificateExpiresAt; break;
      case 'explanation': patched.explanation = normalizeString(updates.explanation); break;
      case 'reasoning': patched.reasoning = normalizeString(updates.reasoning); break;
      case 'decisionTrace': patched.decisionTrace = updates.decisionTrace; break;
      case 'supportsSimulation': patched.supportsSimulation = normalizeBoolean(updates.supportsSimulation); break;
      case 'supportsDryRun': patched.supportsDryRun = normalizeBoolean(updates.supportsDryRun); break;
      case 'simulationEngine': patched.simulationEngine = normalizeString(updates.simulationEngine); break;
      case 'simulationProfile': patched.simulationProfile = normalizeString(updates.simulationProfile); break;
      case 'previousVersions': patched.previousVersions = updates.previousVersions; break;
      case 'migrationHistory': patched.migrationHistory = updates.migrationHistory; break;
      case 'deprecatedSince': patched.deprecatedSince = updates.deprecatedSince; break;
      case 'replacementAgent': patched.replacementAgent = updates.replacementAgent; break;
    }
  }
  const validation = validateAgent(patched);
  if (!validation.valid) throw new Error(`Invalid agent: ${validation.errors.join(', ')}`);
  const registry = getRegistry();
  const index = registry.agents.findIndex(a => a.id === id);
  if (index >= 0) registry.agents[index] = patched;
  appendAuditLog(registry, 'agent.updated', id, actor, { updates, previous: existing, current: patched });
  rebuildIndexes(registry); saveRegistry(registry);
  invalidateGraphCache(); invalidateDashboardCache(); invalidateReportCache();
  return { success: true, action: 'updated', agent: getAgent(id) };
}

function removeAgent(id, permanent = false, actor = 'system') {
  const existing = getAgent(id);
  if (!existing) return { success: false, reason: 'AGENT_NOT_FOUND', id };
  const registry = getRegistry();
  if (permanent) {
    registry.agents = registry.agents.filter(a => a.id !== id);
    appendAuditLog(registry, 'agent.permanently_removed', id, actor, { agent: existing });
  } else {
    const index = registry.agents.findIndex(a => a.id === id);
    if (index >= 0) {
      registry.agents[index].status = 'archived';
      registry.agents[index].updatedAt = now();
      appendAuditLog(registry, 'agent.archived', id, actor, { agent: registry.agents[index] });
    }
  }
  rebuildIndexes(registry); saveRegistry(registry);
  invalidateGraphCache(); invalidateDashboardCache(); invalidateReportCache();
  return { success: true, action: permanent ? 'permanently_removed' : 'archived', id };
}

function listAgents(filter = {}) {
  const registry = getRegistry();
  let agents = registry.agents.slice();
  if (filter.category) agents = agents.filter(a => a.category === safeSlug(filter.category));
  if (filter.role) agents = agents.filter(a => a.role === safeSlug(filter.role));
  if (filter.industry) agents = agents.filter(a => a.industry === safeSlug(filter.industry));
  if (filter.status) agents = agents.filter(a => a.status === safeSlug(filter.status));
  if (filter.runtimeStatus) agents = agents.filter(a => a.runtimeStatus === safeSlug(filter.runtimeStatus));
  if (filter.certificationLevel) agents = agents.filter(a => a.certificationLevel === safeSlug(filter.certificationLevel));
  if (filter.capability) agents = agents.filter(a => a.capabilities.includes(safeSlug(filter.capability)));
  if (filter.tool) agents = agents.filter(a => a.tools.includes(safeSlug(filter.tool)));
  if (filter.prompt) agents = agents.filter(a => a.prompts.includes(safeSlug(filter.prompt)));
  if (filter.model) agents = agents.filter(a => a.models.includes(safeSlug(filter.model)));
  if (filter.package) agents = agents.filter(a => a.package === safeSlug(filter.package));
  if (filter.country) agents = agents.filter(a => a.countries.includes(safeSlug(filter.country)));
  if (filter.channel) agents = agents.filter(a => a.channels.includes(safeSlug(filter.channel)));
  if (filter.provider) agents = agents.filter(a => a.providers.includes(safeSlug(filter.provider)));
  if (filter.compliance) agents = agents.filter(a => a.compliance.includes(safeSlug(filter.compliance)));
  if (filter.tag) agents = agents.filter(a => a.tags.includes(safeSlug(filter.tag)));
  if (filter.permission) agents = agents.filter(a => a.permissions.includes(safeSlug(filter.permission)));
  if (filter.supervisor) agents = agents.filter(a => a.supervisor === safeSlug(filter.supervisor));
  if (filter.team) agents = agents.filter(a => a.team === safeSlug(filter.team));
  if (filter.tenant) agents = agents.filter(a => a.allowedTenants.includes(safeSlug(filter.tenant)));
  if (filter.autonomyLevel) agents = agents.filter(a => a.autonomyLevel === safeSlug(filter.autonomyLevel));
  if (filter.riskLevel) agents = agents.filter(a => a.riskLevel === safeSlug(filter.riskLevel));
  if (filter.certified !== undefined) agents = agents.filter(a => a.certified === Boolean(filter.certified));
  return agents.sort((a, b) => a.id.localeCompare(b.id));
}

module.exports = { getAgent, agentExists, registerAgent, updateAgent, removeAgent, listAgents };
