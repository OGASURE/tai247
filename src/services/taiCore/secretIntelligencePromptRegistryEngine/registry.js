'use strict';

const {
  getRegistry, saveRegistry,
  invalidateGraphCache, invalidateDashboardCache, invalidateReportCache
} = require('./storage');
const { normalizePrompt, appendAuditLog, rebuildIndexes } = require('./prompt');
const { validatePrompt } = require('./validation');
const { now, normalizeString, normalizeArray, safeSlug, normalizeBoolean, normalizeNumber } = require('./helpers');
const { MAX_REGISTRY_SIZE } = require('./constants');

function getPrompt(id) { const r = getRegistry(); return r.indexes?.byId?.[id] || null; }
function promptExists(id) { return getPrompt(id) !== null; }

function registerPrompt(input = {}, actor = 'system') {
  const prompt = normalizePrompt(input);
  const validation = validatePrompt(prompt);
  if (!validation.valid) throw new Error(`Invalid prompt: ${validation.errors.join(', ')}`);
  const registry = getRegistry();
  if (registry.prompts.length >= MAX_REGISTRY_SIZE) throw new Error(`Registry size limit exceeded: ${MAX_REGISTRY_SIZE}`);
  const existingIndex = registry.prompts.findIndex(p => p.id === prompt.id);
  if (existingIndex >= 0) {
    const existing = registry.prompts[existingIndex];
    registry.prompts[existingIndex] = { ...existing, ...prompt, createdAt: existing.createdAt || prompt.createdAt, updatedAt: now() };
    appendAuditLog(registry, 'prompt.updated', prompt.id, actor, { previous: existing, current: prompt });
  } else {
    registry.prompts.push(prompt);
    appendAuditLog(registry, 'prompt.registered', prompt.id, actor, { prompt });
  }
  rebuildIndexes(registry); saveRegistry(registry);
  invalidateGraphCache(); invalidateDashboardCache(); invalidateReportCache();
  return { success: true, action: existingIndex >= 0 ? 'updated' : 'registered', prompt: getPrompt(prompt.id) };
}

function updatePrompt(id, updates = {}, actor = 'system') {
  const existing = getPrompt(id);
  if (!existing) return { success: false, reason: 'PROMPT_NOT_FOUND', id };
  const patched = { ...existing, ...updates, updatedAt: now() };
  for (const key of Object.keys(updates)) {
    switch (key) {
      case 'name': patched.name = normalizeString(updates.name); break;
      case 'title': patched.title = normalizeString(updates.title); break;
      case 'slug': patched.slug = safeSlug(updates.slug); break;
      case 'description': patched.description = normalizeString(updates.description); break;
      case 'version': patched.version = normalizeString(updates.version); break;
      case 'category': patched.category = safeSlug(updates.category); break;
      case 'type': patched.type = safeSlug(updates.type); break;
      case 'status': patched.status = safeSlug(updates.status); break;
      case 'runtimeStatus': patched.runtimeStatus = safeSlug(updates.runtimeStatus); break;
      case 'certificationLevel': patched.certificationLevel = safeSlug(updates.certificationLevel); break;
      case 'language': patched.language = normalizeString(updates.language); break;
      case 'temperature': patched.temperature = normalizeNumber(updates.temperature, 0.7); break;
      case 'maxTokens': patched.maxTokens = normalizeNumber(updates.maxTokens, 2000); break;
      case 'topP': patched.topP = normalizeNumber(updates.topP, 1.0); break;
      case 'frequencyPenalty': patched.frequencyPenalty = normalizeNumber(updates.frequencyPenalty, 0.0); break;
      case 'presencePenalty': patched.presencePenalty = normalizeNumber(updates.presencePenalty, 0.0); break;
      case 'capabilities': patched.capabilities = normalizeArray(updates.capabilities); break;
      case 'tools': patched.tools = normalizeArray(updates.tools); break;
      case 'models': patched.models = normalizeArray(updates.models); break;
      case 'channels': patched.channels = normalizeArray(updates.channels); break;
      case 'providers': patched.providers = normalizeArray(updates.providers); break;
      case 'countries': patched.countries = normalizeArray(updates.countries); break;
      case 'compliance': patched.compliance = normalizeArray(updates.compliance); break;
      case 'permissions': patched.permissions = normalizeArray(updates.permissions); break;
      case 'tags': patched.tags = normalizeArray(updates.tags); break;
      case 'placeholders': patched.placeholders = updates.placeholders; break;
      case 'systemPrompt': patched.systemPrompt = normalizeString(updates.systemPrompt); break;
      case 'developerPrompt': patched.developerPrompt = normalizeString(updates.developerPrompt); break;
      case 'userTemplate': patched.userTemplate = normalizeString(updates.userTemplate); break;
      case 'examples': patched.examples = updates.examples; break;
      case 'reasoningStyle': patched.reasoningStyle = normalizeString(updates.reasoningStyle); break;
      case 'chainOfThoughtAllowed': patched.chainOfThoughtAllowed = normalizeBoolean(updates.chainOfThoughtAllowed); break;
      case 'reflectionAllowed': patched.reflectionAllowed = normalizeBoolean(updates.reflectionAllowed); break;
      case 'evaluationPrompt': patched.evaluationPrompt = normalizeString(updates.evaluationPrompt); break;
      case 'repairPrompt': patched.repairPrompt = normalizeString(updates.repairPrompt); break;
      case 'fallbackPrompt': patched.fallbackPrompt = normalizeString(updates.fallbackPrompt); break;
      case 'dependencies': patched.dependencies = normalizeArray(updates.dependencies); break;
      case 'requiredPrompts': patched.requiredPrompts = normalizeArray(updates.requiredPrompts); break;
      case 'requiredAgents': patched.requiredAgents = normalizeArray(updates.requiredAgents); break;
      case 'requiredCapabilities': patched.requiredCapabilities = normalizeArray(updates.requiredCapabilities); break;
      case 'requiredTools': patched.requiredTools = normalizeArray(updates.requiredTools); break;
      case 'requiredModels': patched.requiredModels = normalizeArray(updates.requiredModels); break;
      case 'requiredPolicies': patched.requiredPolicies = normalizeArray(updates.requiredPolicies); break;
      case 'metadata': patched.metadata = updates.metadata; break;
      case 'package': patched.package = normalizeString(updates.package); break;
      case 'owner': patched.owner = normalizeString(updates.owner); break;
      case 'agent': patched.agent = normalizeString(updates.agent); break;
      case 'certified': patched.certified = normalizeBoolean(updates.certified); break;
      case 'certifiedAt': patched.certifiedAt = updates.certifiedAt; break;
      case 'certifiedBy': patched.certifiedBy = updates.certifiedBy; break;
      case 'certificateId': patched.certificateId = updates.certificateId; break;
      default: break;
    }
  }
  const validation = validatePrompt(patched);
  if (!validation.valid) throw new Error(`Invalid prompt: ${validation.errors.join(', ')}`);
  const registry = getRegistry();
  const index = registry.prompts.findIndex(p => p.id === id);
  if (index >= 0) registry.prompts[index] = patched;
  appendAuditLog(registry, 'prompt.updated', id, actor, { updates, previous: existing, current: patched });
  rebuildIndexes(registry); saveRegistry(registry);
  invalidateGraphCache(); invalidateDashboardCache(); invalidateReportCache();
  return { success: true, action: 'updated', prompt: getPrompt(id) };
}

