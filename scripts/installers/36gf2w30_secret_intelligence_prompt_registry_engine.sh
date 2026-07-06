#!/usr/bin/env bash
set -euo pipefail

cd ~/tai247

echo "========== W30 SECRET INTELLIGENCE PROMPT REGISTRY ENGINE INSTALLER =========="
echo

BACKUP_DIR="backups/w30-$(date +%Y%m%d_%H%M%S)"
mkdir -p "$BACKUP_DIR"

ENGINE_DIR="src/services/taiCore/secretIntelligencePromptRegistryEngine"
DOC_DIR="docs/secret-intelligence/w30-prompt-registry"
TEST_FILE="tests/secret-intelligence-prompt-registry-engine.test.js"
INSTALLER_FILE="scripts/installers/36gf2w30_secret_intelligence_prompt_registry_engine.sh"
CORE_INDEX="src/services/taiCore/index.js"

ENGINE_EXISTED=false
DOC_EXISTED=false

if [ -d "$ENGINE_DIR" ]; then
  ENGINE_EXISTED=true
  cp -r "$ENGINE_DIR" "$BACKUP_DIR/engine_backup"
  echo "✅ Backed up existing $ENGINE_DIR"
fi

if [ -d "$DOC_DIR" ]; then
  DOC_EXISTED=true
  cp -r "$DOC_DIR" "$BACKUP_DIR/docs_backup"
  echo "✅ Backed up existing $DOC_DIR"
fi

if [ -f "$CORE_INDEX" ]; then
  cp "$CORE_INDEX" "$BACKUP_DIR/index.backup.js"
  echo "✅ Backed up $CORE_INDEX"
fi

rollback() {
  echo
  echo "⚠️  INSTALLATION FAILED — Rolling back..."
  if [ -f "$BACKUP_DIR/index.backup.js" ]; then
    cp "$BACKUP_DIR/index.backup.js" "$CORE_INDEX"
    echo "✅ Restored $CORE_INDEX"
  fi
  if [ "$ENGINE_EXISTED" = true ] && [ -d "$BACKUP_DIR/engine_backup" ]; then
    rm -rf "$ENGINE_DIR"
    cp -r "$BACKUP_DIR/engine_backup" "$ENGINE_DIR"
    echo "✅ Restored $ENGINE_DIR"
  elif [ "$ENGINE_EXISTED" = false ] && [ -d "$ENGINE_DIR" ]; then
    rm -rf "$ENGINE_DIR"
    echo "✅ Removed newly created $ENGINE_DIR"
  fi
  if [ "$DOC_EXISTED" = true ] && [ -d "$BACKUP_DIR/docs_backup" ]; then
    rm -rf "$DOC_DIR"
    cp -r "$BACKUP_DIR/docs_backup" "$DOC_DIR"
    echo "✅ Restored $DOC_DIR"
  elif [ "$DOC_EXISTED" = false ] && [ -d "$DOC_DIR" ]; then
    rm -rf "$DOC_DIR"
    echo "✅ Removed newly created $DOC_DIR"
  fi
  echo "✅ Rollback complete"
  exit 1
}

trap rollback ERR

echo "=== CREATING DIRECTORIES ==="
mkdir -p "$ENGINE_DIR" "$DOC_DIR" tests scripts/installers
echo

# ============================================================
# CONSTANTS.JS
# ============================================================
cat > "$ENGINE_DIR/constants.js" << 'NODE'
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
NODE
node -c "$ENGINE_DIR/constants.js" 2>/dev/null || { echo "❌ constants.js syntax error"; exit 1; }

# ============================================================
# HELPERS.JS
# ============================================================
cat > "$ENGINE_DIR/helpers.js" << 'NODE'
'use strict';

const crypto = require('crypto');
const { randomUUID } = require('crypto');

function now() { return new Date().toISOString(); }
function safeSlug(v) {
  return String(v || '').trim().toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120);
}
function normalizeArray(arr) {
  if (!Array.isArray(arr)) return [];
  return [...new Set(arr.map(item => safeSlug(item)).filter(Boolean))];
}
function normalizeString(v) { return String(v || '').trim(); }
function normalizeBoolean(v, fb = true) { return v !== undefined && v !== null ? Boolean(v) : fb; }
function normalizeNumber(v, fb = 0) { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : fb; }
function generateId() { return `prompt_${randomUUID().replace(/-/g, '').slice(0, 16)}`; }
function computeChecksum(data) { return crypto.createHash('sha256').update(JSON.stringify(data)).digest('hex'); }

module.exports = {
  now, safeSlug, normalizeArray, normalizeString, normalizeBoolean,
  normalizeNumber, generateId, computeChecksum
};
NODE
node -c "$ENGINE_DIR/helpers.js" 2>/dev/null || { echo "❌ helpers.js syntax error"; exit 1; }

# ============================================================
# STORAGE.JS
# ============================================================
cat > "$ENGINE_DIR/storage.js" << 'NODE'
'use strict';

const fs = require('fs'); const path = require('path');
const { now, computeChecksum } = require('./helpers');

const DOC_ROOT = path.resolve(process.cwd(), 'docs/secret-intelligence/w30-prompt-registry');
const REGISTRY_PATH = path.join(DOC_ROOT, 'prompt-registry.json');
const DASHBOARD_PATH = path.join(DOC_ROOT, 'prompt-dashboard.json');
const REPORT_PATH = path.join(DOC_ROOT, 'prompt-report.json');

const ENGINE_NAME = 'secretIntelligencePromptRegistryEngine';
const ENGINE_VERSION = '1.0.0';
const SCHEMA_VERSION = '1.0.0';

let registryCache = null, dirty = true;
let graphCache = null, graphDirty = true;
let dashboardCache = null, dashboardCacheRevision = -1;
let reportCache = null, reportCacheRevision = -1;
let currentRevision = 0, currentChecksum = null;

function ensureDir() { fs.mkdirSync(DOC_ROOT, { recursive: true }); }
function readJson(p, fb) {
  try { if (!fs.existsSync(p)) return fb; const r = fs.readFileSync(p, 'utf8'); if (!r.trim()) return fb; return JSON.parse(r); } catch { return fb; }
}
function writeJsonAtomic(p, d) {
  ensureDir(); const tmp = p + '.tmp.' + Date.now(); const bk = p + '.backup';
  if (fs.existsSync(p)) fs.copyFileSync(p, bk);
  fs.writeFileSync(tmp, JSON.stringify(d, null, 2)); fs.renameSync(tmp, p); return p;
}
function getFreshRegistry() {
  return { engine: ENGINE_NAME, engineVersion: ENGINE_VERSION, schemaVersion: SCHEMA_VERSION,
    minimumEngineVersion: '1.0.0', minimumRegistryVersion: '1.0.0',
    registryRevision: 0, checksum: null, initialized: true, prompts: [], auditLog: [], indexes: {},
    createdAt: now(), updatedAt: now() };
}
function loadRegistry() {
  if (registryCache && !dirty) return registryCache;
  const raw = readJson(REGISTRY_PATH, null);
  if (raw && Array.isArray(raw.prompts)) {
    registryCache = raw; dirty = false;
    currentRevision = raw.registryRevision || 0; currentChecksum = raw.checksum || null;
    return registryCache;
  }
  const fresh = getFreshRegistry(); registryCache = fresh; dirty = false;
  currentRevision = 0; currentChecksum = null; graphDirty = true;
  dashboardCacheRevision = -1; reportCacheRevision = -1;
  return registryCache;
}
function saveRegistry(registry) {
  registry.registryRevision = (registry.registryRevision || 0) + 1;
  registry.updatedAt = now(); registry.checksum = computeChecksum(registry);
  registryCache = registry; dirty = false;
  currentRevision = registry.registryRevision; currentChecksum = registry.checksum;
  graphDirty = true; dashboardCacheRevision = -1; reportCacheRevision = -1;
  writeJsonAtomic(REGISTRY_PATH, registry); return registry;
}
function getRegistry() { return loadRegistry(); }
function getRegistryRevision() { return currentRevision; }
function getRegistryChecksum() { return currentChecksum; }
function getEngineInfo() { return { engine: ENGINE_NAME, version: ENGINE_VERSION, schema: SCHEMA_VERSION }; }
function invalidateGraphCache() { graphDirty = true; graphCache = null; }
function invalidateDashboardCache() { dashboardCacheRevision = -1; dashboardCache = null; }
function invalidateReportCache() { reportCacheRevision = -1; reportCache = null; }
function getGraphCache() { return graphCache; }
function setGraphCache(g) { graphCache = g; graphDirty = false; }
function getDashboardCache() { return dashboardCache; }
function setDashboardCache(d) { dashboardCache = d; dashboardCacheRevision = getRegistryRevision(); }
function getReportCache() { return reportCache; }
function setReportCache(r) { reportCache = r; reportCacheRevision = getRegistryRevision(); }

