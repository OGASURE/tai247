#!/usr/bin/env bash
set -euo pipefail

cd ~/tai247

echo "========== W31 SECRET INTELLIGENCE FEATURE FLAG ENGINE INSTALLER =========="
echo

BACKUP_DIR="backups/w31-$(date +%Y%m%d_%H%M%S)"
mkdir -p "$BACKUP_DIR"

ENGINE_DIR="src/services/taiCore/secretIntelligenceFeatureFlagEngine"
DOC_DIR="docs/secret-intelligence/w31-feature-flags"
TEST_FILE="tests/secret-intelligence-feature-flag-engine.test.js"
INSTALLER_FILE="scripts/installers/36gf2w31_secret_intelligence_feature_flag_engine.sh"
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

const FEATURE_STATUSES = Object.freeze([
  'draft', 'review', 'certified', 'active', 'deprecated', 'archived', 'blocked'
]);
const RUNTIME_STATUSES = Object.freeze([
  'enabled', 'disabled', 'maintenance', 'paused'
]);
const CERTIFICATION_LEVELS = Object.freeze([
  'internal', 'certified', 'experimental', 'community', 'deprecated'
]);
const FEATURE_CATEGORIES = Object.freeze([
  'core', 'ai', 'business', 'workflow', 'pricing', 'payments',
  'security', 'compliance', 'partner', 'country', 'tenant', 'runtime',
  'developer', 'experimental', 'beta', 'enterprise', 'analytics',
  'communication', 'automation'
]);
const ROLLOUT_STRATEGIES = Object.freeze([
  'global', 'country', 'tenant', 'partner', 'percentage',
  'allowlist', 'denylist', 'beta', 'scheduled', 'manual', 'emergency'
]);
const MAX_REGISTRY_SIZE = 1000000;
const AUDIT_LOG_MAX = 10000;

