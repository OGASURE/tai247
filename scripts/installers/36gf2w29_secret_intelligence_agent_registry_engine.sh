#!/usr/bin/env bash
set -euo pipefail

cd ~/tai247

echo "========== W29 REVISION 3 — SECRET INTELLIGENCE AGENT REGISTRY ENGINE =========="
echo

BACKUP_DIR="backups/w29-$(date +%Y%m%d_%H%M%S)"
mkdir -p "$BACKUP_DIR"

ENGINE_DIR="src/services/taiCore/secretIntelligenceAgentRegistryEngine"
DOC_DIR="docs/secret-intelligence/w29-agent-registry"
TEST_FILE="tests/secret-intelligence-agent-registry-engine.test.js"
INSTALLER_FILE="scripts/installers/36gf2w29_secret_intelligence_agent_registry_engine.sh"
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
function generateId() { return `agent_${randomUUID().replace(/-/g, '').slice(0, 16)}`; }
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

const DOC_ROOT = path.resolve(process.cwd(), 'docs/secret-intelligence/w29-agent-registry');
const REGISTRY_PATH = path.join(DOC_ROOT, 'agent-registry.json');
const DASHBOARD_PATH = path.join(DOC_ROOT, 'agent-dashboard.json');
const REPORT_PATH = path.join(DOC_ROOT, 'agent-report.json');