module.exports = {
  DOC_ROOT, REGISTRY_PATH, DASHBOARD_PATH, REPORT_PATH,
  ENGINE_NAME, ENGINE_VERSION, SCHEMA_VERSION,
  ensureDir, readJson, writeJsonAtomic, getFreshRegistry,
  loadRegistry, saveRegistry, getRegistry, getRegistryRevision,
  getRegistryChecksum, getEngineInfo,
  invalidateGraphCache, invalidateDashboardCache, invalidateReportCache,
  getGraphCache, setGraphCache, getDashboardCache, setDashboardCache,
  getReportCache, setReportCache, now
};
NODE
node -c "$ENGINE_DIR/storage.js" 2>/dev/null || { echo "❌ storage.js syntax error"; exit 1; }

# ============================================================
# VALIDATION.JS
# ============================================================
cat > "$ENGINE_DIR/validation.js" << 'NODE'
'use strict';

const {
  PROMPT_STATUSES, RUNTIME_STATUSES, CERTIFICATION_LEVELS,
  PROMPT_CATEGORIES, PROMPT_TYPES
} = require('./constants');

function validatePrompt(prompt, options = {}) {
  const { strict = true, status = prompt.status } = options;
  const errors = [];
  const isActiveOrCertified = status === 'active' || status === 'certified';

  if (!prompt.id) errors.push('Missing id');
  if (!prompt.slug) errors.push('Missing slug');
  if (!prompt.name) errors.push('Missing name');
  if (!prompt.category) errors.push('Missing category');
  if (!prompt.type) errors.push('Missing type');

  if (prompt.category && !PROMPT_CATEGORIES.includes(prompt.category)) errors.push(`Invalid category: ${prompt.category}`);
  if (prompt.type && !PROMPT_TYPES.includes(prompt.type)) errors.push(`Invalid type: ${prompt.type}`);
  if (prompt.status && !PROMPT_STATUSES.includes(prompt.status)) errors.push(`Invalid status: ${prompt.status}`);
  if (prompt.runtimeStatus && !RUNTIME_STATUSES.includes(prompt.runtimeStatus)) errors.push(`Invalid runtime status: ${prompt.runtimeStatus}`);
  if (prompt.certificationLevel && !CERTIFICATION_LEVELS.includes(prompt.certificationLevel)) errors.push(`Invalid certification level: ${prompt.certificationLevel}`);

  if (isActiveOrCertified || strict) {
    if (!prompt.providerNeutral) errors.push('Must be provider neutral');
    if (!prompt.identityFirst) errors.push('Must be identity first');
    if (!prompt.eventDriven) errors.push('Must be event driven');
    if (!prompt.channelAgnostic) errors.push('Must be channel agnostic');
    if (!prompt.partnerReady) errors.push('Must be partner ready');
    if (!prompt.whiteLabelReady) errors.push('Must be white label ready');
    if (!prompt.observable) errors.push('Must be observable');
    if (!prompt.explainable) errors.push('Must be explainable');
    if (!prompt.evolvable) errors.push('Must be evolvable');
  }

  if (prompt.placeholders && Array.isArray(prompt.placeholders)) {
    for (const ph of prompt.placeholders) {
      if (!ph.key || !ph.description) errors.push(`Placeholder missing key or description`);
    }
  }

  return { valid: errors.length === 0, errors };
}

module.exports = { validatePrompt };
NODE
node -c "$ENGINE_DIR/validation.js" 2>/dev/null || { echo "❌ validation.js syntax error"; exit 1; }

# ============================================================
# PROMPT.JS
# ============================================================
cat > "$ENGINE_DIR/prompt.js" << 'NODE'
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
NODE
node -c "$ENGINE_DIR/prompt.js" 2>/dev/null || { echo "❌ prompt.js syntax error"; exit 1; }

# ============================================================
# REGISTRY.JS
# ============================================================
cat > "$ENGINE_DIR/registry.js" << 'NODE'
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
NODE
node -c "$ENGINE_DIR/registry.js" 2>/dev/null || { echo "❌ registry.js syntax error"; exit 1; }

# ============================================================
# CERTIFICATION.JS
# ============================================================
cat > "$ENGINE_DIR/certification.js" << 'NODE'
'use strict';

const { getPrompt, updatePrompt, listPrompts } = require('./registry');
const { CERTIFICATION_LEVELS } = require('./constants');
const { now } = require('./helpers');