function removePrompt(id, permanent = false, actor = 'system') {
  const existing = getPrompt(id);
  if (!existing) return { success: false, reason: 'PROMPT_NOT_FOUND', id };
  const registry = getRegistry();
  if (permanent) {
    registry.prompts = registry.prompts.filter(p => p.id !== id);
    appendAuditLog(registry, 'prompt.permanently_removed', id, actor, { prompt: existing });
  } else {
    const index = registry.prompts.findIndex(p => p.id === id);
    if (index >= 0) {
      registry.prompts[index].status = 'archived';
      registry.prompts[index].updatedAt = now();
      appendAuditLog(registry, 'prompt.archived', id, actor, { prompt: registry.prompts[index] });
    }
  }
  rebuildIndexes(registry); saveRegistry(registry);
  invalidateGraphCache(); invalidateDashboardCache(); invalidateReportCache();
  return { success: true, action: permanent ? 'permanently_removed' : 'archived', id };
}

function listPrompts(filter = {}) {
  const registry = getRegistry();
  let prompts = registry.prompts.slice();
  if (filter.category) prompts = prompts.filter(p => p.category === safeSlug(filter.category));
  if (filter.type) prompts = prompts.filter(p => p.type === safeSlug(filter.type));
  if (filter.status) prompts = prompts.filter(p => p.status === safeSlug(filter.status));
  if (filter.runtimeStatus) prompts = prompts.filter(p => p.runtimeStatus === safeSlug(filter.runtimeStatus));
  if (filter.certificationLevel) prompts = prompts.filter(p => p.certificationLevel === safeSlug(filter.certificationLevel));
  if (filter.agent) prompts = prompts.filter(p => p.agent === safeSlug(filter.agent));
  if (filter.capability) prompts = prompts.filter(p => p.capabilities.includes(safeSlug(filter.capability)));
  if (filter.tool) prompts = prompts.filter(p => p.tools.includes(safeSlug(filter.tool)));
  if (filter.model) prompts = prompts.filter(p => p.models.includes(safeSlug(filter.model)));
  if (filter.language) prompts = prompts.filter(p => p.language === safeSlug(filter.language));
  if (filter.package) prompts = prompts.filter(p => p.package === safeSlug(filter.package));
  if (filter.country) prompts = prompts.filter(p => p.countries.includes(safeSlug(filter.country)));
  if (filter.channel) prompts = prompts.filter(p => p.channels.includes(safeSlug(filter.channel)));
  if (filter.provider) prompts = prompts.filter(p => p.providers.includes(safeSlug(filter.provider)));
  if (filter.compliance) prompts = prompts.filter(p => p.compliance.includes(safeSlug(filter.compliance)));
  if (filter.tag) prompts = prompts.filter(p => p.tags.includes(safeSlug(filter.tag)));
  if (filter.permission) prompts = prompts.filter(p => p.permissions.includes(safeSlug(filter.permission)));
  if (filter.certified !== undefined) prompts = prompts.filter(p => p.certified === Boolean(filter.certified));
  return prompts.sort((a, b) => a.id.localeCompare(b.id));
}

module.exports = { getPrompt, promptExists, registerPrompt, updatePrompt, removePrompt, listPrompts };