const ENGINE_NAME = 'secretIntelligenceAgentRegistryEngine';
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
    registryRevision: 0, checksum: null, initialized: true, agents: [], auditLog: [], indexes: {},
    createdAt: now(), updatedAt: now() };
}
function loadRegistry() {
  if (registryCache && !dirty) return registryCache;
  const raw = readJson(REGISTRY_PATH, null);
  if (raw && Array.isArray(raw.agents)) {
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
  AGENT_STATUSES, RUNTIME_STATUSES, CERTIFICATION_LEVELS,
  AGENT_CATEGORIES, AUTONOMY_LEVELS, RISK_LEVELS, AGENT_ROLES
} = require('./constants');

function validateAgent(agent, options = {}) {
  const { strict = true, status = agent.status } = options;
  const errors = [];
  const isActiveOrCertified = status === 'active' || status === 'certified';

  if (!agent.id) errors.push('Missing id');
  if (!agent.name) errors.push('Missing name');
  if (!agent.category) errors.push('Missing category');
  if (!agent.role) errors.push('Missing role');

  if (agent.category && !AGENT_CATEGORIES.includes(agent.category)) errors.push(`Invalid category: ${agent.category}`);
  if (agent.role && !AGENT_ROLES.includes(agent.role)) errors.push(`Invalid role: ${agent.role}`);
  if (agent.status && !AGENT_STATUSES.includes(agent.status)) errors.push(`Invalid status: ${agent.status}`);
  if (agent.runtimeStatus && !RUNTIME_STATUSES.includes(agent.runtimeStatus)) errors.push(`Invalid runtime status: ${agent.runtimeStatus}`);
  if (agent.certificationLevel && !CERTIFICATION_LEVELS.includes(agent.certificationLevel)) errors.push(`Invalid certification level: ${agent.certificationLevel}`);
  if (agent.autonomyLevel && !AUTONOMY_LEVELS.includes(agent.autonomyLevel)) errors.push(`Invalid autonomy level: ${agent.autonomyLevel}`);
  if (agent.riskLevel && !RISK_LEVELS.includes(agent.riskLevel)) errors.push(`Invalid risk level: ${agent.riskLevel}`);

  if (isActiveOrCertified || strict) {
    if (!agent.providerNeutral) errors.push('Must be provider neutral');
    if (!agent.identityFirst) errors.push('Must be identity first');
    if (!agent.eventDriven) errors.push('Must be event driven');
    if (!agent.channelAgnostic) errors.push('Must be channel agnostic');
    if (!agent.partnerReady) errors.push('Must be partner ready');
    if (!agent.whiteLabelReady) errors.push('Must be white label ready');
    if (!agent.observable) errors.push('Must be observable');
    if (!agent.explainable) errors.push('Must be explainable');
    if (!agent.evolvable) errors.push('Must be evolvable');
  }

  if (agent.riskLevel === 'high' || agent.riskLevel === 'critical') {
    if (!agent.supervisionRequired && agent.autonomyLevel !== 'manual') {
      errors.push('High-risk agents must require supervision or be manual');
    }
  }

  return { valid: errors.length === 0, errors };
}

module.exports = { validateAgent };
NODE
node -c "$ENGINE_DIR/validation.js" 2>/dev/null || { echo "❌ validation.js syntax error"; exit 1; }

# ============================================================
# AGENT.JS
# ============================================================
cat > "$ENGINE_DIR/agent.js" << 'NODE'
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
NODE
node -c "$ENGINE_DIR/agent.js" 2>/dev/null || { echo "❌ agent.js syntax error"; exit 1; }

# ============================================================
# REGISTRY.JS
# ============================================================
cat > "$ENGINE_DIR/registry.js" << 'NODE'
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
NODE
node -c "$ENGINE_DIR/registry.js" 2>/dev/null || { echo "❌ registry.js syntax error"; exit 1; }

# ============================================================
# CERTIFICATION.JS
# ============================================================
cat > "$ENGINE_DIR/certification.js" << 'NODE'
'use strict';

const { getAgent, updateAgent, listAgents } = require('./registry');
const { CERTIFICATION_LEVELS } = require('./constants');
const { now } = require('./helpers');

function certifyAgent(id, certificateData = {}, actor = 'system') {
  const existing = getAgent(id);
  if (!existing) return { success: false, reason: 'AGENT_NOT_FOUND', id };
  const updates = {
    certified: true,
    certifiedAt: certificateData.certifiedAt || now(),
    certifiedBy: certificateData.certifiedBy || actor,
    certificateId: certificateData.certificateId || `cert_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    certificateVersion: certificateData.certificateVersion || '1.0.0',
    certificateHash: certificateData.certificateHash || null,
    certificateIssuedAt: certificateData.certificateIssuedAt || now(),
    certificateExpiresAt: certificateData.certificateExpiresAt || null,
    certificationLevel: certificateData.certificationLevel || 'certified'
  };
  if (!CERTIFICATION_LEVELS.includes(updates.certificationLevel)) return { success: false, reason: 'INVALID_CERTIFICATION_LEVEL', level: updates.certificationLevel };
  return updateAgent(id, updates, actor);
}

function decertifyAgent(id, reason = 'revoked', actor = 'system') {
  const existing = getAgent(id);
  if (!existing) return { success: false, reason: 'AGENT_NOT_FOUND', id };
  if (!existing.certified) return { success: false, reason: 'AGENT_NOT_CERTIFIED', id };
  const updates = {
    certified: false, certifiedAt: null, certifiedBy: null,
    certificateId: null, certificateVersion: null, certificateHash: null,
    certificateIssuedAt: null, certificateExpiresAt: null,
    certificationLevel: 'internal',
    metadata: { ...existing.metadata, decertifiedAt: now(), decertifiedBy: actor, decertificationReason: reason }
  };
  return updateAgent(id, updates, actor);
}

function isCertified(id) { const a = getAgent(id); return a ? a.certified === true : false; }
function isCertificationLevel(id, level) { const a = getAgent(id); return a ? a.certificationLevel === level : false; }
function listCertifiedAgents(filter = {}) { return listAgents({ ...filter, status: 'certified', certified: true }); }

module.exports = { certifyAgent, decertifyAgent, isCertified, isCertificationLevel, listCertifiedAgents };
NODE
node -c "$ENGINE_DIR/certification.js" 2>/dev/null || { echo "❌ certification.js syntax error"; exit 1; }

# ============================================================
# SEARCH.JS
# ============================================================
cat > "$ENGINE_DIR/search.js" << 'NODE'
'use strict';

const { getAgent, listAgents } = require('./registry');
const { getRegistry } = require('./storage');
const { safeSlug } = require('./helpers');

function makeFinder(field) {
  return function(value) {
    const registry = getRegistry();
    const ids = registry.indexes?.[field]?.[safeSlug(value)] || [];
    return ids.map(id => getAgent(id)).filter(Boolean);
  };
}

function findByCategory(c) { return makeFinder('byCategory')(c); }
function findByRole(r) { return makeFinder('byRole')(r); }
function findByIndustry(i) { return makeFinder('byIndustry')(i); }
function findByCapability(c) { return makeFinder('byCapability')(c); }
function findByTool(t) { return makeFinder('byTool')(t); }
function findByPrompt(p) { return makeFinder('byPrompt')(p); }
function findByModel(m) { return makeFinder('byModel')(m); }
function findByPackage(p) { return makeFinder('byPackage')(p); }
function findByStatus(s) { return makeFinder('byStatus')(s); }
function findByRuntimeStatus(r) { return makeFinder('byRuntimeStatus')(r); }
function findByCertificationLevel(c) { return makeFinder('byCertificationLevel')(c); }
function findByCountry(c) { return makeFinder('byCountry')(c); }
function findByChannel(c) { return makeFinder('byChannel')(c); }
function findByProvider(p) { return makeFinder('byProvider')(p); }
function findByCompliance(c) { return makeFinder('byCompliance')(c); }
function findByTag(t) { return makeFinder('byTag')(t); }
function findByPermission(p) { return makeFinder('byPermission')(p); }
function findBySupervisor(s) { return makeFinder('bySupervisor')(s); }
function findByTeam(t) { return makeFinder('byTeam')(t); }
function findByTenant(t) { return makeFinder('byTenant')(t); }

module.exports = {
  findByCategory, findByRole, findByIndustry, findByCapability, findByTool,
  findByPrompt, findByModel, findByPackage, findByStatus, findByRuntimeStatus,
  findByCertificationLevel, findByCountry, findByChannel, findByProvider,
  findByCompliance, findByTag, findByPermission, findBySupervisor, findByTeam, findByTenant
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

  // Build nodes
  for (const agent of registry.agents) {
    graph[agent.id] = {
      id: agent.id, name: agent.name, category: agent.category, role: agent.role,
      status: agent.status, runtimeStatus: agent.runtimeStatus,
      certificationLevel: agent.certificationLevel,
      autonomyLevel: agent.autonomyLevel, riskLevel: agent.riskLevel,
      supervisor: agent.supervisor,
      supervisedAgents: agent.supervisedAgents.slice(),
      dependencies: agent.dependencies || [],
      requiredAgents: agent.requiredAgents || [],
      requiredCapabilities: agent.requiredCapabilities || [],
      requiredTools: agent.requiredTools || [],
      requiredPrompts: agent.requiredPrompts || [],
      requiredModels: agent.requiredModels || [],
      agentEdges: [],
      externalReferences: [],
      depth: 0,
      certified: agent.certified,
      requiresApproval: agent.requiresApproval,
      requiresHumanReview: agent.requiresHumanReview,
      supervisionRequired: agent.supervisionRequired,
      dependents: []
    };
  }

  // Agent-to-agent edges: supervisor + requiredAgents + dependencies
  for (const agent of registry.agents) {
    const targets = [
      agent.supervisor,
      ...(agent.requiredAgents || []),
      ...(agent.dependencies || [])
    ].filter(Boolean);
    for (const target of targets) {
      if (graph[target]) {
        if (!graph[agent.id].agentEdges.includes(target)) {
          graph[agent.id].agentEdges.push(target);
        }
        if (!graph[target].dependents.includes(agent.id)) {
          graph[target].dependents.push(agent.id);
        }
      }
    }
    // Supervision relationship
    if (agent.supervisor && graph[agent.supervisor]) {
      if (!graph[agent.supervisor].supervisedAgents.includes(agent.id)) {
        graph[agent.supervisor].supervisedAgents.push(agent.id);
      }
    }
  }

  // External references: capabilities, tools, prompts, models
  for (const agent of registry.agents) {
    const refs = [
      ...(agent.requiredCapabilities || []),
      ...(agent.requiredTools || []),
      ...(agent.requiredPrompts || []),
      ...(agent.requiredModels || [])
    ];
    for (const ref of refs) {
      if (!graph[agent.id].externalReferences.includes(ref)) {
        graph[agent.id].externalReferences.push(ref);
      }
    }
  }

  // Topological sort
  const inDegree = {};
  const sorted = [];
  const queue = [];

  for (const id in graph) {
    inDegree[id] = graph[id].agentEdges.length;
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
  for (const depId of node.agentEdges) {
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
    visited.add(nodeId);
    recursionStack.add(nodeId);
    path.push(nodeId);
    const node = graph[nodeId];
    if (node) {
      for (const dep of node.agentEdges) {
        if (graph[dep]) dfs(dep);
      }
    }
    path.pop();
    recursionStack.delete(nodeId);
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

function resolveActivationOrder() {
  const graph = buildDependencyGraph();
  const inDegree = {};
  const queue = [];
  const result = [];
  for (const id in graph) {
    const node = graph[id];
    inDegree[id] = node.agentEdges.length;
    if (inDegree[id] === 0 && node.runtimeStatus === 'running') queue.push(id);
  }
  while (queue.length > 0) {
    queue.sort((a, b) => graph[a].depth - graph[b].depth);
    const node = queue.shift();
    result.push(node);
    for (const dependent of graph[node].dependents) {
      inDegree[dependent]--;
      if (inDegree[dependent] === 0 && graph[dependent].runtimeStatus === 'running') queue.push(dependent);
    }
  }
  return result;
}

function findBrokenDependencies() {
  const registry = getRegistry();
  const allAgentIds = new Set(registry.agents.map(a => a.id));
  const broken = [];
  for (const agent of registry.agents) {
    const targets = [agent.supervisor, ...(agent.requiredAgents || []), ...(agent.dependencies || [])].filter(Boolean);
    for (const target of targets) {
      if (!allAgentIds.has(target)) {
        broken.push({ agent: agent.id, missingAgent: target });
      }
    }
  }
  return broken;
}

function findBrokenExternalReferences() {
  const registry = getRegistry();
  const allCaps = new Set(), allTools = new Set(), allPrompts = new Set(), allModels = new Set();
  for (const agent of registry.agents) {
    for (const c of agent.capabilities) allCaps.add(c);
    for (const t of agent.tools) allTools.add(t);
    for (const p of agent.prompts) allPrompts.add(p);
    for (const m of agent.models) allModels.add(m);
  }
  const broken = [];
  for (const agent of registry.agents) {
    for (const cap of agent.requiredCapabilities || []) {
      if (!allCaps.has(cap)) broken.push({ agent: agent.id, missingCapability: cap });
    }
    for (const tool of agent.requiredTools || []) {
      if (!allTools.has(tool)) broken.push({ agent: agent.id, missingTool: tool });
    }
    for (const prompt of agent.requiredPrompts || []) {
      if (!allPrompts.has(prompt)) broken.push({ agent: agent.id, missingPrompt: prompt });
    }
    for (const model of agent.requiredModels || []) {
      if (!allModels.has(model)) broken.push({ agent: agent.id, missingModel: model });
    }
  }
  return broken;
}

function findOrphanAgents() {
  const graph = buildDependencyGraph();
  const orphans = [];
  for (const id in graph) {
    const node = graph[id];
    if (node.agentEdges.length === 0 && node.dependents.length === 0 && !node.supervisor) {
      orphans.push(id);
    }
  }
  return orphans;
}

function findDuplicateAgents() {
  const registry = getRegistry();
  const nameMap = {};
  const duplicates = [];
  for (const agent of registry.agents) {
    const key = safeSlug(agent.name);
    if (!nameMap[key]) nameMap[key] = [];
    nameMap[key].push(agent.id);
  }
  for (const [key, ids] of Object.entries(nameMap)) {
    if (ids.length > 1) duplicates.push({ name: key, ids });
  }
  return duplicates;
}

module.exports = {
  buildDependencyGraph, getDependencies, getDependents,
  detectCircularDependencies, resolveActivationOrder,
  findBrokenDependencies, findBrokenExternalReferences,
  findOrphanAgents, findDuplicateAgents
};
NODE
node -c "$ENGINE_DIR/graph.js" 2>/dev/null || { echo "❌ graph.js syntax error"; exit 1; }

# ============================================================
# DISCOVERY.JS
# ============================================================
cat > "$ENGINE_DIR/discovery.js" << 'NODE'
'use strict';

const { listAgents } = require('./registry');
const { safeSlug } = require('./helpers');

function discoverAgents(filter = {}) { return listAgents(filter); }
function discoverByAgent(n) { return listAgents({ tag: safeSlug(n), status: 'active', runtimeStatus: 'running' }); }
function discoverByRole(r) { return listAgents({ role: safeSlug(r) }); }
function discoverByIndustry(i) { return listAgents({ industry: safeSlug(i) }); }
function discoverByCapability(c) { return listAgents({ capability: safeSlug(c) }); }
function discoverByTool(t) { return listAgents({ tool: safeSlug(t) }); }
function discoverByChannel(c) { return listAgents({ channel: safeSlug(c) }); }
function discoverByCountry(c) { return listAgents({ country: safeSlug(c) }); }
function discoverByCompliance(c) { return listAgents({ compliance: safeSlug(c) }); }

module.exports = {
  discoverAgents, discoverByAgent, discoverByRole, discoverByIndustry,
  discoverByCapability, discoverByTool, discoverByChannel,
  discoverByCountry, discoverByCompliance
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
  findOrphanAgents, findDuplicateAgents
} = require('./graph');

function dashboard() {
  const cache = getDashboardCache();
  const currentRevision = getRegistryRevision();
  if (cache && cache._revision === currentRevision) return cache;

  const registry = getRegistry(); const agents = registry.agents;
  const graph = buildDependencyGraph();
  const cycles = detectCircularDependencies();
  const broken = findBrokenDependencies();
  const brokenExt = findBrokenExternalReferences();
  const orphans = findOrphanAgents();
  const duplicates = findDuplicateAgents();

  const byCategory = {}, byRole = {}, byIndustry = {}, byStatus = {}, byRuntimeStatus = {};
  const byCertificationLevel = {}, byChannel = {}, byCountry = {}, byProvider = {};
  const byCompliance = {}, byPackage = {}, byAutonomyLevel = {}, byRiskLevel = {};

  let highRiskCount = 0, approvalRequiredCount = 0, humanReviewCount = 0;
  let humanHandoffCount = 0, supervisionRequiredCount = 0, autonomousCount = 0;
  const capabilities = new Set(), tools = new Set(), prompts = new Set(), models = new Set();

  for (const agent of agents) {
    byCategory[agent.category] = (byCategory[agent.category] || 0) + 1;
    byRole[agent.role] = (byRole[agent.role] || 0) + 1;
    if (agent.industry) byIndustry[agent.industry] = (byIndustry[agent.industry] || 0) + 1;
    byStatus[agent.status] = (byStatus[agent.status] || 0) + 1;
    byRuntimeStatus[agent.runtimeStatus] = (byRuntimeStatus[agent.runtimeStatus] || 0) + 1;
    byCertificationLevel[agent.certificationLevel] = (byCertificationLevel[agent.certificationLevel] || 0) + 1;
    for (const ch of agent.channels) byChannel[ch] = (byChannel[ch] || 0) + 1;
    for (const c of agent.countries) byCountry[c] = (byCountry[c] || 0) + 1;
    for (const p of agent.providers) byProvider[p] = (byProvider[p] || 0) + 1;
    for (const c of agent.compliance) byCompliance[c] = (byCompliance[c] || 0) + 1;
    if (agent.package) byPackage[agent.package] = (byPackage[agent.package] || 0) + 1;
    byAutonomyLevel[agent.autonomyLevel] = (byAutonomyLevel[agent.autonomyLevel] || 0) + 1;
    byRiskLevel[agent.riskLevel] = (byRiskLevel[agent.riskLevel] || 0) + 1;

    for (const cap of agent.capabilities) capabilities.add(cap);
    for (const t of agent.tools) tools.add(t);
    for (const p of agent.prompts) prompts.add(p);
    for (const m of agent.models) models.add(m);

    if (agent.riskLevel === 'high' || agent.riskLevel === 'critical') highRiskCount++;
    if (agent.requiresApproval) approvalRequiredCount++;
    if (agent.requiresHumanReview) humanReviewCount++;
    if (agent.humanHandoffRequired) humanHandoffCount++;
    if (agent.supervisionRequired) supervisionRequiredCount++;
    if (agent.autonomyLevel === 'autonomous') autonomousCount++;
  }

  const graphNodes = Object.values(graph);
  const running = graphNodes.filter(n => n.status === 'active' && n.runtimeStatus === 'running');

  const result = {
    engine: registry.engine, engineVersion: registry.engineVersion,
    schemaVersion: registry.schemaVersion,
    registryRevision: registry.registryRevision,
    checksum: registry.checksum, initialized: true,
    generatedAt: now(), _revision: getRegistryRevision(),
    summary: {
      totalAgents: agents.length,
      activeAgents: agents.filter(a => a.status === 'active').length,
      runningAgents: agents.filter(a => a.runtimeStatus === 'running').length,
      certifiedAgents: agents.filter(a => a.certified).length,
      internalAgents: agents.filter(a => a.certificationLevel === 'internal').length,
      experimentalAgents: agents.filter(a => a.certificationLevel === 'experimental').length,
      communityAgents: agents.filter(a => a.certificationLevel === 'community').length,
      archivedAgents: agents.filter(a => a.status === 'archived').length,
      blockedAgents: agents.filter(a => a.status === 'blocked').length,
      categories: Object.keys(byCategory).length,
      roles: Object.keys(byRole).length,
      industries: Object.keys(byIndustry).length,
      capabilities: capabilities.size, tools: tools.size,
      prompts: prompts.size, models: models.size,
      channels: Object.keys(byChannel).length,
      countries: Object.keys(byCountry).length,
      providers: Object.keys(byProvider).length,
      packages: Object.keys(byPackage).length,
      partnerReadyCount: agents.filter(a => a.partnerReady).length,
      whiteLabelReadyCount: agents.filter(a => a.whiteLabelReady).length,
      observableCount: agents.filter(a => a.observable).length,
      explainableCount: agents.filter(a => a.explainable).length,
      evolvableCount: agents.filter(a => a.evolvable).length,
      highRiskAgents: highRiskCount,
      approvalRequiredAgents: approvalRequiredCount,
      humanReviewAgents: humanReviewCount,
      humanHandoffAgents: humanHandoffCount,
      supervisionRequiredAgents: supervisionRequiredCount,
      autonomousAgents: autonomousCount,
      brokenDependencies: broken.length,
      brokenExternalReferences: brokenExt.length,
      circularDependencies: cycles.length,
      orphanAgents: orphans.length,
      duplicateAgents: duplicates.length
    },
    breakdown: {
      byCategory, byRole, byIndustry, byStatus, byRuntimeStatus,
      byCertificationLevel, byChannel, byCountry, byProvider,
      byCompliance, byPackage, byAutonomyLevel, byRiskLevel
    },
    health: {
      status: cycles.length > 0 || broken.length > 0 || brokenExt.length > 0 ? 'warning' : 'healthy',
      brokenDependencies: broken.length, brokenExternalReferences: brokenExt.length,
      circularDependencies: cycles.length, orphanAgents: orphans.length,
      duplicateAgents: duplicates.length, runningActivationOrder: running.map(n => n.id)
    },
    topCategories: Object.entries(byCategory).sort((a, b) => b[1] - a[1]).slice(0, 10),
    dependencies: { graph, circular: cycles },
    issues: { brokenDependencies: broken, brokenExternalReferences: brokenExt, orphanAgents: orphans, duplicateAgents: duplicates },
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
    title: 'Secret Intelligence Agent Registry Report',
    generatedAt: now(), _revision: getRegistryRevision(),
    purpose: 'Canonical registry of AI employees/agents available inside TAI.',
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
    orphanAgents: d.issues.orphanAgents,
    duplicateAgents: d.issues.duplicateAgents,
    certification: {
      certified: d.summary.certifiedAgents,
      internal: d.summary.internalAgents,
      experimental: d.summary.experimentalAgents,
      community: d.summary.communityAgents
    },
    supervision: {
      supervisionRequired: d.summary.supervisionRequiredAgents,
      autonomous: d.summary.autonomousAgents,
      humanHandoff: d.summary.humanHandoffAgents,
      humanReview: d.summary.humanReviewAgents
    },
    securityCompliance: {
      highRisk: d.summary.highRiskAgents,
      approvalRequired: d.summary.approvalRequiredAgents,
      riskLevels: d.breakdown.byRiskLevel || {}
    },
    statistics: require('./stats').statistics(),
    summary: require('./stats').summary(),
    health: require('./stats').health(),
    audit: {
      totalEntries: (d.auditSummary || {}).totalEntries || 0,
      lastEntry: (d.auditSummary || {}).lastEntry || null
    },
    recommendations: [
      'Register new agents as they become available',
      'Monitor dependency health using the dependency graph',
      'Resolve circular dependencies before deploying critical workflows',
      'Ensure all agents are observable and explainable',
      'Mark agents as partner-ready or white-label-ready where appropriate',
      'Resolve orphan agents by adding supervisor relationships or removing them',
      'Resolve duplicate agents by merging or deprecating',
      'Review certified agents periodically to ensure they meet standards',
      'Monitor runtime status to ensure critical agents are running',
      'Review audit log for unauthorized changes',
      'Review high-risk agents and ensure proper supervision and controls are in place',
      'Ensure autonomous agents have appropriate safeguards'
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
  const registry = getRegistry(); const agents = registry.agents;
  return {
    totalAgents: agents.length,
    averageCapabilities: agents.reduce((s, a) => s + a.capabilities.length, 0) / (agents.length || 1),
    averageTools: agents.reduce((s, a) => s + a.tools.length, 0) / (agents.length || 1),
    averagePrompts: agents.reduce((s, a) => s + a.prompts.length, 0) / (agents.length || 1),
    averageModels: agents.reduce((s, a) => s + a.models.length, 0) / (agents.length || 1),
    averageDependencies: agents.reduce((s, a) => s + getDependents(a.id).length, 0) / (agents.length || 1),
    averageDependents: agents.reduce((s, a) => s + getDependents(a.id).length, 0) / (agents.length || 1),
    runningCount: agents.filter(a => a.runtimeStatus === 'running').length,
    activeCount: agents.filter(a => a.status === 'active').length,
    certifiedCount: agents.filter(a => a.certified).length,
    highRiskCount: agents.filter(a => a.riskLevel === 'high' || a.riskLevel === 'critical').length,
    autonomousCount: agents.filter(a => a.autonomyLevel === 'autonomous').length,
    supervisionRequiredCount: agents.filter(a => a.supervisionRequired).length,
    humanReviewRequiredCount: agents.filter(a => a.requiresHumanReview).length,
    partnerReadyCount: agents.filter(a => a.partnerReady).length,
    whiteLabelReadyCount: agents.filter(a => a.whiteLabelReady).length
  };
}

function summary() {
  const d = dashboard();
  return {
    engine: d.engine, engineVersion: d.engineVersion, registryRevision: d.registryRevision,
    initialized: true, generatedAt: d.generatedAt,
    total: d.summary.totalAgents, active: d.summary.activeAgents,
    running: d.summary.runningAgents, certified: d.summary.certifiedAgents,
    categories: d.summary.categories, roles: d.summary.roles,
    industries: d.summary.industries,
    health: d.health.status,
    circularDependencies: d.health.circularDependencies,
    brokenDependencies: d.health.brokenDependencies,
    brokenExternalReferences: d.health.brokenExternalReferences,
    partnerReady: d.summary.partnerReadyCount,
    whiteLabelReady: d.summary.whiteLabelReadyCount,
    highRisk: d.summary.highRiskAgents,
    autonomous: d.summary.autonomousAgents,
    supervisionRequired: d.summary.supervisionRequiredAgents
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
      hasActiveAgents: d.summary.activeAgents > 0,
      hasRunningAgents: d.summary.runningAgents > 0,
      hasCertifiedAgents: d.summary.certifiedAgents > 0,
      partnerReady: d.summary.partnerReadyCount > 0,
      whiteLabelReady: d.summary.whiteLabelReadyCount > 0,
      observable: d.summary.observableCount > 0,
      explainable: d.summary.explainableCount > 0,
      evolvable: d.summary.evolvableCount > 0,
      noOrphans: d.health.orphanAgents === 0,
      noDuplicates: d.health.duplicateAgents === 0,
      noHighRisk: d.summary.highRiskAgents === 0
    },
    details: {
      brokenDependencies: d.health.brokenDependencies,
      brokenExternalReferences: d.health.brokenExternalReferences,
      circularDependencies: d.health.circularDependencies,
      orphanAgents: d.health.orphanAgents,
      duplicateAgents: d.health.duplicateAgents,
      activeAgents: d.summary.activeAgents,
      runningAgents: d.summary.runningAgents,
      certifiedAgents: d.summary.certifiedAgents,
      highRiskAgents: d.summary.highRiskAgents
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
const { validateAgent } = require('./validation');
const { rebuildIndexes } = require('./agent');
const path = require('path');

function exportRegistry() {
  const registry = getRegistry();
  return { success: true, data: registry, checksum: registry.checksum, exportedAt: now() };
}

function importRegistry(data) {
  if (!data || !Array.isArray(data.agents)) return { success: false, reason: 'INVALID_REGISTRY_DATA' };
  const registry = getFreshRegistry(); registry.agents = [];
  for (const agent of data.agents) {
    const validation = validateAgent(agent, { strict: false });
    if (validation.valid) registry.agents.push(agent);
    else console.warn(`Skipping invalid agent: ${agent.id} - ${validation.errors.join(', ')}`);
  }
  rebuildIndexes(registry); saveRegistry(registry);
  return { success: true, importedCount: registry.agents.length };
}

function backupRegistry() {
  const backupPath = path.join(path.dirname(REGISTRY_PATH), `agent-registry-${Date.now()}.json`);
  writeJsonAtomic(backupPath, getRegistry());
  return { success: true, backupPath, timestamp: now() };
}

function restoreRegistry(backupPath) {
  const { readJson } = require('./storage');
  const backup = readJson(backupPath, null);
  if (!backup || !Array.isArray(backup.agents)) return { success: false, reason: 'INVALID_BACKUP_FILE' };
  return importRegistry(backup);
}

function getRegistryManifest() {
  const registry = getRegistry();
  return {
    engine: registry.engine, engineVersion: registry.engineVersion,
    schemaVersion: registry.schemaVersion,
    registryRevision: registry.registryRevision,
    checksum: registry.checksum, initialized: registry.initialized,
    totalAgents: registry.agents.length,
    certifiedAgents: registry.agents.filter(a => a.certified).length,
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

const { registerAgent } = require('./registry');

const SEED_AGENTS = [
  { name: 'sales-agent', title: 'Sales Agent',
    description: 'AI sales employee that handles lead qualification, quotations, and sales follow-ups',
    category: 'sales', role: 'sales', industry: 'retail', status: 'active',
    runtimeStatus: 'running', autonomyLevel: 'assisted', riskLevel: 'medium',
    capabilities: ['sales-ai', 'crm'], tools: ['whatsapp-sender', 'report-generator'],
    channels: ['whatsapp', 'telegram', 'web'], partnerReady: true, whiteLabelReady: true,
    certified: true, certifiedBy: 'tai-os', certificationLevel: 'certified',
    supervisionRequired: true, explanation: 'Handles sales conversations from lead to close',
    reasoning: 'Core sales employee for TAI' },
  { name: 'customer-care-agent', title: 'Customer Care Agent',
    description: 'AI customer care employee that handles inquiries, complaints, and support tickets',
    category: 'customer', role: 'customer_care', industry: 'service',
    status: 'active', runtimeStatus: 'running', autonomyLevel: 'assisted', riskLevel: 'medium',
    capabilities: ['crm', 'ticket-management'], tools: ['whatsapp-sender', 'telegram-sender'],
    channels: ['whatsapp', 'telegram', 'web'], partnerReady: true, whiteLabelReady: true,
    certified: true, certifiedBy: 'tai-os', certificationLevel: 'certified',
    supervisionRequired: true, explanation: 'Handles customer support conversations',
    reasoning: 'Core customer care employee for TAI' },
  { name: 'receptionist-agent', title: 'Receptionist Agent',
    description: 'AI receptionist that handles appointments, check-ins, and initial inquiries',
    category: 'operations', role: 'receptionist', industry: 'hospitality',
    status: 'active', runtimeStatus: 'running', autonomyLevel: 'assisted', riskLevel: 'low',
    capabilities: ['scheduling', 'crm'], tools: ['whatsapp-sender'],
    channels: ['whatsapp', 'telegram', 'web'], partnerReady: true, whiteLabelReady: true,
    certified: true, certifiedBy: 'tai-os', certificationLevel: 'certified',
    explanation: 'Handles reception and appointment scheduling',
    reasoning: 'Core receptionist employee for TAI' },
  { name: 'hr-agent', title: 'HR Agent',
    description: 'AI HR employee that handles recruitment, onboarding, and employee relations',
    category: 'hr', role: 'hr', industry: 'corporate', status: 'active',
    runtimeStatus: 'running', autonomyLevel: 'assisted', riskLevel: 'high',
    capabilities: ['hr-workflow', 'identity-resolution'], tools: ['whatsapp-sender', 'report-generator'],
    channels: ['whatsapp', 'telegram', 'web'], partnerReady: true, whiteLabelReady: true,
    certified: true, certifiedBy: 'tai-os', certificationLevel: 'certified',
    supervisionRequired: true, requiresHumanReview: true, dataSensitivity: 'restricted',
    explanation: 'Handles HR operations including recruitment and onboarding',
    reasoning: 'Core HR employee for TAI' },
  { name: 'accountant-agent', title: 'Accountant Agent',
    description: 'AI accountant that handles bookkeeping, invoicing, and financial reporting',
    category: 'finance', role: 'accountant', industry: 'finance', status: 'active',
    runtimeStatus: 'running', autonomyLevel: 'assisted', riskLevel: 'high',
    capabilities: ['ledger', 'invoice-generation'], tools: ['invoice-renderer', 'receipt-renderer', 'report-generator'],
    channels: ['whatsapp', 'telegram', 'web'], partnerReady: true, whiteLabelReady: true,
    certified: true, certifiedBy: 'tai-os', certificationLevel: 'certified',
    supervisionRequired: true, requiresHumanReview: true, dataSensitivity: 'restricted',
    explanation: 'Handles bookkeeping, invoicing, and financial reporting',
    reasoning: 'Core accountant employee for TAI' },
  { name: 'legal-agent', title: 'Legal Agent',
    description: 'AI legal employee that handles contracts, NDAs, and legal document review',
    category: 'legal', role: 'legal', industry: 'legal', status: 'active',
    runtimeStatus: 'running', autonomyLevel: 'supervised', riskLevel: 'critical',
    capabilities: ['document-generation'], tools: ['pdf-generator'],
    channels: ['whatsapp', 'telegram', 'web'], partnerReady: true, whiteLabelReady: true,
    certified: true, certifiedBy: 'tai-os', certificationLevel: 'certified',
    supervisionRequired: true, requiresApproval: true, requiresHumanReview: true,
    dataSensitivity: 'restricted', explanation: 'Handles legal document generation and review',
    reasoning: 'Core legal employee for TAI' },
  { name: 'marketing-agent', title: 'Marketing Agent',
    description: 'AI marketing employee that handles campaigns, content, and social media',
    category: 'marketing', role: 'marketing', industry: 'marketing', status: 'active',
    runtimeStatus: 'running', autonomyLevel: 'assisted', riskLevel: 'low',
    capabilities: ['marketing-ai'], tools: ['report-generator', 'whatsapp-sender'],
    channels: ['whatsapp', 'telegram', 'web'], partnerReady: true, whiteLabelReady: true,
    certified: true, certifiedBy: 'tai-os', certificationLevel: 'certified',
    explanation: 'Handles marketing campaigns and content creation',
    reasoning: 'Core marketing employee for TAI' },
  { name: 'operations-agent', title: 'Operations Agent',
    description: 'AI operations employee that handles workflows, tasks, and orchestration',
    category: 'operations', role: 'operations', industry: 'corporate', status: 'active',
    runtimeStatus: 'running', autonomyLevel: 'semi-autonomous', riskLevel: 'medium',
    capabilities: ['workflow-orchestration'], tools: ['workflow-runner'],
    channels: ['api'], partnerReady: true, whiteLabelReady: true,
    certified: true, certifiedBy: 'tai-os', certificationLevel: 'certified',
    explanation: 'Handles workflow orchestration and task management',
    reasoning: 'Core operations employee for TAI' },
  { name: 'partner-support-agent', title: 'Partner Support Agent',
    description: 'AI partner support employee that handles partner onboarding and support',
    category: 'partner', role: 'partner_support', industry: 'partner', status: 'active',
    runtimeStatus: 'running', autonomyLevel: 'assisted', riskLevel: 'medium',
    capabilities: ['partner-os', 'crm'], tools: ['whatsapp-sender'],
    channels: ['whatsapp', 'telegram', 'web'], partnerReady: true, whiteLabelReady: true,
    certified: true, certifiedBy: 'tai-os', certificationLevel: 'certified',
    supervisionRequired: true, explanation: 'Handles partner onboarding and support',
    reasoning: 'Core partner support employee for TAI' },
  { name: 'product-factory-agent', title: 'Product Factory Agent',
    description: 'AI product factory employee that generates products from ideas',
    category: 'factory', role: 'product_factory', industry: 'technology', status: 'active',
    runtimeStatus: 'running', autonomyLevel: 'assisted', riskLevel: 'medium',
    capabilities: ['product-factory'], tools: ['workflow-runner'],
    channels: ['api'], partnerReady: true, whiteLabelReady: true,
    certified: true, certifiedBy: 'tai-os', certificationLevel: 'certified',
    supervisionRequired: true, explanation: 'Generates products from ideas using the Product Factory',
    reasoning: 'Core product factory employee for TAI' },
  { name: 'business-factory-agent', title: 'Business Factory Agent',
    description: 'AI business factory employee that generates businesses from ideas',
    category: 'factory', role: 'business_factory', industry: 'entrepreneurship', status: 'active',
    runtimeStatus: 'running', autonomyLevel: 'assisted', riskLevel: 'medium',
    capabilities: ['business-factory'], tools: ['workflow-runner'],
    channels: ['api'], partnerReady: true, whiteLabelReady: true,
    certified: true, certifiedBy: 'tai-os', certificationLevel: 'certified',
    supervisionRequired: true, explanation: 'Generates businesses from ideas using the Business Factory',
    reasoning: 'Core business factory employee for TAI' }
];

function seedAgents(actor = 'seed_initializer') {
  const results = [];
  for (const seed of SEED_AGENTS) {
    try { results.push({ seed: seed.name, success: true, result: registerAgent(seed, actor) }); }
    catch (err) { results.push({ seed: seed.name, success: false, error: err.message }); }
  }
  return results;
}

module.exports = { SEED_AGENTS, seedAgents };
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

const agent = require('./agent');
Object.assign(module.exports, {
  normalizeAgent: agent.normalizeAgent, appendAuditLog: agent.appendAuditLog,
  rebuildIndexes: agent.rebuildIndexes
});

const registry = require('./registry');
Object.assign(module.exports, {
  getAgent: registry.getAgent, agentExists: registry.agentExists,
  registerAgent: registry.registerAgent, updateAgent: registry.updateAgent,
  removeAgent: registry.removeAgent, listAgents: registry.listAgents
});

const certification = require('./certification');
Object.assign(module.exports, {
  certifyAgent: certification.certifyAgent, decertifyAgent: certification.decertifyAgent,
  isCertified: certification.isCertified,
  isCertificationLevel: certification.isCertificationLevel,
  listCertifiedAgents: certification.listCertifiedAgents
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
Object.assign(module.exports, { seedAgents: seeds.seedAgents });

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
# W29 — Secret Intelligence Agent Registry Engine

The Agent Registry Engine is the canonical registry of AI employees/agents available inside TAI.

## Files

- `constants.js` — Enums and constants
- `helpers.js` — Utility functions
- `storage.js` — Registry I/O, cache, atomic writes
- `validation.js` — Agent validation with strict/lenient modes
- `agent.js` — Agent normalization, audit, indexes
- `registry.js` — CRUD operations
- `certification.js` — Certification functions
- `search.js` — Index-based search
- `graph.js` — Dependency graph (agent edges + external references)
- `discovery.js` — Discovery API
- `dashboard.js` — Dashboard generation
- `report.js` — Report generation
- `stats.js` — Statistics, summary, health
- `registryManagement.js` — Export, import, backup, restore
- `seeds.js` — Seed agents
- `index.js` — Public facade

## Registry Location

`docs/secret-intelligence/w29-agent-registry/agent-registry.json`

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
const registry = require('../src/services/taiCore/secretIntelligenceAgentRegistryEngine');

(async () => {
  console.log('🧪 Testing W29 Agent Registry Engine...');

  // Test exports
  assert.strictEqual(registry.engine, 'secretIntelligenceAgentRegistryEngine');
  assert.strictEqual(registry.version, '1.0.0');
  assert.strictEqual(registry.initialized, true);
  assert.strictEqual(typeof registry.registerAgent, 'function');
  assert.strictEqual(typeof registry.getAgent, 'function');
  assert.strictEqual(typeof registry.listAgents, 'function');
  assert.strictEqual(typeof registry.updateAgent, 'function');
  assert.strictEqual(typeof registry.removeAgent, 'function');
  assert.strictEqual(typeof registry.certifyAgent, 'function');
  assert.strictEqual(typeof registry.decertifyAgent, 'function');
  assert.strictEqual(typeof registry.isCertified, 'function');
  assert.strictEqual(typeof registry.findByRole, 'function');
  assert.strictEqual(typeof registry.findByCapability, 'function');
  assert.strictEqual(typeof registry.findByTool, 'function');
  assert.strictEqual(typeof registry.findByCertificationLevel, 'function');
  assert.strictEqual(typeof registry.buildDependencyGraph, 'function');
  assert.strictEqual(typeof registry.detectCircularDependencies, 'function');
  assert.strictEqual(typeof registry.resolveActivationOrder, 'function');
  assert.strictEqual(typeof registry.dashboard, 'function');
  assert.strictEqual(typeof registry.report, 'function');
  assert.strictEqual(typeof registry.writeReport, 'function');
  assert.strictEqual(typeof registry.health, 'function');
  assert.strictEqual(typeof registry.statistics, 'function');
  assert.strictEqual(typeof registry.summary, 'function');
  assert.strictEqual(typeof registry.exportRegistry, 'function');
  assert.strictEqual(typeof registry.backupRegistry, 'function');
  assert.strictEqual(typeof registry.getRegistryManifest, 'function');

  // Create test agent
  const testAgent = await registry.registerAgent({
    name: 'test-agent', title: 'Test Agent',
    description: 'A test agent for W29 validation',
    category: 'core', role: 'sales', status: 'draft',
    autonomyLevel: 'assisted', riskLevel: 'low',
    capabilities: ['test-capability-1'], tools: ['test-tool-1'],
    tags: ['test', 'validation']
  }, 'test_runner');

  assert.strictEqual(testAgent.success, true);
  assert.ok(testAgent.agent.id);

  const retrieved = registry.getAgent(testAgent.agent.id);
  assert.strictEqual(retrieved.name, 'test-agent');
  assert.strictEqual(retrieved.status, 'draft');
  assert.strictEqual(retrieved.role, 'sales');

  const certified = await registry.certifyAgent(testAgent.agent.id, {
    certifiedBy: 'test_runner', certificationLevel: 'certified'
  });
  assert.strictEqual(certified.success, true);
  assert.strictEqual(certified.agent.certified, true);
  assert.strictEqual(certified.agent.certificationLevel, 'certified');

  const isCert = registry.isCertified(testAgent.agent.id);
  assert.strictEqual(isCert, true);

  const decertified = await registry.decertifyAgent(testAgent.agent.id, 'test_revocation', 'test_runner');
  assert.strictEqual(decertified.success, true);
  assert.strictEqual(decertified.agent.certified, false);
  assert.strictEqual(decertified.agent.certificationLevel, 'internal');

  const updated = await registry.updateAgent(testAgent.agent.id, {
    status: 'active', runtimeStatus: 'running', autonomyLevel: 'semi-autonomous'
  }, 'test_runner');

  assert.strictEqual(updated.success, true);
  assert.strictEqual(updated.agent.status, 'active');
  assert.strictEqual(updated.agent.runtimeStatus, 'running');
  assert.strictEqual(updated.agent.autonomyLevel, 'semi-autonomous');

  assert.ok(registry.findByRole('sales').length >= 1);
  assert.ok(registry.findByCertificationLevel('internal').length >= 1);
  assert.ok(registry.findByCapability('test-capability-1').length >= 1);

  const graph = registry.buildDependencyGraph();
  assert.ok(typeof graph === 'object');
  assert.ok(graph[testAgent.agent.id]);

  const order = registry.resolveActivationOrder();
  assert.ok(Array.isArray(order));

  const dash = registry.dashboard();
  assert.strictEqual(dash.engine, 'secretIntelligenceAgentRegistryEngine');
  assert.ok(dash.summary.totalAgents >= 1);

  const health = registry.health();
  assert.ok(health.status === 'healthy' || health.status === 'warning');

  const stats = registry.statistics();
  assert.ok(stats.totalAgents >= 1);

  const summary = registry.summary();
  assert.ok(summary.total >= 1);

  const manifest = registry.getRegistryManifest();
  assert.strictEqual(manifest.engine, 'secretIntelligenceAgentRegistryEngine');

  const exported = registry.exportRegistry();
  assert.strictEqual(exported.success, true);
  assert.ok(exported.data.agents);

  const backup = registry.backupRegistry();
  assert.strictEqual(backup.success, true);
  assert.ok(backup.backupPath);

  await registry.removeAgent(testAgent.agent.id, true, 'test_cleanup');
  assert.strictEqual(registry.getAgent(testAgent.agent.id), null);

  console.log('✅ All W29 tests passed');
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
echo "=== SEEDING STARTER AGENTS ==="
node - << 'NODE'
const registry = require('./src/services/taiCore/secretIntelligenceAgentRegistryEngine');
const result = registry.seedAgents('seed_initializer');
console.log('✅ Seeded ' + result.filter(r => r.success).length + ' starter agents');
const manifest = registry.getRegistryManifest();
console.log('Total agents: ' + manifest.totalAgents);
NODE
echo "✅ Starter agents seeded"
echo

# ============================================================
# WRITE REPORTS
# ============================================================
echo "=== WRITING REPORTS ==="
node - << 'NODE'
const registry = require('./src/services/taiCore/secretIntelligenceAgentRegistryEngine');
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
const registry = require('./src/services/taiCore/secretIntelligenceAgentRegistryEngine');
const exported = registry.exportRegistry();
console.log('Export OK:', exported.success);
const manifest = registry.getRegistryManifest();
console.log('Manifest OK:', manifest.engine === 'secretIntelligenceAgentRegistryEngine');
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

const requireLine = "const secretAgentRegistry = require('./secretIntelligenceAgentRegistryEngine');\n";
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
  if (!exportBlock.includes('secretAgentRegistry')) {
    const newBlock = `  secretAgentRegistry,${exportBlock}`;
    src = src.substring(0, startIdx + 'module.exports = {'.length) + newBlock + src.substring(endIdx + 1);
    console.log('✅ Added secretAgentRegistry to module.exports');
  } else {
    console.log('✅ secretAgentRegistry already exported');
  }
} else {
  if (!src.includes('secretAgentRegistry')) {
    src = src.replace(/module\.exports\s*=\s*{/, 'module.exports = {\n  secretAgentRegistry,');
    console.log('✅ Added secretAgentRegistry via fallback');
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
for mod in constants helpers storage validation agent registry certification search graph discovery dashboard report stats registryManagement seeds index; do
  if [ -f "$ENGINE_DIR/$mod.js" ]; then echo "✅ $mod.js exists"; else echo "❌ $mod.js missing"; exit 1; fi
done

echo "🔍 Checking report files..."
for f in agent-registry.json agent-dashboard.json agent-report.json; do
  if [ -f "$DOC_DIR/$f" ]; then echo "✅ $f exists"; else echo "❌ $f missing"; exit 1; fi
done

echo "🔍 Checking test file..."
[ -f "$TEST_FILE" ] && echo "✅ Test file exists" || { echo "❌ Test file missing"; exit 1; }

echo "🔍 Checking index registration..."
grep -q "secretAgentRegistry" "$CORE_INDEX" && echo "✅ W29 export present in taiCore/index.js" || { echo "❌ W29 export missing"; exit 1; }

echo "🔍 Checking exports..."
node -e "const r=require('./src/services/taiCore/secretIntelligenceAgentRegistryEngine'); const e=['registerAgent','getAgent','listAgents','updateAgent','removeAgent','certifyAgent','decertifyAgent','isCertified','findByRole','findByCapability','buildDependencyGraph','dashboard','report','writeReport','health','statistics','summary','exportRegistry','backupRegistry','getRegistryManifest']; const m=e.filter(f=>typeof r[f]!=='function'); if(m.length){console.error('Missing exports:',m); process.exit(1);} console.log('✅ All exports verified');"
echo

echo "=== STATUS ==="
git status --short

echo
echo "========== W29 REVISION 3 INSTALL COMPLETE =========="
echo "Review files, then commit only W29 files:"
echo
echo "git add \\"
echo "  $ENGINE_DIR \\"
echo "  $DOC_DIR \\"
echo "  $TEST_FILE \\"
echo "  $CORE_INDEX \\"
echo "  $INSTALLER_FILE"
echo
echo "git commit -m \"feat(tai-core): add secret intelligence agent registry engine (W29 Rev3)\""
echo "git tag -f secret-intelligence-w29-agent-registry-engine-v3"
echo
echo "========== ROLLBACK =========="
echo "If something fails, restore from: $BACKUP_DIR"
echo "  cp $BACKUP_DIR/index.backup.js $CORE_INDEX"
echo "  rm -rf $ENGINE_DIR && cp -r $BACKUP_DIR/engine_backup $ENGINE_DIR"
echo "  rm -rf $DOC_DIR && cp -r $BACKUP_DIR/docs_backup $DOC_DIR"
echo
echo "✅ W29 Revision 3 installation complete."