function certifyPrompt(id, certificateData = {}, actor = 'system') {
  const existing = getPrompt(id);
  if (!existing) return { success: false, reason: 'PROMPT_NOT_FOUND', id };
  const updates = {
    certified: true,
    certifiedAt: certificateData.certifiedAt || now(),
    certifiedBy: certificateData.certifiedBy || actor,
    certificateId: certificateData.certificateId || `cert_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    certificationLevel: certificateData.certificationLevel || 'certified'
  };
  if (!CERTIFICATION_LEVELS.includes(updates.certificationLevel)) return { success: false, reason: 'INVALID_CERTIFICATION_LEVEL', level: updates.certificationLevel };
  return updatePrompt(id, updates, actor);
}

function decertifyPrompt(id, reason = 'revoked', actor = 'system') {
  const existing = getPrompt(id);
  if (!existing) return { success: false, reason: 'PROMPT_NOT_FOUND', id };
  if (!existing.certified) return { success: false, reason: 'PROMPT_NOT_CERTIFIED', id };
  const updates = {
    certified: false, certifiedAt: null, certifiedBy: null,
    certificateId: null, certificationLevel: 'internal',
    metadata: { ...existing.metadata, decertifiedAt: now(), decertifiedBy: actor, decertificationReason: reason }
  };
  return updatePrompt(id, updates, actor);
}

function isCertified(id) { const p = getPrompt(id); return p ? p.certified === true : false; }
function isCertificationLevel(id, level) { const p = getPrompt(id); return p ? p.certificationLevel === level : false; }
function listCertifiedPrompts(filter = {}) { return listPrompts({ ...filter, status: 'certified', certified: true }); }

module.exports = { certifyPrompt, decertifyPrompt, isCertified, isCertificationLevel, listCertifiedPrompts };
NODE
node -c "$ENGINE_DIR/certification.js" 2>/dev/null || { echo "❌ certification.js syntax error"; exit 1; }

# ============================================================
# SEARCH.JS
# ============================================================
cat > "$ENGINE_DIR/search.js" << 'NODE'
'use strict';

const { getPrompt, listPrompts } = require('./registry');
const { getRegistry } = require('./storage');
const { safeSlug } = require('./helpers');

function makeFinder(field) {
  return function(value) {
    const registry = getRegistry();
    const ids = registry.indexes?.[field]?.[safeSlug(value)] || [];
    return ids.map(id => getPrompt(id)).filter(Boolean);
  };
}

function findByCategory(c) { return makeFinder('byCategory')(c); }
function findByType(t) { return makeFinder('byType')(t); }
function findByAgent(a) { return makeFinder('byAgent')(a); }
function findByCapability(c) { return makeFinder('byCapability')(c); }
function findByTool(t) { return makeFinder('byTool')(t); }
function findByModel(m) { return makeFinder('byModel')(m); }
function findByProvider(p) { return makeFinder('byProvider')(p); }
function findByCountry(c) { return makeFinder('byCountry')(c); }
function findByCompliance(c) { return makeFinder('byCompliance')(c); }
function findByPackage(p) { return makeFinder('byPackage')(p); }
function findByStatus(s) { return makeFinder('byStatus')(s); }
function findByRuntimeStatus(r) { return makeFinder('byRuntimeStatus')(r); }
function findByCertificationLevel(c) { return makeFinder('byCertificationLevel')(c); }
function findByTag(t) { return makeFinder('byTag')(t); }
function findByLanguage(l) { return makeFinder('byLanguage')(l); }
function findByPermission(p) { return makeFinder('byPermission')(p); }
function findByDependency(d) { return makeFinder('byDependency')(d); }
function findByRequiredPrompt(r) { return makeFinder('byRequiredPrompt')(r); }
function findByRequiredAgent(r) { return makeFinder('byRequiredAgent')(r); }
function findByRequiredCapability(r) { return makeFinder('byRequiredCapability')(r); }
function findByRequiredTool(r) { return makeFinder('byRequiredTool')(r); }
function findByRequiredModel(r) { return makeFinder('byRequiredModel')(r); }

module.exports = {
  findByCategory, findByType, findByAgent, findByCapability, findByTool,
  findByModel, findByProvider, findByCountry, findByCompliance,
  findByPackage, findByStatus, findByRuntimeStatus, findByCertificationLevel,
  findByTag, findByLanguage, findByPermission, findByDependency,
  findByRequiredPrompt, findByRequiredAgent, findByRequiredCapability,
  findByRequiredTool, findByRequiredModel
};
NODE
node -c "$ENGINE_DIR/search.js" 2>/dev/null || { echo "❌ search.js syntax error"; exit 1; }

# ============================================================
# GRAPH.JS
# ============================================================
cat > "$ENGINE_DIR/graph.js" << 'NODE'
'use strict';

const {
  getRegistry, getGraphCache, setGraphCache,
  invalidateGraphCache, getRegistryRevision
} = require('./storage');
const { safeSlug } = require('./helpers');

function buildDependencyGraph() {
  const cache = getGraphCache();
  if (cache) return cache;

  const registry = getRegistry();
  const graph = {};

  for (const prompt of registry.prompts) {
    graph[prompt.id] = {
      id: prompt.id, name: prompt.name, slug: prompt.slug,
      category: prompt.category, type: prompt.type,
      status: prompt.status, runtimeStatus: prompt.runtimeStatus,
      certificationLevel: prompt.certificationLevel,
      agent: prompt.agent,
      promptEdges: [],
      externalReferences: [],
      depth: 0, certified: prompt.certified,
      dependencies: prompt.dependencies || [],
      requiredPrompts: prompt.requiredPrompts || [],
      requiredAgents: prompt.requiredAgents || [],
      requiredCapabilities: prompt.requiredCapabilities || [],
      requiredTools: prompt.requiredTools || [],
      requiredModels: prompt.requiredModels || [],
      requiredPolicies: prompt.requiredPolicies || [],
      dependents: []
    };
  }

  for (const prompt of registry.prompts) {
    const targets = [
      ...(prompt.dependencies || []),
      ...(prompt.requiredPrompts || [])
    ].filter(Boolean);
    for (const target of targets) {
      if (graph[target]) {
        if (!graph[prompt.id].promptEdges.includes(target)) {
          graph[prompt.id].promptEdges.push(target);
        }
        if (!graph[target].dependents.includes(prompt.id)) {
          graph[target].dependents.push(prompt.id);
        }
      }
    }
    const refs = [
      ...(prompt.requiredAgents || []),
      ...(prompt.requiredCapabilities || []),
      ...(prompt.requiredTools || []),
      ...(prompt.requiredModels || []),
      ...(prompt.requiredPolicies || [])
    ];
    for (const ref of refs) {
      if (!graph[prompt.id].externalReferences.includes(ref)) {
        graph[prompt.id].externalReferences.push(ref);
      }
    }
  }

  const inDegree = {};
  const sorted = [];
  const queue = [];
  for (const id in graph) {
    inDegree[id] = graph[id].promptEdges.length;
    if (inDegree[id] === 0) queue.push(id);
  }
  while (queue.length > 0) {
    const node = queue.shift();
    sorted.push(node);
    for (const dependent of graph[node].dependents) {
      inDegree[dependent]--;
      if (inDegree[dependent] === 0) queue.push(dependent);
    }
  }
  for (let i = 0; i < sorted.length; i++) {
    const id = sorted[i];
    if (graph[id]) graph[id].depth = i;
  }
  setGraphCache(graph);
  return graph;
}

function getDependencies(id) {
  const graph = buildDependencyGraph();
  const node = graph[id];
  if (!node) return [];
  const result = [];
  const seen = new Set();
  for (const depId of node.promptEdges) {
    if (graph[depId] && !seen.has(depId)) {
      seen.add(depId);
      result.push(graph[depId]);
    }
  }
  return result;
}

function getDependents(id) {
  const graph = buildDependencyGraph();
  const node = graph[id];
  if (!node) return [];
  return node.dependents || [];
}

function detectCircularDependencies() {
  const graph = buildDependencyGraph();
  const cycles = [];
  const visited = new Set();
  const recursionStack = new Set();
  const path = [];
  function dfs(nodeId) {
    if (recursionStack.has(nodeId)) {
      const start = path.indexOf(nodeId);
      if (start !== -1) cycles.push(path.slice(start).concat(nodeId));
      return;
    }
    if (visited.has(nodeId)) return;
    visited.add(nodeId); recursionStack.add(nodeId); path.push(nodeId);
    const node = graph[nodeId];
    if (node) { for (const dep of node.promptEdges) { if (graph[dep]) dfs(dep); } }
    path.pop(); recursionStack.delete(nodeId);
  }
  for (const id in graph) { if (!visited.has(id)) dfs(id); }
  const unique = [];
  const seen = new Set();
  for (const c of cycles) {
    const key = c.slice().sort().join('->');
    if (!seen.has(key)) { seen.add(key); unique.push(c); }
  }
  return unique;
}

function resolveExecutionOrder() {
  const graph = buildDependencyGraph();
  const inDegree = {};
  const queue = [];
  const result = [];
  for (const id in graph) {
    const node = graph[id];
    inDegree[id] = node.promptEdges.length;
    if (inDegree[id] === 0 && node.runtimeStatus === 'enabled') queue.push(id);
  }
  while (queue.length > 0) {
    queue.sort((a, b) => graph[a].depth - graph[b].depth);
    const node = queue.shift();
    result.push(node);
    for (const dependent of graph[node].dependents) {
      inDegree[dependent]--;
      if (inDegree[dependent] === 0 && graph[dependent].runtimeStatus === 'enabled') queue.push(dependent);
    }
  }
  return result;
}

function findBrokenDependencies() {
  const registry = getRegistry();
  const allIds = new Set(registry.prompts.map(p => p.id));
  const broken = [];
  for (const prompt of registry.prompts) {
    const targets = [...(prompt.dependencies || []), ...(prompt.requiredPrompts || [])].filter(Boolean);
    for (const target of targets) {
      if (!allIds.has(target)) broken.push({ prompt: prompt.id, missingPrompt: target });
    }
  }
  return broken;
}

function findBrokenExternalReferences() {
  const registry = getRegistry();
  const broken = [];
  for (const prompt of registry.prompts) {
    for (const agent of prompt.requiredAgents || []) {
      if (!registry.prompts.some(p => p.agent === agent)) {
        broken.push({ prompt: prompt.id, missingAgent: agent });
      }
    }
    for (const cap of prompt.requiredCapabilities || []) {
      if (!registry.prompts.some(p => p.capabilities.includes(cap))) {
        broken.push({ prompt: prompt.id, missingCapability: cap });
      }
    }
    for (const tool of prompt.requiredTools || []) {
      if (!registry.prompts.some(p => p.tools.includes(tool))) {
        broken.push({ prompt: prompt.id, missingTool: tool });
      }
    }
    for (const model of prompt.requiredModels || []) {
      if (!registry.prompts.some(p => p.models.includes(model))) {
        broken.push({ prompt: prompt.id, missingModel: model });
      }
    }
  }
  return broken;
}

function findOrphanPrompts() {
  const graph = buildDependencyGraph();
  const orphans = [];
  for (const id in graph) {
    const node = graph[id];
    if (node.promptEdges.length === 0 && node.dependents.length === 0) orphans.push(id);
  }
  return orphans;
}

function findDuplicatePrompts() {
  const registry = getRegistry();
  const nameMap = {};
  const duplicates = [];
  for (const prompt of registry.prompts) {
    const key = safeSlug(prompt.name);
    if (!nameMap[key]) nameMap[key] = [];
    nameMap[key].push(prompt.id);
  }
  for (const [key, ids] of Object.entries(nameMap)) {
    if (ids.length > 1) duplicates.push({ name: key, ids });
  }
  return duplicates;
}

module.exports = {
  buildDependencyGraph, getDependencies, getDependents,
  detectCircularDependencies, resolveExecutionOrder,
  findBrokenDependencies, findBrokenExternalReferences,
  findOrphanPrompts, findDuplicatePrompts
};
NODE
node -c "$ENGINE_DIR/graph.js" 2>/dev/null || { echo "❌ graph.js syntax error"; exit 1; }

# ============================================================
# DISCOVERY.JS
# ============================================================
cat > "$ENGINE_DIR/discovery.js" << 'NODE'
'use strict';

const { listPrompts } = require('./registry');
const { safeSlug } = require('./helpers');

function discoverPrompts(filter = {}) { return listPrompts(filter); }
function discoverByAgent(a) { return listPrompts({ agent: safeSlug(a) }); }
function discoverByCapability(c) { return listPrompts({ capability: safeSlug(c) }); }
function discoverByTool(t) { return listPrompts({ tool: safeSlug(t) }); }
function discoverByModel(m) { return listPrompts({ model: safeSlug(m) }); }
function discoverByLanguage(l) { return listPrompts({ language: safeSlug(l) }); }
function discoverByCategory(c) { return listPrompts({ category: safeSlug(c) }); }
function discoverByChannel(c) { return listPrompts({ channel: safeSlug(c) }); }
function discoverByCountry(c) { return listPrompts({ country: safeSlug(c) }); }
function discoverByCompliance(c) { return listPrompts({ compliance: safeSlug(c) }); }

module.exports = {
  discoverPrompts, discoverByAgent, discoverByCapability, discoverByTool,
  discoverByModel, discoverByLanguage, discoverByCategory,
  discoverByChannel, discoverByCountry, discoverByCompliance
};
NODE
node -c "$ENGINE_DIR/discovery.js" 2>/dev/null || { echo "❌ discovery.js syntax error"; exit 1; }

# ============================================================
# DASHBOARD.JS
# ============================================================
cat > "$ENGINE_DIR/dashboard.js" << 'NODE'
'use strict';

const {
  getRegistry, getRegistryRevision,
  getDashboardCache, setDashboardCache, now
} = require('./storage');
const {
  buildDependencyGraph, detectCircularDependencies,
  findBrokenDependencies, findBrokenExternalReferences,
  findOrphanPrompts, findDuplicatePrompts
} = require('./graph');

function dashboard() {
  const cache = getDashboardCache();
  const currentRevision = getRegistryRevision();
  if (cache && cache._revision === currentRevision) return cache;

  const registry = getRegistry(); const prompts = registry.prompts;
  const graph = buildDependencyGraph();
  const cycles = detectCircularDependencies();
  const broken = findBrokenDependencies();
  const brokenExt = findBrokenExternalReferences();
  const orphans = findOrphanPrompts();
  const duplicates = findDuplicatePrompts();

  const byCategory = {}, byType = {}, byAgent = {}, byStatus = {}, byRuntimeStatus = {};
  const byCertificationLevel = {}, byChannel = {}, byCountry = {}, byProvider = {};
  const byCompliance = {}, byPackage = {}, byLanguage = {}, byModel = {};

  for (const prompt of prompts) {
    byCategory[prompt.category] = (byCategory[prompt.category] || 0) + 1;
    byType[prompt.type] = (byType[prompt.type] || 0) + 1;
    if (prompt.agent) byAgent[prompt.agent] = (byAgent[prompt.agent] || 0) + 1;
    byStatus[prompt.status] = (byStatus[prompt.status] || 0) + 1;
    byRuntimeStatus[prompt.runtimeStatus] = (byRuntimeStatus[prompt.runtimeStatus] || 0) + 1;
    byCertificationLevel[prompt.certificationLevel] = (byCertificationLevel[prompt.certificationLevel] || 0) + 1;
    for (const ch of prompt.channels) byChannel[ch] = (byChannel[ch] || 0) + 1;
    for (const c of prompt.countries) byCountry[c] = (byCountry[c] || 0) + 1;
    for (const p of prompt.providers) byProvider[p] = (byProvider[p] || 0) + 1;
    for (const c of prompt.compliance) byCompliance[c] = (byCompliance[c] || 0) + 1;
    if (prompt.package) byPackage[prompt.package] = (byPackage[prompt.package] || 0) + 1;
    if (prompt.language) byLanguage[prompt.language] = (byLanguage[prompt.language] || 0) + 1;
    for (const m of prompt.models) byModel[m] = (byModel[m] || 0) + 1;
  }

  const graphNodes = Object.values(graph);
  const running = graphNodes.filter(n => n.status === 'active' && n.runtimeStatus === 'enabled');

  const result = {
    engine: registry.engine, engineVersion: registry.engineVersion,
    schemaVersion: registry.schemaVersion,
    registryRevision: registry.registryRevision,
    checksum: registry.checksum, initialized: true,
    generatedAt: now(), _revision: getRegistryRevision(),
    summary: {
      totalPrompts: prompts.length,
      activePrompts: prompts.filter(p => p.status === 'active').length,
      enabledPrompts: prompts.filter(p => p.runtimeStatus === 'enabled').length,
      certifiedPrompts: prompts.filter(p => p.certified).length,
      internalPrompts: prompts.filter(p => p.certificationLevel === 'internal').length,
      experimentalPrompts: prompts.filter(p => p.certificationLevel === 'experimental').length,
      communityPrompts: prompts.filter(p => p.certificationLevel === 'community').length,
      archivedPrompts: prompts.filter(p => p.status === 'archived').length,
      blockedPrompts: prompts.filter(p => p.status === 'blocked').length,
      categories: Object.keys(byCategory).length,
      types: Object.keys(byType).length,
      agents: Object.keys(byAgent).length,
      capabilities: new Set(prompts.flatMap(p => p.capabilities)).size,
      tools: new Set(prompts.flatMap(p => p.tools)).size,
      models: new Set(prompts.flatMap(p => p.models)).size,
      channels: Object.keys(byChannel).length,
      countries: Object.keys(byCountry).length,
      providers: Object.keys(byProvider).length,
      packages: Object.keys(byPackage).length,
      languages: Object.keys(byLanguage).length,
      partnerReadyCount: prompts.filter(p => p.partnerReady).length,
      whiteLabelReadyCount: prompts.filter(p => p.whiteLabelReady).length,
      observableCount: prompts.filter(p => p.observable).length,
      explainableCount: prompts.filter(p => p.explainable).length,
      evolvableCount: prompts.filter(p => p.evolvable).length,
      brokenDependencies: broken.length,
      brokenExternalReferences: brokenExt.length,
      circularDependencies: cycles.length,
      orphanPrompts: orphans.length,
      duplicatePrompts: duplicates.length
    },
    breakdown: {
      byCategory, byType, byAgent, byStatus, byRuntimeStatus,
      byCertificationLevel, byChannel, byCountry, byProvider,
      byCompliance, byPackage, byLanguage, byModel
    },
    health: {
      status: cycles.length > 0 || broken.length > 0 || brokenExt.length > 0 ? 'warning' : 'healthy',
      brokenDependencies: broken.length, brokenExternalReferences: brokenExt.length,
      circularDependencies: cycles.length, orphanPrompts: orphans.length,
      duplicatePrompts: duplicates.length, enabledExecutionOrder: running.map(n => n.id)
    },
    topCategories: Object.entries(byCategory).sort((a, b) => b[1] - a[1]).slice(0, 10),
    dependencies: { graph, circular: cycles },
    issues: { brokenDependencies: broken, brokenExternalReferences: brokenExt, orphanPrompts: orphans, duplicatePrompts: duplicates },
    auditSummary: { totalEntries: (registry.auditLog || []).length, lastEntry: registry.auditLog?.slice(-1)[0] || null }
  };

  setDashboardCache(result);
  return result;
}

module.exports = { dashboard };
NODE
node -c "$ENGINE_DIR/dashboard.js" 2>/dev/null || { echo "❌ dashboard.js syntax error"; exit 1; }

# ============================================================
# REPORT.JS
# ============================================================
cat > "$ENGINE_DIR/report.js" << 'NODE'
'use strict';

const { DASHBOARD_PATH, REPORT_PATH, writeJsonAtomic, getReportCache, setReportCache, getRegistryRevision } = require('./storage');
const { dashboard } = require('./dashboard');
const { buildDependencyGraph } = require('./graph');
const { now } = require('./helpers');

function report() {
  const cache = getReportCache();
  const currentRevision = getRegistryRevision();
  if (cache && cache._revision === currentRevision) return cache;

  const d = dashboard();
  const graph = buildDependencyGraph();
  const result = {
    engine: d.engine, engineVersion: d.engineVersion, schemaVersion: d.schemaVersion,
    registryRevision: d.registryRevision, checksum: d.checksum, initialized: true,
    title: 'Secret Intelligence Prompt Registry Report',
    generatedAt: now(), _revision: getRegistryRevision(),
    purpose: 'Canonical registry of every prompt available inside TAI.',
    architecture: {
      aiFirst: true, eventDriven: true, providerNeutral: true, modular: true,
      pluginBased: true, observable: true, explainable: true, extensible: true,
      multiTenant: true, countryAware: true, complianceAware: true,
      partnerReady: true, whiteLabelReady: true
    },
    dashboard: d,
    dependencies: { graph },
    brokenDependencies: d.issues.brokenDependencies,
    brokenExternalReferences: d.issues.brokenExternalReferences,
    orphanPrompts: d.issues.orphanPrompts,
    duplicatePrompts: d.issues.duplicatePrompts,
    certification: {
      certified: d.summary.certifiedPrompts,
      internal: d.summary.internalPrompts,
      experimental: d.summary.experimentalPrompts,
      community: d.summary.communityPrompts
    },
    statistics: require('./stats').statistics(),
    summary: require('./stats').summary(),
    health: require('./stats').health(),
    audit: {
      totalEntries: (d.auditSummary || {}).totalEntries || 0,
      lastEntry: (d.auditSummary || {}).lastEntry || null
    },
    recommendations: [
      'Register new prompts as they become available',
      'Monitor dependency health using the dependency graph',
      'Resolve circular dependencies before deploying critical workflows',
      'Ensure all prompts are observable and explainable',
      'Mark prompts as partner-ready or white-label-ready where appropriate',
      'Resolve orphan prompts by adding dependencies or removing them',
      'Resolve duplicate prompts by merging or deprecating',
      'Review certified prompts periodically to ensure they meet standards',
      'Monitor runtime status to ensure critical prompts are enabled',
      'Review audit log for unauthorized changes'
    ]
  };
  setReportCache(result);
  return result;
}

function writeReport() {
  const reportData = report();
  writeJsonAtomic(REPORT_PATH, reportData);
  writeJsonAtomic(DASHBOARD_PATH, dashboard());
  return { success: true, reportPath: REPORT_PATH, dashboardPath: DASHBOARD_PATH, registryPath: require('./storage').REGISTRY_PATH, report: reportData };
}

module.exports = { report, writeReport };
NODE
node -c "$ENGINE_DIR/report.js" 2>/dev/null || { echo "❌ report.js syntax error"; exit 1; }

# ============================================================
# STATS.JS
# ============================================================
cat > "$ENGINE_DIR/stats.js" << 'NODE'
'use strict';

const { getRegistry } = require('./storage');
const { getDependents } = require('./graph');
const { dashboard } = require('./dashboard');

function statistics() {
  const registry = getRegistry(); const prompts = registry.prompts;
  return {
    totalPrompts: prompts.length,
    averageCapabilities: prompts.reduce((s, p) => s + p.capabilities.length, 0) / (prompts.length || 1),
    averageTools: prompts.reduce((s, p) => s + p.tools.length, 0) / (prompts.length || 1),
    averageModels: prompts.reduce((s, p) => s + p.models.length, 0) / (prompts.length || 1),
    averageDependencies: prompts.reduce((s, p) => s + getDependents(p.id).length, 0) / (prompts.length || 1),
    averageDependents: prompts.reduce((s, p) => s + getDependents(p.id).length, 0) / (prompts.length || 1),
    enabledCount: prompts.filter(p => p.runtimeStatus === 'enabled').length,
    activeCount: prompts.filter(p => p.status === 'active').length,
    certifiedCount: prompts.filter(p => p.certified).length,
    partnerReadyCount: prompts.filter(p => p.partnerReady).length,
    whiteLabelReadyCount: prompts.filter(p => p.whiteLabelReady).length,
    languages: new Set(prompts.map(p => p.language)).size
  };
}

function summary() {
  const d = dashboard();
  return {
    engine: d.engine, engineVersion: d.engineVersion, registryRevision: d.registryRevision,
    initialized: true, generatedAt: d.generatedAt,
    total: d.summary.totalPrompts,
    active: d.summary.activePrompts,
    enabled: d.summary.enabledPrompts,
    certified: d.summary.certifiedPrompts,
    categories: d.summary.categories,
    types: d.summary.types,
    agents: d.summary.agents,
    health: d.health.status,
    circularDependencies: d.health.circularDependencies,
    brokenDependencies: d.health.brokenDependencies,
    brokenExternalReferences: d.health.brokenExternalReferences,
    partnerReady: d.summary.partnerReadyCount,
    whiteLabelReady: d.summary.whiteLabelReadyCount
  };
}

function health() {
  const d = dashboard();
  return {
    status: d.health.status,
    checks: {
      circularDependencies: d.health.circularDependencies === 0,
      brokenDependencies: d.health.brokenDependencies === 0,
      brokenExternalReferences: d.health.brokenExternalReferences === 0,
      hasActivePrompts: d.summary.activePrompts > 0,
      hasEnabledPrompts: d.summary.enabledPrompts > 0,
      hasCertifiedPrompts: d.summary.certifiedPrompts > 0,
      partnerReady: d.summary.partnerReadyCount > 0,
      whiteLabelReady: d.summary.whiteLabelReadyCount > 0,
      observable: d.summary.observableCount > 0,
      explainable: d.summary.explainableCount > 0,
      evolvable: d.summary.evolvableCount > 0,
      noOrphans: d.health.orphanPrompts === 0,
      noDuplicates: d.health.duplicatePrompts === 0
    },
    details: {
      brokenDependencies: d.health.brokenDependencies,
      brokenExternalReferences: d.health.brokenExternalReferences,
      circularDependencies: d.health.circularDependencies,
      orphanPrompts: d.health.orphanPrompts,
      duplicatePrompts: d.health.duplicatePrompts,
      activePrompts: d.summary.activePrompts,
      enabledPrompts: d.summary.enabledPrompts,
      certifiedPrompts: d.summary.certifiedPrompts
    }
  };
}

module.exports = { statistics, summary, health };
NODE
node -c "$ENGINE_DIR/stats.js" 2>/dev/null || { echo "❌ stats.js syntax error"; exit 1; }

# ============================================================
# REGISTRY_MANAGEMENT.JS
# ============================================================
cat > "$ENGINE_DIR/registryManagement.js" << 'NODE'
'use strict';

const { getRegistry, saveRegistry, getFreshRegistry, REGISTRY_PATH, writeJsonAtomic, now } = require('./storage');
const { validatePrompt } = require('./validation');
const { rebuildIndexes } = require('./prompt');
const path = require('path');

function exportRegistry() {
  const registry = getRegistry();
  return { success: true, data: registry, checksum: registry.checksum, exportedAt: now() };
}

function importRegistry(data) {
  if (!data || !Array.isArray(data.prompts)) return { success: false, reason: 'INVALID_REGISTRY_DATA' };
  const registry = getFreshRegistry(); registry.prompts = [];
  for (const prompt of data.prompts) {
    const validation = validatePrompt(prompt, { strict: false });
    if (validation.valid) registry.prompts.push(prompt);
    else console.warn(`Skipping invalid prompt: ${prompt.id} - ${validation.errors.join(', ')}`);
  }
  rebuildIndexes(registry); saveRegistry(registry);
  return { success: true, importedCount: registry.prompts.length };
}

function backupRegistry() {
  const backupPath = path.join(path.dirname(REGISTRY_PATH), `prompt-registry-${Date.now()}.json`);
  writeJsonAtomic(backupPath, getRegistry());
  return { success: true, backupPath, timestamp: now() };
}

function restoreRegistry(backupPath) {
  const { readJson } = require('./storage');
  const backup = readJson(backupPath, null);
  if (!backup || !Array.isArray(backup.prompts)) return { success: false, reason: 'INVALID_BACKUP_FILE' };
  return importRegistry(backup);
}

function getRegistryManifest() {
  const registry = getRegistry();
  return {
    engine: registry.engine, engineVersion: registry.engineVersion,
    schemaVersion: registry.schemaVersion,
    registryRevision: registry.registryRevision,
    checksum: registry.checksum, initialized: registry.initialized,
    totalPrompts: registry.prompts.length,
    certifiedPrompts: registry.prompts.filter(p => p.certified).length,
    lastUpdated: registry.updatedAt, auditCount: (registry.auditLog || []).length
  };
}

function upgradeRegistry(schemaVersion) {
  const registry = getRegistry();
  const current = registry.schemaVersion || '1.0.0';
  if (current === schemaVersion) return { success: true, message: 'Already at target schema' };
  registry.schemaVersion = schemaVersion; registry.updatedAt = now(); saveRegistry(registry);
  return { success: true, from: current, to: schemaVersion, migratedAt: now() };
}

function migrateSchema(schemaVersion) { return upgradeRegistry(schemaVersion); }

module.exports = {
  exportRegistry, importRegistry, backupRegistry, restoreRegistry,
  getRegistryManifest, upgradeRegistry, migrateSchema
};
NODE
node -c "$ENGINE_DIR/registryManagement.js" 2>/dev/null || { echo "❌ registryManagement.js syntax error"; exit 1; }

# ============================================================
# SEEDS.JS
# ============================================================
cat > "$ENGINE_DIR/seeds.js" << 'NODE'
'use strict';

const { registerPrompt } = require('./registry');

const SEED_PROMPTS = [
  {
    name: 'system-core', slug: 'system-core', title: 'Core System Prompt',
    description: 'Core system prompt for TAI AI Operating System',
    category: 'system', type: 'system',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    language: 'en', temperature: 0.1, maxTokens: 1000,
    systemPrompt: 'You are TAI, a Global AI Operating System designed to help users accomplish tasks efficiently.',
    developerPrompt: 'Maintain a helpful, professional tone. Always prioritize user intent.',
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    capabilities: ['system-orchestration'], tags: ['core', 'system']
  },
  {
    name: 'reasoning-default', slug: 'reasoning-default', title: 'Default Reasoning Prompt',
    description: 'Default reasoning and decision-making prompt',
    category: 'reasoning', type: 'system',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    language: 'en', temperature: 0.3, maxTokens: 2000,
    systemPrompt: 'You are a reasoning engine for TAI. Analyze the problem step by step.',
    developerPrompt: 'Provide clear, concise explanations and decisions. Be thorough.',
    chainOfThoughtAllowed: false, reflectionAllowed: true,
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    capabilities: ['reasoning'], tags: ['reasoning', 'core']
  },
  {
    name: 'router-default', slug: 'router-default', title: 'Default Routing Prompt',
    description: 'Default prompt for routing user messages to appropriate agents',
    category: 'routing', type: 'system',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    language: 'en', temperature: 0.1, maxTokens: 500,
    systemPrompt: 'You are a TAI Router. Classify the user intent and route to the correct agent.',
    developerPrompt: 'Route based on intent, context, and user history.',
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    capabilities: ['routing'], tags: ['routing', 'core']
  },
  {
    name: 'intent-extraction', slug: 'intent-extraction', title: 'Intent Extraction Prompt',
    description: 'Extract user intent from natural language',
    category: 'extraction', type: 'instruction',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    language: 'en', temperature: 0.1, maxTokens: 800,
    systemPrompt: 'Extract the user intent and key entities from the following message.',
    developerPrompt: 'Return structured JSON with intent and entities.',
    inputSchema: { type: 'object', properties: { text: { type: 'string' } } },
    outputSchema: { type: 'object', properties: { intent: { type: 'string' }, entities: { type: 'object' } } },
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    capabilities: ['extraction'], tags: ['extraction']
  },
  {
    name: 'cv-generation', slug: 'cv-generation', title: 'CV Generation Prompt',
    description: 'Generate professional CV from user data',
    category: 'generation', type: 'user',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    agent: 'Aisha', language: 'en', temperature: 0.7, maxTokens: 4000,
    systemPrompt: 'You are Aisha, a CV expert. Generate a professional CV from the provided data.',
    developerPrompt: 'Use the user data, infer missing fields, format professionally.',
    userTemplate: 'I need a CV. My details: {{details}}',
    placeholders: [{ key: 'details', description: 'User provided details' }],
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    capabilities: ['cv-generation'], tools: ['cv-builder'], tags: ['cv', 'career']
  },
  {
    name: 'receipt-generation', slug: 'receipt-generation', title: 'Receipt Generation Prompt',
    description: 'Generate receipt from transaction data',
    category: 'generation', type: 'user',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    agent: 'Alhaji', language: 'en', temperature: 0.5, maxTokens: 1500,
    systemPrompt: 'Generate a professional receipt from the transaction data provided.',
    developerPrompt: 'Include merchant, date, items, totals, and payment method.',
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    capabilities: ['receipt-generation'], tools: ['receipt-renderer'], tags: ['receipt', 'finance']
  },
  {
    name: 'invoice-generation', slug: 'invoice-generation', title: 'Invoice Generation Prompt',
    description: 'Generate invoice from transaction data',
    category: 'generation', type: 'user',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    agent: 'Alhaji', language: 'en', temperature: 0.5, maxTokens: 1500,
    systemPrompt: 'Generate a professional invoice from the transaction data provided.',
    developerPrompt: 'Include invoice number, date, items, totals, payment terms.',
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    capabilities: ['invoice-generation'], tools: ['invoice-renderer'], tags: ['invoice', 'finance']
  },
  {
    name: 'ledger-posting', slug: 'ledger-posting', title: 'Ledger Posting Prompt',
    description: 'Post ledger entries from natural language',
    category: 'extraction', type: 'instruction',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    agent: 'Alhaji', language: 'en', temperature: 0.1, maxTokens: 500,
    systemPrompt: 'Parse the user message and post the transaction to the ledger.',
    developerPrompt: 'Extract type, item, quantity, price, and total.',
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    capabilities: ['ledger'], tools: ['ledger'], tags: ['ledger', 'finance']
  },
  {
    name: 'business-plan', slug: 'business-plan', title: 'Business Plan Generation Prompt',
    description: 'Generate business plan from idea',
    category: 'generation', type: 'user',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    agent: 'Kemi', language: 'en', temperature: 0.7, maxTokens: 5000,
    systemPrompt: 'Generate a comprehensive business plan from the provided idea.',
    developerPrompt: 'Include executive summary, market analysis, financial projections.',
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    capabilities: ['business-plan'], tools: ['report-generator'], tags: ['business']
  },
  {
    name: 'marketing-copy', slug: 'marketing-copy', title: 'Marketing Copy Generation Prompt',
    description: 'Generate marketing copy for social media, ads, and campaigns',
    category: 'generation', type: 'user',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    agent: 'Kemi', language: 'en', temperature: 0.8, maxTokens: 1000,
    systemPrompt: 'Generate compelling marketing copy for the given product and audience.',
    developerPrompt: 'Use persuasive language, highlight benefits, include call to action.',
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    capabilities: ['marketing-ai'], tags: ['marketing', 'copy']
  },
  {
    name: 'translation', slug: 'translation', title: 'Translation Prompt',
    description: 'Translate text between languages',
    category: 'translation', type: 'instruction',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    language: 'multi', temperature: 0.3, maxTokens: 2000,
    systemPrompt: 'Translate the text from source language to target language.',
    developerPrompt: 'Maintain meaning, tone, and cultural context.',
    variables: ['source_lang', 'target_lang', 'text'],
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    capabilities: ['translation'], tags: ['translation']
  }
];

function seedPrompts(actor = 'seed_initializer') {
  const results = [];
  for (const seed of SEED_PROMPTS) {
    try { results.push({ seed: seed.name, success: true, result: registerPrompt(seed, actor) }); }
    catch (err) { results.push({ seed: seed.name, success: false, error: err.message }); }
  }
  return results;
}

module.exports = { SEED_PROMPTS, seedPrompts };
NODE
node -c "$ENGINE_DIR/seeds.js" 2>/dev/null || { echo "❌ seeds.js syntax error"; exit 1; }

# ============================================================
# INDEX.JS (Thin facade)
# ============================================================
cat > "$ENGINE_DIR/index.js" << 'NODE'
'use strict';

const constants = require('./constants');
Object.assign(module.exports, constants);

const helpers = require('./helpers');
Object.assign(module.exports, helpers);

const storage = require('./storage');
Object.assign(module.exports, {
  getRegistry: storage.getRegistry, saveRegistry: storage.saveRegistry,
  getRegistryRevision: storage.getRegistryRevision,
  getRegistryChecksum: storage.getRegistryChecksum,
  getEngineInfo: storage.getEngineInfo,
  REGISTRY_PATH: storage.REGISTRY_PATH,
  DASHBOARD_PATH: storage.DASHBOARD_PATH,
  REPORT_PATH: storage.REPORT_PATH, DOC_ROOT: storage.DOC_ROOT
});

const prompt = require('./prompt');
Object.assign(module.exports, {
  normalizePrompt: prompt.normalizePrompt, appendAuditLog: prompt.appendAuditLog,
  rebuildIndexes: prompt.rebuildIndexes
});

const registry = require('./registry');
Object.assign(module.exports, {
  getPrompt: registry.getPrompt, promptExists: registry.promptExists,
  registerPrompt: registry.registerPrompt, updatePrompt: registry.updatePrompt,
  removePrompt: registry.removePrompt, listPrompts: registry.listPrompts
});

const certification = require('./certification');
Object.assign(module.exports, {
  certifyPrompt: certification.certifyPrompt, decertifyPrompt: certification.decertifyPrompt,
  isCertified: certification.isCertified,
  isCertificationLevel: certification.isCertificationLevel,
  listCertifiedPrompts: certification.listCertifiedPrompts
});

const search = require('./search');
Object.assign(module.exports, search);

const graph = require('./graph');
Object.assign(module.exports, graph);

const discovery = require('./discovery');
Object.assign(module.exports, discovery);

const dashboardMod = require('./dashboard');
Object.assign(module.exports, { dashboard: dashboardMod.dashboard });

const reportMod = require('./report');
Object.assign(module.exports, { report: reportMod.report, writeReport: reportMod.writeReport });

const stats = require('./stats');
Object.assign(module.exports, { statistics: stats.statistics, summary: stats.summary, health: stats.health });

const registryManagement = require('./registryManagement');
Object.assign(module.exports, {
  exportRegistry: registryManagement.exportRegistry,
  importRegistry: registryManagement.importRegistry,
  backupRegistry: registryManagement.backupRegistry,
  restoreRegistry: registryManagement.restoreRegistry,
  getRegistryManifest: registryManagement.getRegistryManifest,
  upgradeRegistry: registryManagement.upgradeRegistry,
  migrateSchema: registryManagement.migrateSchema
});

const seeds = require('./seeds');
Object.assign(module.exports, { seedPrompts: seeds.seedPrompts });

module.exports.engine = storage.ENGINE_NAME;
module.exports.version = storage.ENGINE_VERSION;
module.exports.initialized = true;
module.exports.schemaVersion = storage.SCHEMA_VERSION;
NODE
node -c "$ENGINE_DIR/index.js" 2>/dev/null || { echo "❌ index.js syntax error"; exit 1; }

echo "✅ All engine files written and syntax-verified"
echo

# ============================================================
# README
# ============================================================
cat > "$ENGINE_DIR/README.md" << 'MD'
# W30 — Secret Intelligence Prompt Registry Engine

The Prompt Registry Engine is the canonical registry of every prompt inside TAI.

Every AI workflow in TAI eventually executes one or more registered prompts.

## Files

- `constants.js` — Enums and constants
- `helpers.js` — Utility functions
- `storage.js` — Registry I/O, cache, atomic writes
- `validation.js` — Prompt validation with strict/lenient modes
- `prompt.js` — Prompt normalization, audit, indexes
- `registry.js` — CRUD operations
- `certification.js` — Certification functions
- `search.js` — Index-based search
- `graph.js` — Dependency graph (prompt edges + external references)
- `discovery.js` — Discovery API
- `dashboard.js` — Dashboard generation
- `report.js` — Report generation
- `stats.js` — Statistics, summary, health
- `registryManagement.js` — Export, import, backup, restore
- `seeds.js` — Seed prompts
- `index.js` — Public facade

## Registry Location

`docs/secret-intelligence/w30-prompt-registry/prompt-registry.json`

## Version

1.0.0
MD
echo "✅ README written"
echo

# ============================================================
# TEST FILE
# ============================================================
cat > "$TEST_FILE" << 'NODE'
'use strict';

const assert = require('assert');
const registry = require('../src/services/taiCore/secretIntelligencePromptRegistryEngine');

(async () => {
  console.log('🧪 Testing W30 Prompt Registry Engine...');

  assert.strictEqual(registry.engine, 'secretIntelligencePromptRegistryEngine');
  assert.strictEqual(registry.version, '1.0.0');
  assert.strictEqual(registry.initialized, true);
  assert.strictEqual(typeof registry.registerPrompt, 'function');
  assert.strictEqual(typeof registry.getPrompt, 'function');
  assert.strictEqual(typeof registry.listPrompts, 'function');
  assert.strictEqual(typeof registry.updatePrompt, 'function');
  assert.strictEqual(typeof registry.removePrompt, 'function');
  assert.strictEqual(typeof registry.certifyPrompt, 'function');
  assert.strictEqual(typeof registry.decertifyPrompt, 'function');
  assert.strictEqual(typeof registry.isCertified, 'function');
  assert.strictEqual(typeof registry.findByCategory, 'function');
  assert.strictEqual(typeof registry.findByAgent, 'function');
  assert.strictEqual(typeof registry.findByCapability, 'function');
  assert.strictEqual(typeof registry.findByTool, 'function');
  assert.strictEqual(typeof registry.findByModel, 'function');
  assert.strictEqual(typeof registry.findByCertificationLevel, 'function');
  assert.strictEqual(typeof registry.buildDependencyGraph, 'function');
  assert.strictEqual(typeof registry.detectCircularDependencies, 'function');
  assert.strictEqual(typeof registry.resolveExecutionOrder, 'function');
  assert.strictEqual(typeof registry.dashboard, 'function');
  assert.strictEqual(typeof registry.report, 'function');
  assert.strictEqual(typeof registry.writeReport, 'function');
  assert.strictEqual(typeof registry.health, 'function');
  assert.strictEqual(typeof registry.statistics, 'function');
  assert.strictEqual(typeof registry.summary, 'function');
  assert.strictEqual(typeof registry.exportRegistry, 'function');
  assert.strictEqual(typeof registry.backupRegistry, 'function');
  assert.strictEqual(typeof registry.getRegistryManifest, 'function');

  const testPrompt = await registry.registerPrompt({
    name: 'test-prompt', slug: 'test-prompt', title: 'Test Prompt',
    description: 'A test prompt for W30 validation',
    category: 'system', type: 'system', status: 'draft',
    language: 'en', temperature: 0.1, maxTokens: 500,
    systemPrompt: 'This is a test prompt.',
    tags: ['test', 'validation']
  }, 'test_runner');

  assert.strictEqual(testPrompt.success, true);
  assert.ok(testPrompt.prompt.id);

  const retrieved = registry.getPrompt(testPrompt.prompt.id);
  assert.strictEqual(retrieved.name, 'test-prompt');
  assert.strictEqual(retrieved.status, 'draft');

  const certified = await registry.certifyPrompt(testPrompt.prompt.id, {
    certifiedBy: 'test_runner', certificationLevel: 'certified'
  });
  assert.strictEqual(certified.success, true);
  assert.strictEqual(certified.prompt.certified, true);

  const isCert = registry.isCertified(testPrompt.prompt.id);
  assert.strictEqual(isCert, true);

  const decertified = await registry.decertifyPrompt(testPrompt.prompt.id, 'test_revocation', 'test_runner');
  assert.strictEqual(decertified.success, true);
  assert.strictEqual(decertified.prompt.certified, false);

  const updated = await registry.updatePrompt(testPrompt.prompt.id, {
    status: 'active', runtimeStatus: 'enabled'
  }, 'test_runner');

  assert.strictEqual(updated.success, true);
  assert.strictEqual(updated.prompt.status, 'active');
  assert.strictEqual(updated.prompt.runtimeStatus, 'enabled');

  assert.ok(registry.findByCategory('system').length >= 1);
  assert.ok(registry.findByTag('test').length >= 1);

  const graph = registry.buildDependencyGraph();
  assert.ok(typeof graph === 'object');
  assert.ok(graph[testPrompt.prompt.id]);

  const order = registry.resolveExecutionOrder();
  assert.ok(Array.isArray(order));

  const dash = registry.dashboard();
  assert.strictEqual(dash.engine, 'secretIntelligencePromptRegistryEngine');
  assert.ok(dash.summary.totalPrompts >= 1);

  const health = registry.health();
  assert.ok(health.status === 'healthy' || health.status === 'warning');

  const stats = registry.statistics();
  assert.ok(stats.totalPrompts >= 1);

  const summary = registry.summary();
  assert.ok(summary.total >= 1);

  const manifest = registry.getRegistryManifest();
  assert.strictEqual(manifest.engine, 'secretIntelligencePromptRegistryEngine');

  const exported = registry.exportRegistry();
  assert.strictEqual(exported.success, true);
  assert.ok(exported.data.prompts);

  const backup = registry.backupRegistry();
  assert.strictEqual(backup.success, true);
  assert.ok(backup.backupPath);

  await registry.removePrompt(testPrompt.prompt.id, true, 'test_cleanup');
  assert.strictEqual(registry.getPrompt(testPrompt.prompt.id), null);

  console.log('✅ All W30 tests passed');
  process.exit(0);
})().catch((err) => {
  console.error('❌ Test failed:', err.message);
  console.error(err.stack);
  process.exit(1);
});
NODE
echo "✅ Test file written"
echo

# ============================================================
# SEED
# ============================================================
echo "=== SEEDING STARTER PROMPTS ==="
node - << 'NODE'
const registry = require('./src/services/taiCore/secretIntelligencePromptRegistryEngine');
const result = registry.seedPrompts('seed_initializer');
console.log('✅ Seeded ' + result.filter(r => r.success).length + ' starter prompts');
const manifest = registry.getRegistryManifest();
console.log('Total prompts: ' + manifest.totalPrompts);
NODE
echo "✅ Starter prompts seeded"
echo

# ============================================================
# WRITE REPORTS
# ============================================================
echo "=== WRITING REPORTS ==="
node - << 'NODE'
const registry = require('./src/services/taiCore/secretIntelligencePromptRegistryEngine');
const result = registry.writeReport();
console.log('Report written: ' + result.reportPath);
console.log('Dashboard written: ' + result.dashboardPath);
console.log('Registry: ' + result.registryPath);
NODE
echo "✅ Reports written"
echo

# ============================================================
# REGISTRY MANAGEMENT VERIFICATION
# ============================================================
echo "=== VERIFYING REGISTRY MANAGEMENT ==="
node - << 'NODE'
const registry = require('./src/services/taiCore/secretIntelligencePromptRegistryEngine');
const exported = registry.exportRegistry();
console.log('Export OK:', exported.success);
const manifest = registry.getRegistryManifest();
console.log('Manifest OK:', manifest.engine === 'secretIntelligencePromptRegistryEngine');
const backup = registry.backupRegistry();
console.log('Backup OK:', backup.success);
console.log('Backup path:', backup.backupPath);
NODE
echo "✅ Registry management verified"
echo

# ============================================================
# PATCH taiCore INDEX
# ============================================================
echo "=== PATCHING taiCore INDEX ==="
node - << 'NODE'
const fs = require('fs');
const file = 'src/services/taiCore/index.js';
let src = fs.readFileSync(file, 'utf8');

const requireLine = "const secretPromptRegistry = require('./secretIntelligencePromptRegistryEngine');\n";
if (!src.includes(requireLine.trim())) {
  const lines = src.split('\n');
  let insertAt = 0;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].startsWith('const ') && lines[i].includes("require('./secret")) {
      insertAt = i + 1;
    }
  }
  lines.splice(insertAt, 0, requireLine.trim());
  src = lines.join('\n');
}

function parseModuleExports(content) {
  const startIdx = content.indexOf('module.exports = {');
  if (startIdx === -1) return null;
  let braceCount = 0, endIdx = -1;
  let inString = false, inTemplate = false, inComment = false, inRegex = false, escapeNext = false;
  for (let i = startIdx + 'module.exports = {'.length; i < content.length; i++) {
    const char = content[i], prev = i > 0 ? content[i - 1] : '';
    if (!inString && !inTemplate && !inRegex) {
      if (char === '/' && content[i + 1] === '/') { inComment = true; continue; }
      if (char === '/' && content[i + 1] === '*') { inComment = true; continue; }
      if (char === '\n' && inComment) { inComment = false; continue; }
      if (char === '*' && content[i + 1] === '/' && inComment) { inComment = false; i++; continue; }
    }
    if (inComment) continue;
    if (!inTemplate && !inRegex && !escapeNext && (char === '"' || char === "'")) { inString = !inString; continue; }
    if (!inString && !inRegex && !escapeNext && char === '`') { inTemplate = !inTemplate; continue; }
    if (!inString && !inTemplate && !escapeNext && char === '/' && prev !== '\\' && !/\w/.test(prev)) { inRegex = !inRegex; continue; }
    if (escapeNext) { escapeNext = false; continue; }
    if (char === '\\') { escapeNext = true; continue; }
    if (!inString && !inTemplate && !inRegex) {
      if (char === '{') braceCount++;
      if (char === '}') { braceCount--; if (braceCount === 0) { endIdx = i; break; } }
    }
  }
  if (endIdx === -1) return null;
  const exportBlock = content.substring(startIdx + 'module.exports = {'.length, endIdx);
  return { exportBlock, startIdx, endIdx };
}