module.exports = {
  FEATURE_STATUSES, RUNTIME_STATUSES, CERTIFICATION_LEVELS,
  FEATURE_CATEGORIES, ROLLOUT_STRATEGIES,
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
function generateId() { return `flag_${randomUUID().replace(/-/g, '').slice(0, 16)}`; }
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

const DOC_ROOT = path.resolve(process.cwd(), 'docs/secret-intelligence/w31-feature-flags');
const REGISTRY_PATH = path.join(DOC_ROOT, 'feature-flags.json');
const DASHBOARD_PATH = path.join(DOC_ROOT, 'feature-dashboard.json');
const REPORT_PATH = path.join(DOC_ROOT, 'feature-report.json');

const ENGINE_NAME = 'secretIntelligenceFeatureFlagEngine';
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
    registryRevision: 0, checksum: null, initialized: true, features: [], auditLog: [], indexes: {},
    createdAt: now(), updatedAt: now() };
}
function loadRegistry() {
  if (registryCache && !dirty) return registryCache;
  const raw = readJson(REGISTRY_PATH, null);
  if (raw && Array.isArray(raw.features)) {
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
  FEATURE_STATUSES, RUNTIME_STATUSES, CERTIFICATION_LEVELS,
  FEATURE_CATEGORIES, ROLLOUT_STRATEGIES
} = require('./constants');

function validateFeature(feature, options = {}) {
  const { strict = true, status = feature.status } = options;
  const errors = [];
  const isActiveOrCertified = status === 'active' || status === 'certified';

  if (!feature.id) errors.push('Missing id');
  if (!feature.slug) errors.push('Missing slug');
  if (!feature.name) errors.push('Missing name');
  if (!feature.category) errors.push('Missing category');
  if (!feature.rolloutStrategy) errors.push('Missing rolloutStrategy');

  if (feature.category && !FEATURE_CATEGORIES.includes(feature.category)) errors.push(`Invalid category: ${feature.category}`);
  if (feature.rolloutStrategy && !ROLLOUT_STRATEGIES.includes(feature.rolloutStrategy)) errors.push(`Invalid rollout strategy: ${feature.rolloutStrategy}`);
  if (feature.status && !FEATURE_STATUSES.includes(feature.status)) errors.push(`Invalid status: ${feature.status}`);
  if (feature.runtimeStatus && !RUNTIME_STATUSES.includes(feature.runtimeStatus)) errors.push(`Invalid runtime status: ${feature.runtimeStatus}`);
  if (feature.certificationLevel && !CERTIFICATION_LEVELS.includes(feature.certificationLevel)) errors.push(`Invalid certification level: ${feature.certificationLevel}`);

  if (isActiveOrCertified || strict) {
    if (!feature.providerNeutral) errors.push('Must be provider neutral');
    if (!feature.identityFirst) errors.push('Must be identity first');
    if (!feature.eventDriven) errors.push('Must be event driven');
    if (!feature.channelAgnostic) errors.push('Must be channel agnostic');
    if (!feature.partnerReady) errors.push('Must be partner ready');
    if (!feature.whiteLabelReady) errors.push('Must be white label ready');
    if (!feature.observable) errors.push('Must be observable');
    if (!feature.explainable) errors.push('Must be explainable');
    if (!feature.evolvable) errors.push('Must be evolvable');
  }

  if (feature.rolloutPercentage !== undefined && (feature.rolloutPercentage < 0 || feature.rolloutPercentage > 100)) {
    errors.push('Rollout percentage must be between 0 and 100');
  }

  return { valid: errors.length === 0, errors };
}

module.exports = { validateFeature };
NODE
node -c "$ENGINE_DIR/validation.js" 2>/dev/null || { echo "❌ validation.js syntax error"; exit 1; }

# ============================================================
# FEATUREFLAG.JS
# ============================================================
cat > "$ENGINE_DIR/featureFlag.js" << 'NODE'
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
NODE
node -c "$ENGINE_DIR/featureFlag.js" 2>/dev/null || { echo "❌ featureFlag.js syntax error"; exit 1; }

# ============================================================
# REGISTRY.JS
# ============================================================
cat > "$ENGINE_DIR/registry.js" << 'NODE'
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
NODE
node -c "$ENGINE_DIR/registry.js" 2>/dev/null || { echo "❌ registry.js syntax error"; exit 1; }

# ============================================================
# CERTIFICATION.JS
# ============================================================
cat > "$ENGINE_DIR/certification.js" << 'NODE'
'use strict';

const { getFeature, updateFeature, listFeatures } = require('./registry');
const { CERTIFICATION_LEVELS } = require('./constants');
const { now } = require('./helpers');

function certifyFeature(id, certificateData = {}, actor = 'system') {
  const existing = getFeature(id);
  if (!existing) return { success: false, reason: 'FEATURE_NOT_FOUND', id };
  const updates = {
    certified: true,
    certifiedAt: certificateData.certifiedAt || now(),
    certifiedBy: certificateData.certifiedBy || actor,
    certificateId: certificateData.certificateId || `cert_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    certificationLevel: certificateData.certificationLevel || 'certified'
  };
  if (!CERTIFICATION_LEVELS.includes(updates.certificationLevel)) return { success: false, reason: 'INVALID_CERTIFICATION_LEVEL', level: updates.certificationLevel };
  return updateFeature(id, updates, actor);
}

function decertifyFeature(id, reason = 'revoked', actor = 'system') {
  const existing = getFeature(id);
  if (!existing) return { success: false, reason: 'FEATURE_NOT_FOUND', id };
  if (!existing.certified) return { success: false, reason: 'FEATURE_NOT_CERTIFIED', id };
  const updates = {
    certified: false, certifiedAt: null, certifiedBy: null,
    certificateId: null, certificationLevel: 'internal',
    metadata: { ...existing.metadata, decertifiedAt: now(), decertifiedBy: actor, decertificationReason: reason }
  };
  return updateFeature(id, updates, actor);
}

function isCertified(id) { const f = getFeature(id); return f ? f.certified === true : false; }
function isCertificationLevel(id, level) { const f = getFeature(id); return f ? f.certificationLevel === level : false; }
function listCertifiedFeatures(filter = {}) { return listFeatures({ ...filter, status: 'certified', certified: true }); }

module.exports = { certifyFeature, decertifyFeature, isCertified, isCertificationLevel, listCertifiedFeatures };
NODE
node -c "$ENGINE_DIR/certification.js" 2>/dev/null || { echo "❌ certification.js syntax error"; exit 1; }

# ============================================================
# SEARCH.JS
# ============================================================
cat > "$ENGINE_DIR/search.js" << 'NODE'
'use strict';

const { getFeature, listFeatures } = require('./registry');
const { getRegistry } = require('./storage');
const { safeSlug } = require('./helpers');

function makeFinder(field) {
  return function(value) {
    const registry = getRegistry();
    const ids = registry.indexes?.[field]?.[safeSlug(value)] || [];
    return ids.map(id => getFeature(id)).filter(Boolean);
  };
}

function findByCategory(c) { return makeFinder('byCategory')(c); }
function findByStrategy(s) { return makeFinder('byStrategy')(s); }
function findByPackage(p) { return makeFinder('byPackage')(p); }
function findByStatus(s) { return makeFinder('byStatus')(s); }
function findByRuntimeStatus(r) { return makeFinder('byRuntimeStatus')(r); }
function findByCertificationLevel(c) { return makeFinder('byCertificationLevel')(c); }
function findByTag(t) { return makeFinder('byTag')(t); }
function findByCountry(c) { return makeFinder('byCountry')(c); }
function findByPartner(p) { return makeFinder('byPartner')(p); }
function findByTenant(t) { return makeFinder('byTenant')(t); }
function findByDependency(d) { return makeFinder('byDependency')(d); }
function findByRequiredCapability(r) { return makeFinder('byRequiredCapability')(r); }
function findByRequiredAgent(r) { return makeFinder('byRequiredAgent')(r); }
function findByRequiredPrompt(r) { return makeFinder('byRequiredPrompt')(r); }
function findByRequiredModel(r) { return makeFinder('byRequiredModel')(r); }
function findByRequiredPolicy(r) { return makeFinder('byRequiredPolicy')(r); }
function findByRequiredTool(r) { return makeFinder('byRequiredTool')(r); }

module.exports = {
  findByCategory, findByStrategy, findByPackage,
  findByStatus, findByRuntimeStatus, findByCertificationLevel,
  findByTag, findByCountry, findByPartner, findByTenant,
  findByDependency, findByRequiredCapability, findByRequiredAgent,
  findByRequiredPrompt, findByRequiredModel, findByRequiredPolicy, findByRequiredTool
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

  for (const feature of registry.features) {
    graph[feature.id] = {
      id: feature.id, name: feature.name, slug: feature.slug,
      category: feature.category, status: feature.status,
      runtimeStatus: feature.runtimeStatus,
      certificationLevel: feature.certificationLevel,
      rolloutStrategy: feature.rolloutStrategy,
      featureEdges: [],
      externalReferences: [],
      depth: 0, certified: feature.certified,
      dependencies: feature.dependencies || [],
      requiredCapabilities: feature.requiredCapabilities || [],
      requiredAgents: feature.requiredAgents || [],
      requiredPrompts: feature.requiredPrompts || [],
      requiredModels: feature.requiredModels || [],
      requiredPolicies: feature.requiredPolicies || [],
      requiredTools: feature.requiredTools || [],
      dependents: []
    };
  }

  for (const feature of registry.features) {
    const targets = [
      ...(feature.dependencies || [])
    ].filter(Boolean);
    for (const target of targets) {
      if (graph[target]) {
        if (!graph[feature.id].featureEdges.includes(target)) {
          graph[feature.id].featureEdges.push(target);
        }
        if (!graph[target].dependents.includes(feature.id)) {
          graph[target].dependents.push(feature.id);
        }
      }
    }
    const refs = [
      ...(feature.requiredCapabilities || []),
      ...(feature.requiredAgents || []),
      ...(feature.requiredPrompts || []),
      ...(feature.requiredModels || []),
      ...(feature.requiredPolicies || []),
      ...(feature.requiredTools || [])
    ];
    for (const ref of refs) {
      if (!graph[feature.id].externalReferences.includes(ref)) {
        graph[feature.id].externalReferences.push(ref);
      }
    }
  }

  const inDegree = {};
  const sorted = [];
  const queue = [];
  for (const id in graph) {
    inDegree[id] = graph[id].featureEdges.length;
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
  for (const depId of node.featureEdges) {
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
    if (node) { for (const dep of node.featureEdges) { if (graph[dep]) dfs(dep); } }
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
    inDegree[id] = node.featureEdges.length;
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
  const allIds = new Set(registry.features.map(f => f.id));
  const broken = [];
  for (const feature of registry.features) {
    const targets = [...(feature.dependencies || [])].filter(Boolean);
    for (const target of targets) {
      if (!allIds.has(target)) broken.push({ feature: feature.id, missingFeature: target });
    }
  }
  return broken;
}

function findBrokenExternalReferences() {
  const registry = getRegistry();
  const broken = [];
  for (const feature of registry.features) {
    for (const cap of feature.requiredCapabilities || []) {
      if (!registry.features.some(f => f.requiredCapabilities.includes(cap))) {
        broken.push({ feature: feature.id, missingCapability: cap });
      }
    }
    for (const agent of feature.requiredAgents || []) {
      if (!registry.features.some(f => f.requiredAgents.includes(agent))) {
        broken.push({ feature: feature.id, missingAgent: agent });
      }
    }
    for (const prompt of feature.requiredPrompts || []) {
      if (!registry.features.some(f => f.requiredPrompts.includes(prompt))) {
        broken.push({ feature: feature.id, missingPrompt: prompt });
      }
    }
    for (const model of feature.requiredModels || []) {
      if (!registry.features.some(f => f.requiredModels.includes(model))) {
        broken.push({ feature: feature.id, missingModel: model });
      }
    }
    for (const policy of feature.requiredPolicies || []) {
      if (!registry.features.some(f => f.requiredPolicies.includes(policy))) {
        broken.push({ feature: feature.id, missingPolicy: policy });
      }
    }
    for (const tool of feature.requiredTools || []) {
      if (!registry.features.some(f => f.requiredTools.includes(tool))) {
        broken.push({ feature: feature.id, missingTool: tool });
      }
    }
  }
  return broken;
}

function findOrphanFeatures() {
  const graph = buildDependencyGraph();
  const orphans = [];
  for (const id in graph) {
    const node = graph[id];
    if (node.featureEdges.length === 0 && node.dependents.length === 0) orphans.push(id);
  }
  return orphans;
}

function findDuplicateFeatures() {
  const registry = getRegistry();
  const nameMap = {};
  const duplicates = [];
  for (const feature of registry.features) {
    const key = safeSlug(feature.name);
    if (!nameMap[key]) nameMap[key] = [];
    nameMap[key].push(feature.id);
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
  findOrphanFeatures, findDuplicateFeatures
};
NODE
node -c "$ENGINE_DIR/graph.js" 2>/dev/null || { echo "❌ graph.js syntax error"; exit 1; }

# ============================================================
# DISCOVERY.JS
# ============================================================
cat > "$ENGINE_DIR/discovery.js" << 'NODE'
'use strict';

const { listFeatures } = require('./registry');
const { safeSlug } = require('./helpers');

function discoverFeatures(filter = {}) { return listFeatures(filter); }
function discoverByCategory(c) { return listFeatures({ category: safeSlug(c) }); }
function discoverByStrategy(s) { return listFeatures({ rolloutStrategy: safeSlug(s) }); }
function discoverByPackage(p) { return listFeatures({ package: safeSlug(p) }); }
function discoverByCountry(c) { return listFeatures({ country: safeSlug(c) }); }
function discoverByPartner(p) { return listFeatures({ partner: safeSlug(p) }); }
function discoverByTenant(t) { return listFeatures({ tenant: safeSlug(t) }); }
function discoverByChannel(c) { return listFeatures({ channel: safeSlug(c) }); }
function discoverByCompliance(c) { return listFeatures({ compliance: safeSlug(c) }); }

module.exports = {
  discoverFeatures, discoverByCategory, discoverByStrategy,
  discoverByPackage, discoverByCountry, discoverByPartner,
  discoverByTenant, discoverByChannel, discoverByCompliance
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
  findOrphanFeatures, findDuplicateFeatures
} = require('./graph');

function dashboard() {
  const cache = getDashboardCache();
  const currentRevision = getRegistryRevision();
  if (cache && cache._revision === currentRevision) return cache;

  const registry = getRegistry(); const features = registry.features;
  const graph = buildDependencyGraph();
  const cycles = detectCircularDependencies();
  const broken = findBrokenDependencies();
  const brokenExt = findBrokenExternalReferences();
  const orphans = findOrphanFeatures();
  const duplicates = findDuplicateFeatures();

  const byCategory = {}, byStrategy = {}, byStatus = {}, byRuntimeStatus = {};
  const byCertificationLevel = {}, byPackage = {};

  let enabledCount = 0, disabledCount = 0, killSwitchCount = 0;

  for (const feature of features) {
    byCategory[feature.category] = (byCategory[feature.category] || 0) + 1;
    byStrategy[feature.rolloutStrategy] = (byStrategy[feature.rolloutStrategy] || 0) + 1;
    byStatus[feature.status] = (byStatus[feature.status] || 0) + 1;
    byRuntimeStatus[feature.runtimeStatus] = (byRuntimeStatus[feature.runtimeStatus] || 0) + 1;
    byCertificationLevel[feature.certificationLevel] = (byCertificationLevel[feature.certificationLevel] || 0) + 1;
    if (feature.package) byPackage[feature.package] = (byPackage[feature.package] || 0) + 1;

    if (feature.runtimeStatus === 'enabled') enabledCount++;
    if (feature.runtimeStatus === 'disabled') disabledCount++;
    if (feature.killSwitch) killSwitchCount++;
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
      totalFeatures: features.length,
      activeFeatures: features.filter(f => f.status === 'active').length,
      enabledFeatures: features.filter(f => f.runtimeStatus === 'enabled').length,
      certifiedFeatures: features.filter(f => f.certified).length,
      archivedFeatures: features.filter(f => f.status === 'archived').length,
      blockedFeatures: features.filter(f => f.status === 'blocked').length,
      categories: Object.keys(byCategory).length,
      strategies: Object.keys(byStrategy).length,
      packages: Object.keys(byPackage).length,
      enabledCount, disabledCount, killSwitchCount,
      partnerReadyCount: features.filter(f => f.partnerReady).length,
      whiteLabelReadyCount: features.filter(f => f.whiteLabelReady).length,
      observableCount: features.filter(f => f.observable).length,
      explainableCount: features.filter(f => f.explainable).length,
      evolvableCount: features.filter(f => f.evolvable).length,
      brokenDependencies: broken.length,
      brokenExternalReferences: brokenExt.length,
      circularDependencies: cycles.length,
      orphanFeatures: orphans.length,
      duplicateFeatures: duplicates.length
    },
    breakdown: {
      byCategory, byStrategy, byStatus, byRuntimeStatus,
      byCertificationLevel, byPackage
    },
    health: {
      status: cycles.length > 0 || broken.length > 0 || brokenExt.length > 0 ? 'warning' : 'healthy',
      brokenDependencies: broken.length, brokenExternalReferences: brokenExt.length,
      circularDependencies: cycles.length, orphanFeatures: orphans.length,
      duplicateFeatures: duplicates.length, enabledExecutionOrder: running.map(n => n.id)
    },
    topCategories: Object.entries(byCategory).sort((a, b) => b[1] - a[1]).slice(0, 10),
    dependencies: { graph, circular: cycles },
    issues: { brokenDependencies: broken, brokenExternalReferences: brokenExt, orphanFeatures: orphans, duplicateFeatures: duplicates },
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
    title: 'Secret Intelligence Feature Flag Registry Report',
    generatedAt: now(), _revision: getRegistryRevision(),
    purpose: 'Centralized feature management system of the TAI Operating System.',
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
    orphanFeatures: d.issues.orphanFeatures,
    duplicateFeatures: d.issues.duplicateFeatures,
    certification: {
      certified: d.summary.certifiedFeatures,
      internal: d.summary.internalFeatures,
      experimental: d.summary.experimentalFeatures,
      community: d.summary.communityFeatures
    },
    rollout: {
      byStrategy: d.breakdown.byStrategy || {},
      enabled: d.summary.enabledCount,
      disabled: d.summary.disabledCount,
      killSwitch: d.summary.killSwitchCount
    },
    statistics: require('./stats').statistics(),
    summary: require('./stats').summary(),
    health: require('./stats').health(),
    audit: {
      totalEntries: (d.auditSummary || {}).totalEntries || 0,
      lastEntry: (d.auditSummary || {}).lastEntry || null
    },
    recommendations: [
      'Register new feature flags as they become available',
      'Monitor dependency health using the dependency graph',
      'Resolve circular dependencies before deploying critical features',
      'Ensure all features are observable and explainable',
      'Mark features as partner-ready or white-label-ready where appropriate',
      'Resolve orphan features by adding dependencies or removing them',
      'Resolve duplicate features by merging or deprecating',
      'Review certified features periodically to ensure they meet standards',
      'Monitor runtime status to ensure critical features are enabled',
      'Review audit log for unauthorized changes',
      'Use killSwitch for emergency feature disablement',
      'Review enable/disable logs for compliance'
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
  const registry = getRegistry(); const features = registry.features;
  return {
    totalFeatures: features.length,
    averageDependencies: features.reduce((s, f) => s + getDependents(f.id).length, 0) / (features.length || 1),
    averageDependents: features.reduce((s, f) => s + getDependents(f.id).length, 0) / (features.length || 1),
    enabledCount: features.filter(f => f.runtimeStatus === 'enabled').length,
    activeCount: features.filter(f => f.status === 'active').length,
    certifiedCount: features.filter(f => f.certified).length,
    killSwitchCount: features.filter(f => f.killSwitch).length,
    partnerReadyCount: features.filter(f => f.partnerReady).length,
    whiteLabelReadyCount: features.filter(f => f.whiteLabelReady).length,
    categories: new Set(features.map(f => f.category)).size,
    strategies: new Set(features.map(f => f.rolloutStrategy)).size
  };
}

function summary() {
  const d = dashboard();
  return {
    engine: d.engine, engineVersion: d.engineVersion, registryRevision: d.registryRevision,
    initialized: true, generatedAt: d.generatedAt,
    total: d.summary.totalFeatures,
    active: d.summary.activeFeatures,
    enabled: d.summary.enabledFeatures,
    certified: d.summary.certifiedFeatures,
    categories: d.summary.categories,
    strategies: d.summary.strategies,
    packages: d.summary.packages,
    health: d.health.status,
    circularDependencies: d.health.circularDependencies,
    brokenDependencies: d.health.brokenDependencies,
    brokenExternalReferences: d.health.brokenExternalReferences,
    partnerReady: d.summary.partnerReadyCount,
    whiteLabelReady: d.summary.whiteLabelReadyCount,
    killSwitch: d.summary.killSwitchCount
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
      hasActiveFeatures: d.summary.activeFeatures > 0,
      hasEnabledFeatures: d.summary.enabledFeatures > 0,
      hasCertifiedFeatures: d.summary.certifiedFeatures > 0,
      partnerReady: d.summary.partnerReadyCount > 0,
      whiteLabelReady: d.summary.whiteLabelReadyCount > 0,
      observable: d.summary.observableCount > 0,
      explainable: d.summary.explainableCount > 0,
      evolvable: d.summary.evolvableCount > 0,
      noOrphans: d.health.orphanFeatures === 0,
      noDuplicates: d.health.duplicateFeatures === 0
    },
    details: {
      brokenDependencies: d.health.brokenDependencies,
      brokenExternalReferences: d.health.brokenExternalReferences,
      circularDependencies: d.health.circularDependencies,
      orphanFeatures: d.health.orphanFeatures,
      duplicateFeatures: d.health.duplicateFeatures,
      activeFeatures: d.summary.activeFeatures,
      enabledFeatures: d.summary.enabledFeatures,
      certifiedFeatures: d.summary.certifiedFeatures,
      killSwitchCount: d.summary.killSwitchCount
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
const { validateFeature } = require('./validation');
const { rebuildIndexes } = require('./featureFlag');
const path = require('path');

function exportRegistry() {
  const registry = getRegistry();
  return { success: true, data: registry, checksum: registry.checksum, exportedAt: now() };
}

function importRegistry(data) {
  if (!data || !Array.isArray(data.features)) return { success: false, reason: 'INVALID_REGISTRY_DATA' };
  const registry = getFreshRegistry(); registry.features = [];
  for (const feature of data.features) {
    const validation = validateFeature(feature, { strict: false });
    if (validation.valid) registry.features.push(feature);
    else console.warn(`Skipping invalid feature: ${feature.id} - ${validation.errors.join(', ')}`);
  }
  rebuildIndexes(registry); saveRegistry(registry);
  return { success: true, importedCount: registry.features.length };
}

function backupRegistry() {
  const backupPath = path.join(path.dirname(REGISTRY_PATH), `feature-flags-${Date.now()}.json`);
  writeJsonAtomic(backupPath, getRegistry());
  return { success: true, backupPath, timestamp: now() };
}

function restoreRegistry(backupPath) {
  const { readJson } = require('./storage');
  const backup = readJson(backupPath, null);
  if (!backup || !Array.isArray(backup.features)) return { success: false, reason: 'INVALID_BACKUP_FILE' };
  return importRegistry(backup);
}

function getRegistryManifest() {
  const registry = getRegistry();
  return {
    engine: registry.engine, engineVersion: registry.engineVersion,
    schemaVersion: registry.schemaVersion,
    registryRevision: registry.registryRevision,
    checksum: registry.checksum, initialized: registry.initialized,
    totalFeatures: registry.features.length,
    certifiedFeatures: registry.features.filter(f => f.certified).length,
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

const { registerFeature } = require('./registry');

const SEED_FEATURES = [
  {
    name: 'AI_ROUTER_V2', slug: 'ai-router-v2', title: 'AI Router V2',
    description: 'Advanced AI routing with multi-provider support',
    category: 'ai', rolloutStrategy: 'percentage',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    defaultState: true, currentState: true, rolloutPercentage: 50,
    priority: 100, killSwitch: false,
    tags: ['ai', 'routing'],
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    requiredCapabilities: ['routing']
  },
  {
    name: 'MULTI_PROVIDER_AI', slug: 'multi-provider-ai', title: 'Multi-Provider AI',
    description: 'Enable multiple AI providers with fallback support',
    category: 'ai', rolloutStrategy: 'country',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    defaultState: false, currentState: true, priority: 90, killSwitch: false,
    countryRules: ['NG', 'US', 'GB'],
    tags: ['ai', 'providers'],
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    requiredAgents: ['operations-agent'],
    requiredCapabilities: ['reasoning']
  },
  {
    name: 'WHATSAPP_BOOKINGS', slug: 'whatsapp-bookings', title: 'WhatsApp Bookings',
    description: 'Enable appointment booking via WhatsApp',
    category: 'business', rolloutStrategy: 'percentage',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    defaultState: false, currentState: false, rolloutPercentage: 25,
    priority: 80, killSwitch: false,
    tags: ['whatsapp', 'bookings'],
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    requiredTools: ['whatsapp-sender'],
    dependencies: ['AI_ROUTER_V2']
  },
  {
    name: 'VOICE_INPUT', slug: 'voice-input', title: 'Voice Input',
    description: 'Enable voice input for all TAI services',
    category: 'ai', rolloutStrategy: 'beta',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'experimental', certified: false,
    defaultState: false, currentState: false, priority: 70, killSwitch: false,
    tags: ['voice', 'input'],
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    requiredCapabilities: ['speech-recognition'],
    requiredModels: ['whisper']
  },
  {
    name: 'LEDGER_V2', slug: 'ledger-v2', title: 'Ledger V2',
    description: 'Enhanced ledger with multi-currency and bulk entry support',
    category: 'business', rolloutStrategy: 'partner',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    defaultState: true, currentState: true, priority: 95, killSwitch: false,
    partnerRules: ['enterprise', 'premium'],
    tags: ['ledger', 'finance'],
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    requiredTools: ['ledger'],
    requiredCapabilities: ['ledger']
  },
  {
    name: 'QR_ANALYTICS_V2', slug: 'qr-analytics-v2', title: 'QR Analytics V2',
    description: 'Advanced QR analytics with location and conversion tracking',
    category: 'analytics', rolloutStrategy: 'global',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    defaultState: true, currentState: true, priority: 85, killSwitch: false,
    tags: ['qr', 'analytics'],
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    requiredTools: ['qr-analytics-reader']
  },
  {
    name: 'CV_FACTORY', slug: 'cv-factory', title: 'CV Factory',
    description: 'Automated CV generation with multiple templates',
    category: 'automation', rolloutStrategy: 'percentage',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    defaultState: true, currentState: true, rolloutPercentage: 100,
    priority: 90, killSwitch: false,
    tags: ['cv', 'automation'],
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    requiredTools: ['cv-builder'],
    requiredCapabilities: ['cv-generation']
  },
  {
    name: 'BUSINESS_FACTORY', slug: 'business-factory', title: 'Business Factory',
    description: 'Automated business generation from ideas',
    category: 'automation', rolloutStrategy: 'beta',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'experimental', certified: false,
    defaultState: false, currentState: false, priority: 60, killSwitch: false,
    tags: ['business', 'automation'],
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    requiredAgents: ['business-factory-agent'],
    requiredCapabilities: ['business-factory']
  },
  {
    name: 'PARTNER_PORTAL', slug: 'partner-portal', title: 'Partner Portal',
    description: 'Enable partner self-service portal and white-label support',
    category: 'partner', rolloutStrategy: 'tenant',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    defaultState: false, currentState: false, priority: 75, killSwitch: false,
    tenantRules: ['partner-001', 'partner-002'],
    tags: ['partner', 'portal'],
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    requiredCapabilities: ['partner-os']
  },
  {
    name: 'WHITE_LABEL', slug: 'white-label', title: 'White Label',
    description: 'Enable white-label branding for all TAI services',
    category: 'partner', rolloutStrategy: 'partner',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    defaultState: false, currentState: false, priority: 80, killSwitch: false,
    partnerRules: ['whitelabel', 'reseller'],
    tags: ['branding', 'white-label'],
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true
  },
  {
    name: 'DISTRIBUTED_EXECUTION', slug: 'distributed-execution', title: 'Distributed Execution',
    description: 'Enable distributed workflow execution across multiple workers',
    category: 'core', rolloutStrategy: 'percentage',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    defaultState: false, currentState: false, rolloutPercentage: 10,
    priority: 95, killSwitch: true,
    tags: ['execution', 'distributed'],
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    requiredCapabilities: ['workflow-orchestration']
  },
  {
    name: 'MODEL_ROUTING', slug: 'model-routing', title: 'Model Routing',
    description: 'Route requests to optimal AI models based on cost and performance',
    category: 'ai', rolloutStrategy: 'global',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    defaultState: true, currentState: true, priority: 85, killSwitch: false,
    tags: ['models', 'routing'],
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    requiredModels: ['deepseek', 'groq', 'gemini']
  },
  {
    name: 'FEATURE_KILL_SWITCH', slug: 'feature-kill-switch', title: 'Feature Kill Switch',
    description: 'Emergency kill switch for all features',
    category: 'core', rolloutStrategy: 'emergency',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    defaultState: false, currentState: false, priority: 100, killSwitch: true,
    tags: ['emergency', 'safety'],
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true
  },
  {
    name: 'BETA_IMAGE_GENERATION', slug: 'beta-image-generation', title: 'Beta Image Generation',
    description: 'Experimental image generation using AI',
    category: 'experimental', rolloutStrategy: 'beta',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'experimental', certified: false,
    defaultState: false, currentState: false, priority: 40, killSwitch: false,
    tags: ['image', 'experimental'],
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    requiredCapabilities: ['image-generation'],
    requiredModels: ['flux']
  }
];

function seedFeatures(actor = 'seed_initializer') {
  const results = [];
  for (const seed of SEED_FEATURES) {
    try { results.push({ seed: seed.name, success: true, result: registerFeature(seed, actor) }); }
    catch (err) { results.push({ seed: seed.name, success: false, error: err.message }); }
  }
  return results;
}

module.exports = { SEED_FEATURES, seedFeatures };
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

const feature = require('./featureFlag');
Object.assign(module.exports, {
  normalizeFeature: feature.normalizeFeature, appendAuditLog: feature.appendAuditLog,
  rebuildIndexes: feature.rebuildIndexes
});

const registry = require('./registry');
Object.assign(module.exports, {
  getFeature: registry.getFeature, featureExists: registry.featureExists,
  registerFeature: registry.registerFeature, updateFeature: registry.updateFeature,
  removeFeature: registry.removeFeature, listFeatures: registry.listFeatures,
  enableFeature: registry.enableFeature, disableFeature: registry.disableFeature,
  toggleFeature: registry.toggleFeature, evaluateFeature: registry.evaluateFeature,
  isFeatureEnabled: registry.isFeatureEnabled
});

const certification = require('./certification');
Object.assign(module.exports, {
  certifyFeature: certification.certifyFeature, decertifyFeature: certification.decertifyFeature,
  isCertified: certification.isCertified,
  isCertificationLevel: certification.isCertificationLevel,
  listCertifiedFeatures: certification.listCertifiedFeatures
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
Object.assign(module.exports, { seedFeatures: seeds.seedFeatures });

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
# W31 — Secret Intelligence Feature Flag Engine

The Feature Flag Engine is the centralized feature management system of the entire TAI Operating System.

Every feature, experiment, rollout, beta release, country rollout,
tenant rollout, partner rollout, AI capability rollout,
runtime switch, pricing switch and emergency kill switch must be
managed here.

No feature should be enabled or disabled anywhere else.

## Files

- `constants.js` — Enums and constants
- `helpers.js` — Utility functions
- `storage.js` — Registry I/O, cache, atomic writes
- `validation.js` — Feature validation with strict/lenient modes
- `featureFlag.js` — Feature normalization, audit, indexes
- `registry.js` — CRUD operations + enable/disable/toggle/evaluate
- `certification.js` — Certification functions
- `search.js` — Index-based search
- `graph.js` — Dependency graph (feature edges + external references)
- `discovery.js` — Discovery API
- `dashboard.js` — Dashboard generation
- `report.js` — Report generation
- `stats.js` — Statistics, summary, health
- `registryManagement.js` — Export, import, backup, restore
- `seeds.js` — Seed features
- `index.js` — Public facade

## Registry Location

`docs/secret-intelligence/w31-feature-flags/feature-flags.json`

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
const registry = require('../src/services/taiCore/secretIntelligenceFeatureFlagEngine');

(async () => {
  console.log('🧪 Testing W31 Feature Flag Engine...');

  assert.strictEqual(registry.engine, 'secretIntelligenceFeatureFlagEngine');
  assert.strictEqual(registry.version, '1.0.0');
  assert.strictEqual(registry.initialized, true);
  assert.strictEqual(typeof registry.registerFeature, 'function');
  assert.strictEqual(typeof registry.getFeature, 'function');
  assert.strictEqual(typeof registry.listFeatures, 'function');
  assert.strictEqual(typeof registry.updateFeature, 'function');
  assert.strictEqual(typeof registry.removeFeature, 'function');
  assert.strictEqual(typeof registry.certifyFeature, 'function');
  assert.strictEqual(typeof registry.decertifyFeature, 'function');
  assert.strictEqual(typeof registry.isCertified, 'function');
  assert.strictEqual(typeof registry.findByCategory, 'function');
  assert.strictEqual(typeof registry.findByStrategy, 'function');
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
  assert.strictEqual(typeof registry.enableFeature, 'function');
  assert.strictEqual(typeof registry.disableFeature, 'function');
  assert.strictEqual(typeof registry.toggleFeature, 'function');
  assert.strictEqual(typeof registry.evaluateFeature, 'function');
  assert.strictEqual(typeof registry.isFeatureEnabled, 'function');

  const testFeature = await registry.registerFeature({
    name: 'test-feature', slug: 'test-feature', title: 'Test Feature',
    description: 'A test feature for W31 validation',
    category: 'core', rolloutStrategy: 'manual',
    status: 'draft',
    defaultState: false, currentState: false, priority: 50,
    tags: ['test', 'validation']
  }, 'test_runner');

  assert.strictEqual(testFeature.success, true);
  assert.ok(testFeature.feature.id);

  const retrieved = registry.getFeature(testFeature.feature.id);
  assert.strictEqual(retrieved.name, 'test-feature');
  assert.strictEqual(retrieved.status, 'draft');

  const certified = await registry.certifyFeature(testFeature.feature.id, {
    certifiedBy: 'test_runner', certificationLevel: 'certified'
  });
  assert.strictEqual(certified.success, true);
  assert.strictEqual(certified.feature.certified, true);

  const isCert = registry.isCertified(testFeature.feature.id);
  assert.strictEqual(isCert, true);

  const decertified = await registry.decertifyFeature(testFeature.feature.id, 'test_revocation', 'test_runner');
  assert.strictEqual(decertified.success, true);
  assert.strictEqual(decertified.feature.certified, false);

  const enabled = await registry.enableFeature(testFeature.feature.id, 'test_runner');
  assert.strictEqual(enabled.success, true);
  assert.strictEqual(enabled.feature.runtimeStatus, 'enabled');
  assert.strictEqual(enabled.feature.currentState, true);

  const disabled = await registry.disableFeature(testFeature.feature.id, 'test_runner');
  assert.strictEqual(disabled.success, true);
  assert.strictEqual(disabled.feature.runtimeStatus, 'disabled');
  assert.strictEqual(disabled.feature.currentState, false);

  const toggled = await registry.toggleFeature(testFeature.feature.id, 'test_runner');
  assert.strictEqual(toggled.success, true);
  assert.strictEqual(toggled.feature.runtimeStatus, 'enabled');
  assert.strictEqual(toggled.feature.currentState, true);

  const evaluated = registry.evaluateFeature(testFeature.feature.id, { userId: 'test-123' });
  assert.strictEqual(evaluated.enabled, true);

  const isEnabled = registry.isFeatureEnabled(testFeature.feature.id, { userId: 'test-123' });
  assert.strictEqual(isEnabled, true);

  assert.ok(registry.findByCategory('core').length >= 1);
  assert.ok(registry.findByTag('test').length >= 1);

  const graph = registry.buildDependencyGraph();
  assert.ok(typeof graph === 'object');
  assert.ok(graph[testFeature.feature.id]);

  const order = registry.resolveExecutionOrder();
  assert.ok(Array.isArray(order));

  const dash = registry.dashboard();
  assert.strictEqual(dash.engine, 'secretIntelligenceFeatureFlagEngine');
  assert.ok(dash.summary.totalFeatures >= 1);

  const health = registry.health();
  assert.ok(health.status === 'healthy' || health.status === 'warning');

  const stats = registry.statistics();
  assert.ok(stats.totalFeatures >= 1);

  const summary = registry.summary();
  assert.ok(summary.total >= 1);

  const manifest = registry.getRegistryManifest();
  assert.strictEqual(manifest.engine, 'secretIntelligenceFeatureFlagEngine');

  const exported = registry.exportRegistry();
  assert.strictEqual(exported.success, true);
  assert.ok(exported.data.features);

  const backup = registry.backupRegistry();
  assert.strictEqual(backup.success, true);
  assert.ok(backup.backupPath);

  await registry.removeFeature(testFeature.feature.id, true, 'test_cleanup');
  assert.strictEqual(registry.getFeature(testFeature.feature.id), null);

  console.log('✅ All W31 tests passed');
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
echo "=== SEEDING STARTER FEATURES ==="
node - << 'NODE'
const registry = require('./src/services/taiCore/secretIntelligenceFeatureFlagEngine');
const result = registry.seedFeatures('seed_initializer');
console.log('✅ Seeded ' + result.filter(r => r.success).length + ' starter features');
const manifest = registry.getRegistryManifest();
console.log('Total features: ' + manifest.totalFeatures);
NODE
echo "✅ Starter features seeded"
echo

# ============================================================
# WRITE REPORTS
# ============================================================
echo "=== WRITING REPORTS ==="
node - << 'NODE'
const registry = require('./src/services/taiCore/secretIntelligenceFeatureFlagEngine');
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
const registry = require('./src/services/taiCore/secretIntelligenceFeatureFlagEngine');
const exported = registry.exportRegistry();
console.log('Export OK:', exported.success);
const manifest = registry.getRegistryManifest();
console.log('Manifest OK:', manifest.engine === 'secretIntelligenceFeatureFlagEngine');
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

const requireLine = "const secretFeatureFlagEngine = require('./secretIntelligenceFeatureFlagEngine');\n";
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
  if (!exportBlock.includes('secretFeatureFlagEngine')) {
    const newBlock = `  secretFeatureFlagEngine,${exportBlock}`;
    src = src.substring(0, startIdx + 'module.exports = {'.length) + newBlock + src.substring(endIdx + 1);
    console.log('✅ Added secretFeatureFlagEngine to module.exports');
  } else {
    console.log('✅ secretFeatureFlagEngine already exported');
  }
} else {
  if (!src.includes('secretFeatureFlagEngine')) {
    src = src.replace(/module\.exports\s*=\s*{/, 'module.exports = {\n  secretFeatureFlagEngine,');
    console.log('✅ Added secretFeatureFlagEngine via fallback');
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
for mod in constants helpers storage validation featureFlag registry certification search graph discovery dashboard report stats registryManagement seeds index; do
  if [ -f "$ENGINE_DIR/$mod.js" ]; then echo "✅ $mod.js exists"; else echo "❌ $mod.js missing"; exit 1; fi
done

echo "🔍 Checking report files..."
for f in feature-flags.json feature-dashboard.json feature-report.json; do
  if [ -f "$DOC_DIR/$f" ]; then echo "✅ $f exists"; else echo "❌ $f missing"; exit 1; fi
done

echo "🔍 Checking test file..."
[ -f "$TEST_FILE" ] && echo "✅ Test file exists" || { echo "❌ Test file missing"; exit 1; }

echo "🔍 Checking index registration..."
grep -q "secretFeatureFlagEngine" "$CORE_INDEX" && echo "✅ W31 export present in taiCore/index.js" || { echo "❌ W31 export missing"; exit 1; }

echo "🔍 Checking exports..."
node -e "const r=require('./src/services/taiCore/secretIntelligenceFeatureFlagEngine'); const e=['registerFeature','getFeature','listFeatures','updateFeature','removeFeature','certifyFeature','decertifyFeature','isCertified','findByCategory','findByStrategy','buildDependencyGraph','dashboard','report','writeReport','health','statistics','summary','exportRegistry','backupRegistry','getRegistryManifest','enableFeature','disableFeature','toggleFeature','evaluateFeature','isFeatureEnabled']; const m=e.filter(f=>typeof r[f]!=='function'); if(m.length){console.error('Missing exports:',m); process.exit(1);} console.log('✅ All exports verified');"
echo

echo "=== STATUS ==="
git status --short

echo
echo "========== W31 INSTALL COMPLETE =========="
echo "Review files, then commit only W31 files:"
echo
echo "git add \\"
echo "  $ENGINE_DIR \\"
echo "  $DOC_DIR \\"
echo "  $TEST_FILE \\"
echo "  $CORE_INDEX \\"
echo "  $INSTALLER_FILE"
echo
echo "git commit -m \"feat(tai-core): add secret intelligence feature flag engine (W31)\""
echo "git tag -f secret-intelligence-w31-feature-flag-engine-v1"
echo
echo "========== ROLLBACK =========="
echo "If something fails, restore from: $BACKUP_DIR"
echo "  cp $BACKUP_DIR/index.backup.js $CORE_INDEX"
echo "  rm -rf $ENGINE_DIR && cp -r $BACKUP_DIR/engine_backup $ENGINE_DIR"
echo "  rm -rf $DOC_DIR && cp -r $BACKUP_DIR/docs_backup $DOC_DIR"
echo
echo "✅ W31 installation complete."