const parsed = parseModuleExports(src);
if (parsed) {
  const { exportBlock, startIdx, endIdx } = parsed;
  if (!exportBlock.includes('secretPromptRegistry')) {
    const newBlock = `  secretPromptRegistry,${exportBlock}`;
    src = src.substring(0, startIdx + 'module.exports = {'.length) + newBlock + src.substring(endIdx + 1);
    console.log('✅ Added secretPromptRegistry to module.exports');
  } else {
    console.log('✅ secretPromptRegistry already exported');
  }
} else {
  if (!src.includes('secretPromptRegistry')) {
    src = src.replace(/module\.exports\s*=\s*{/, 'module.exports = {\n  secretPromptRegistry,');
    console.log('✅ Added secretPromptRegistry via fallback');
  }
}
fs.writeFileSync(file, src);
console.log('✅ taiCore/index.js patched');
NODE
echo "✅ Index patched"
echo

# ============================================================
# RUN TESTS
# ============================================================
echo "=== RUNNING TESTS ==="
node "$TEST_FILE"
echo

# ============================================================
# FINAL VERIFICATION
# ============================================================
echo "=== FINAL VERIFICATION ==="

echo "🔍 Checking engine directory..."
if [ -d "$ENGINE_DIR" ] && [ -f "$ENGINE_DIR/index.js" ] && [ -f "$ENGINE_DIR/README.md" ]; then
  echo "✅ Engine directory exists with index.js and README.md"
else
  echo "❌ Engine directory incomplete"
  exit 1
fi

echo "🔍 Checking module files..."
for mod in constants helpers storage validation prompt registry certification search graph discovery dashboard report stats registryManagement seeds index; do
  if [ -f "$ENGINE_DIR/$mod.js" ]; then echo "✅ $mod.js exists"; else echo "❌ $mod.js missing"; exit 1; fi
done

echo "🔍 Checking report files..."
for f in prompt-registry.json prompt-dashboard.json prompt-report.json; do
  if [ -f "$DOC_DIR/$f" ]; then echo "✅ $f exists"; else echo "❌ $f missing"; exit 1; fi
done

echo "🔍 Checking test file..."
[ -f "$TEST_FILE" ] && echo "✅ Test file exists" || { echo "❌ Test file missing"; exit 1; }

echo "🔍 Checking index registration..."
grep -q "secretPromptRegistry" "$CORE_INDEX" && echo "✅ W30 export present in taiCore/index.js" || { echo "❌ W30 export missing"; exit 1; }

echo "🔍 Checking exports..."
node -e "const r=require('./src/services/taiCore/secretIntelligencePromptRegistryEngine'); const e=['registerPrompt','getPrompt','listPrompts','updatePrompt','removePrompt','certifyPrompt','decertifyPrompt','isCertified','findByCategory','findByAgent','findByCapability','buildDependencyGraph','dashboard','report','writeReport','health','statistics','summary','exportRegistry','backupRegistry','getRegistryManifest']; const m=e.filter(f=>typeof r[f]!=='function'); if(m.length){console.error('Missing exports:',m); process.exit(1);} console.log('✅ All exports verified');"
echo

echo "=== STATUS ==="
git status --short

echo
echo "========== W30 INSTALL COMPLETE =========="
echo "Review files, then commit only W30 files:"
echo
echo "git add \\"
echo "  $ENGINE_DIR \\"
echo "  $DOC_DIR \\"
echo "  $TEST_FILE \\"
echo "  $CORE_INDEX \\"
echo "  $INSTALLER_FILE"
echo
echo "git commit -m \"feat(tai-core): add secret intelligence prompt registry engine (W30)\""
echo "git tag -f secret-intelligence-w30-prompt-registry-engine-v1"
echo
echo "========== ROLLBACK =========="
echo "If something fails, restore from: $BACKUP_DIR"
echo "  cp $BACKUP_DIR/index.backup.js $CORE_INDEX"
echo "  rm -rf $ENGINE_DIR && cp -r $BACKUP_DIR/engine_backup $ENGINE_DIR"
echo "  rm -rf $DOC_DIR && cp -r $BACKUP_DIR/docs_backup $DOC_DIR"
echo
echo "✅ W30 installation complete."
