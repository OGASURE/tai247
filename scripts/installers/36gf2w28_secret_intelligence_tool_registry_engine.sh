#!/usr/bin/env bash
set -euo pipefail

cd ~/tai247

echo "========== W28 SECRET INTELLIGENCE TOOL REGISTRY ENGINE INSTALLER =========="
echo

BACKUP_DIR="backups/w28-$(date +%Y%m%d_%H%M%S)"
mkdir -p "$BACKUP_DIR"

ENGINE_DIR="src/services/taiCore/secretIntelligenceToolRegistryEngine"
DOC_DIR="docs/secret-intelligence/w28-tool-registry"
TEST_FILE="tests/secret-intelligence-tool-registry-engine.test.js"
INSTALLER_FILE="scripts/installers/36gf2w28_secret_intelligence_tool_registry_engine.sh"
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

echo "=== WRITING ENGINE FILE ==="

cat > "$ENGINE_DIR/index.js" << 'NODE'
// src/services/taiCore/secretIntelligenceToolRegistryEngine/index.js

'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { randomUUID } = require('crypto');

const ENGINE = 'secretIntelligenceToolRegistryEngine';
const ENGINE_VERSION = '1.0.0';
const SCHEMA_VERSION = '1.0.0';

const DOC_ROOT = path.resolve(process.cwd(), 'docs/secret-intelligence/w28-tool-registry');
const REGISTRY_PATH = path.join(DOC_ROOT, 'tool-registry.json');
const DASHBOARD_PATH = path.join(DOC_ROOT, 'tool-dashboard.json');
const REPORT_PATH = path.join(DOC_ROOT, 'tool-report.json');

const TOOL_STATUSES = Object.freeze([
  'draft',
  'review',
  'certified',
  'active',
  'deprecated',
  'archived',
  'blocked'
]);

const CERTIFICATION_LEVELS = Object.freeze([
  'internal',
  'certified',
  'experimental',
  'community',
  'deprecated'
]);

const RUNTIME_STATUSES = Object.freeze([
  'running',
  'stopped',
  'maintenance',
  'paused'
]);

const TOOL_CATEGORIES = Object.freeze([
  'core',
  'intelligence',
  'workflow',
  'product',
  'business',
  'marketing',
  'sales',
  'customer',
  'operations',
  'partner',
  'developer',
  'enterprise',
  'industry',
  'country',
  'compliance',
  'security',
  'analytics',
  'integration',
  'communication',
  'media',
  'finance',
  'healthcare',
  'education'
]);

const MAX_REGISTRY_SIZE = 1000000;
const AUDIT_LOG_MAX = 10000;

// ─── CACHE ───

let registryCache = null;
let dirty = true;
let graphCache = null;
let graphDirty = true;

// ─── HELPERS ───

function ensureDir() {
  fs.mkdirSync(DOC_ROOT, { recursive: true });
}

function now() {
  return new Date().toISOString();
}

function safeSlug(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

function readJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw.trim()) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(filePath, data) {
  ensureDir();
  const tempPath = filePath + '.tmp.' + Date.now();
  const backupPath = filePath + '.backup';

  if (fs.existsSync(filePath)) {
    fs.copyFileSync(filePath, backupPath);
  }

  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2));
  fs.renameSync(tempPath, filePath);

  return filePath;
}

function computeChecksum(data) {
  return crypto.createHash('sha256').update(JSON.stringify(data)).digest('hex');
}

function normalizeArray(arr) {
  if (!Array.isArray(arr)) return [];
  return [...new Set(arr.map(item => safeSlug(item)).filter(Boolean))];
}

function normalizeString(value) {
  return String(value || '').trim();
}

function normalizeBoolean(value, fallback = true) {
  return value !== undefined && value !== null ? Boolean(value) : fallback;
}

function normalizeNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function generateId() {
  return `tool_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

// ─── AUDIT ───

function appendAuditLog(registry, event, toolId, actor, details = {}) {
  if (!registry.auditLog) registry.auditLog = [];
  registry.auditLog.push({
    id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    event,
    toolId,
    actor: actor || 'system',
    details,
    timestamp: now()
  });
  if (registry.auditLog.length > AUDIT_LOG_MAX) {
    registry.auditLog = registry.auditLog.slice(-5000);
  }
  return registry;
}

// ─── NORMALIZE TOOL ───

function normalizeTool(input = {}) {
  const id = input.id ? (input.id.startsWith('tool_') ? input.id : generateId()) : generateId();

  const category = safeSlug(input.category || 'core');
  if (!TOOL_CATEGORIES.includes(category)) {
    throw new Error(`Unsupported tool category: ${category}`);
  }

  const status = safeSlug(input.status || 'draft');
  if (!TOOL_STATUSES.includes(status)) {
    throw new Error(`Unsupported tool status: ${status}`);
  }

  const certificationLevel = safeSlug(input.certificationLevel || 'internal');
  if (!CERTIFICATION_LEVELS.includes(certificationLevel)) {
    throw new Error(`Unsupported certification level: ${certificationLevel}`);
  }

  const runtimeStatus = safeSlug(input.runtimeStatus || 'stopped');
  if (!RUNTIME_STATUSES.includes(runtimeStatus)) {
    throw new Error(`Unsupported runtime status: ${runtimeStatus}`);
  }

  const createdAt = input.createdAt || now();

  return {
    id,
    name: normalizeString(input.name || id),
    title: normalizeString(input.title || input.name || id),
    description: normalizeString(input.description || ''),
    version: normalizeString(input.version || '1.0.0'),
    category,
    status,
    certificationLevel,
    runtimeStatus,
    package: normalizeString(input.package || ''),
    engine: normalizeString(input.engine || 'tai-os'),
    owner: normalizeString(input.owner || 'tai-os'),
    capability: normalizeString(input.capability || ''),

    // Certification metadata
    certified: normalizeBoolean(input.certified, false),
    certifiedAt: input.certifiedAt || null,
    certifiedBy: input.certifiedBy || null,
    certificateId: input.certificateId || null,
    certificateVersion: input.certificateVersion || null,
    certificateHash: input.certificateHash || null,
    certificateIssuedAt: input.certificateIssuedAt || null,
    certificateExpiresAt: input.certificateExpiresAt || null,
    certificationLevel,

    // Input/Output Schema
    inputSchema: input.inputSchema && typeof input.inputSchema === 'object' ? input.inputSchema : {},
    outputSchema: input.outputSchema && typeof input.outputSchema === 'object' ? input.outputSchema : {},

    // Dependencies
    dependencies: normalizeArray(input.dependencies),

    // Channels & Providers
    channels: normalizeArray(input.channels || ['api']),
    providers: normalizeArray(input.providers || []),
    countries: normalizeArray(input.countries || []),
    compliance: normalizeArray(input.compliance || []),
    tags: normalizeArray(input.tags || []),

    // Metadata
    metadata: input.metadata && typeof input.metadata === 'object' ? input.metadata : {},

    // Architecture Principles
    providerNeutral: normalizeBoolean(input.providerNeutral, true),
    identityFirst: normalizeBoolean(input.identityFirst, true),
    eventDriven: normalizeBoolean(input.eventDriven, true),
    channelAgnostic: normalizeBoolean(input.channelAgnostic, true),
    partnerReady: normalizeBoolean(input.partnerReady, true),
    whiteLabelReady: normalizeBoolean(input.whiteLabelReady, true),

    // Observability (W19) — delegated
    observable: normalizeBoolean(input.observable, true),
    metrics: {
      source: 'secretObservabilityEngine',
      profile: input.metricsProfile || 'default'
    },
    events: normalizeArray(input.events || []),
    lastExecuted: null,
    executionCount: 0,
    errorCount: 0,

    // Explainability (W24)
    explainable: normalizeBoolean(input.explainable, true),
    explanation: normalizeString(input.explanation || ''),
    reasoning: normalizeString(input.reasoning || ''),
    decisionTrace: input.decisionTrace && typeof input.decisionTrace === 'object' ? input.decisionTrace : {},

    // Evolution (W20)
    evolvable: normalizeBoolean(input.evolvable, true),
    previousVersions: input.previousVersions && Array.isArray(input.previousVersions) ? input.previousVersions : [],
    migrationHistory: input.migrationHistory && Array.isArray(input.migrationHistory) ? input.migrationHistory : [],
    deprecatedSince: input.deprecatedSince || null,
    replacementTool: input.replacementTool || null,

    // Simulation (W23) — delegated
    supportsSimulation: normalizeBoolean(input.supportsSimulation, false),
    supportsDryRun: normalizeBoolean(input.supportsDryRun, false),
    simulationEngine: input.simulationEngine || 'secretSimulationLab',
    simulationProfile: input.simulationProfile || 'default',

    // Execution metadata (static only)
    executionMode: safeSlug(input.executionMode || 'sync'),
    executionType: safeSlug(input.executionType || 'function'),
    timeoutMs: normalizeNumber(input.timeoutMs, 30000),
    queue: normalizeString(input.queue || 'default'),
    priority: normalizeNumber(input.priority, 5),
    idempotent: normalizeBoolean(input.idempotent, false),
    sideEffectLevel: normalizeString(input.sideEffectLevel || 'none'),

    // Permissions
    permissions: normalizeArray(input.permissions || []),

    // Security/Compliance
    riskLevel: safeSlug(input.riskLevel || 'low'),
    dataSensitivity: safeSlug(input.dataSensitivity || 'internal'),
    allowedTenants: normalizeArray(input.allowedTenants || []),
    blockedTenants: normalizeArray(input.blockedTenants || []),
    allowedCountries: normalizeArray(input.allowedCountries || []),
    blockedCountries: normalizeArray(input.blockedCountries || []),
    requiredScopes: normalizeArray(input.requiredScopes || []),
    requiredRoles: normalizeArray(input.requiredRoles || []),

    createdAt,
    updatedAt: now()
  };
}

// ─── VALIDATE TOOL ───

function validateTool(tool) {
  const errors = [];

  if (!tool.id) errors.push('Missing id');
  if (!tool.name) errors.push('Missing name');
  if (!tool.category) errors.push('Missing category');
  if (!TOOL_CATEGORIES.includes(tool.category)) {
    errors.push(`Invalid category: ${tool.category}`);
  }
  if (!TOOL_STATUSES.includes(tool.status)) {
    errors.push(`Invalid status: ${tool.status}`);
  }
  if (!CERTIFICATION_LEVELS.includes(tool.certificationLevel)) {
    errors.push(`Invalid certification level: ${tool.certificationLevel}`);
  }
  if (!RUNTIME_STATUSES.includes(tool.runtimeStatus)) {
    errors.push(`Invalid runtime status: ${tool.runtimeStatus}`);
  }
  if (!tool.providerNeutral) errors.push('Must be provider neutral');
  if (!tool.identityFirst) errors.push('Must be identity first');
  if (!tool.eventDriven) errors.push('Must be event driven');
  if (!tool.channelAgnostic) errors.push('Must be channel agnostic');
  if (!tool.partnerReady) errors.push('Must be partner ready');
  if (!tool.whiteLabelReady) errors.push('Must be white label ready');
  if (!tool.observable) errors.push('Must be observable');
  if (!tool.explainable) errors.push('Must be explainable');
  if (!tool.evolvable) errors.push('Must be evolvable');

  return {
    valid: errors.length === 0,
    errors
  };
}

// ─── REGISTRY MANAGEMENT ───

function getRegistry() {
  if (registryCache && !dirty) {
    return registryCache;
  }

  const raw = readJson(REGISTRY_PATH, null);
  if (raw && Array.isArray(raw.tools)) {
    registryCache = raw;
    dirty = false;
    graphDirty = true;
    return registryCache;
  }

  const fresh = {
    engine: ENGINE,
    engineVersion: ENGINE_VERSION,
    schemaVersion: SCHEMA_VERSION,
    registryRevision: 0,
    checksum: null,
    initialized: true,
    tools: [],
    auditLog: [],
    indexes: {
      byId: {},
      byCategory: {},
      byCapability: {},
      byPackage: {},
      byStatus: {},
      byCertificationLevel: {},
      byRuntimeStatus: {},
      byCountry: {},
      byChannel: {},
      byProvider: {},
      byCompliance: {},
      byTag: {},
      byDependency: {},
      byPermission: {}
    },
    createdAt: now(),
    updatedAt: now()
  };

  registryCache = fresh;
  dirty = false;
  graphDirty = true;
  return registryCache;
}

function writeRegistry(registry) {
  registry.registryRevision = (registry.registryRevision || 0) + 1;
  registry.updatedAt = now();
  registry.checksum = computeChecksum(registry);
  registryCache = registry;
  dirty = false;
  graphDirty = true;
  writeJsonAtomic(REGISTRY_PATH, registry);
  return registry;
}

function rebuildIndexes(registry) {
  const indexes = {
    byId: {},
    byCategory: {},
    byCapability: {},
    byPackage: {},
    byStatus: {},
    byCertificationLevel: {},
    byRuntimeStatus: {},
    byCountry: {},
    byChannel: {},
    byProvider: {},
    byCompliance: {},
    byTag: {},
    byDependency: {},
    byPermission: {}
  };

  for (const tool of registry.tools) {
    indexes.byId[tool.id] = tool;

    if (!indexes.byCategory[tool.category]) indexes.byCategory[tool.category] = [];
    indexes.byCategory[tool.category].push(tool.id);

    if (tool.capability) {
      if (!indexes.byCapability[tool.capability]) indexes.byCapability[tool.capability] = [];
      indexes.byCapability[tool.capability].push(tool.id);
    }

    if (tool.package) {
      if (!indexes.byPackage[tool.package]) indexes.byPackage[tool.package] = [];
      indexes.byPackage[tool.package].push(tool.id);
    }

    if (!indexes.byStatus[tool.status]) indexes.byStatus[tool.status] = [];
    indexes.byStatus[tool.status].push(tool.id);

    if (!indexes.byCertificationLevel[tool.certificationLevel]) indexes.byCertificationLevel[tool.certificationLevel] = [];
    indexes.byCertificationLevel[tool.certificationLevel].push(tool.id);

    if (!indexes.byRuntimeStatus[tool.runtimeStatus]) indexes.byRuntimeStatus[tool.runtimeStatus] = [];
    indexes.byRuntimeStatus[tool.runtimeStatus].push(tool.id);

    for (const country of tool.countries) {
      if (!indexes.byCountry[country]) indexes.byCountry[country] = [];
      indexes.byCountry[country].push(tool.id);
    }

    for (const channel of tool.channels) {
      if (!indexes.byChannel[channel]) indexes.byChannel[channel] = [];
      indexes.byChannel[channel].push(tool.id);
    }

    for (const provider of tool.providers) {
      if (!indexes.byProvider[provider]) indexes.byProvider[provider] = [];
      indexes.byProvider[provider].push(tool.id);
    }

    for (const compliance of tool.compliance) {
      if (!indexes.byCompliance[compliance]) indexes.byCompliance[compliance] = [];
      indexes.byCompliance[compliance].push(tool.id);
    }

    for (const tag of tool.tags) {
      if (!indexes.byTag[tag]) indexes.byTag[tag] = [];
      indexes.byTag[tag].push(tool.id);
    }

    for (const dep of tool.dependencies) {
      if (!indexes.byDependency[dep]) indexes.byDependency[dep] = [];
      indexes.byDependency[dep].push(tool.id);
    }

    for (const permission of tool.permissions) {
      if (!indexes.byPermission[permission]) indexes.byPermission[permission] = [];
      indexes.byPermission[permission].push(tool.id);
    }
  }

  registry.indexes = indexes;
  graphDirty = true;
  return registry;
}

function applyPatch(existing, updates) {
  const patched = { ...existing, ...updates, updatedAt: now() };
  if (updates.name) patched.name = normalizeString(updates.name);
  if (updates.title) patched.title = normalizeString(updates.title);
  if (updates.description) patched.description = normalizeString(updates.description);
  if (updates.version) patched.version = normalizeString(updates.version);
  if (updates.category) {
    const cat = safeSlug(updates.category);
    if (!TOOL_CATEGORIES.includes(cat)) throw new Error(`Unsupported category: ${cat}`);
    patched.category = cat;
  }
  if (updates.status) {
    const status = safeSlug(updates.status);
    if (!TOOL_STATUSES.includes(status)) throw new Error(`Unsupported status: ${status}`);
    patched.status = status;
  }
  if (updates.certificationLevel) {
    const level = safeSlug(updates.certificationLevel);
    if (!CERTIFICATION_LEVELS.includes(level)) throw new Error(`Unsupported certification level: ${level}`);
    patched.certificationLevel = level;
  }
  if (updates.runtimeStatus) {
    const status = safeSlug(updates.runtimeStatus);
    if (!RUNTIME_STATUSES.includes(status)) throw new Error(`Unsupported runtime status: ${status}`);
    patched.runtimeStatus = status;
  }
  if (updates.dependencies) patched.dependencies = normalizeArray(updates.dependencies);
  if (updates.channels) patched.channels = normalizeArray(updates.channels);
  if (updates.providers) patched.providers = normalizeArray(updates.providers);
  if (updates.countries) patched.countries = normalizeArray(updates.countries);
  if (updates.compliance) patched.compliance = normalizeArray(updates.compliance);
  if (updates.tags) patched.tags = normalizeArray(updates.tags);
  if (updates.metadata) patched.metadata = updates.metadata;
  if (updates.package) patched.package = normalizeString(updates.package);
  if (updates.engine) patched.engine = normalizeString(updates.engine);
  if (updates.owner) patched.owner = normalizeString(updates.owner);
  if (updates.capability) patched.capability = normalizeString(updates.capability);
  if (updates.inputSchema) patched.inputSchema = updates.inputSchema;
  if (updates.outputSchema) patched.outputSchema = updates.outputSchema;
  if (updates.permissions) patched.permissions = normalizeArray(updates.permissions);

  // Certification updates
  if (updates.certified !== undefined) patched.certified = normalizeBoolean(updates.certified);
  if (updates.certifiedAt) patched.certifiedAt = updates.certifiedAt;
  if (updates.certifiedBy) patched.certifiedBy = updates.certifiedBy;
  if (updates.certificateId) patched.certificateId = updates.certificateId;
  if (updates.certificateVersion) patched.certificateVersion = updates.certificateVersion;
  if (updates.certificateHash) patched.certificateHash = updates.certificateHash;
  if (updates.certificateIssuedAt) patched.certificateIssuedAt = updates.certificateIssuedAt;
  if (updates.certificateExpiresAt) patched.certificateExpiresAt = updates.certificateExpiresAt;

  if (updates.explanation) patched.explanation = normalizeString(updates.explanation);
  if (updates.reasoning) patched.reasoning = normalizeString(updates.reasoning);
  if (updates.decisionTrace) patched.decisionTrace = updates.decisionTrace;
  if (updates.supportsSimulation !== undefined) patched.supportsSimulation = normalizeBoolean(updates.supportsSimulation);
  if (updates.supportsDryRun !== undefined) patched.supportsDryRun = normalizeBoolean(updates.supportsDryRun);
  if (updates.simulationEngine) patched.simulationEngine = normalizeString(updates.simulationEngine);
  if (updates.simulationProfile) patched.simulationProfile = normalizeString(updates.simulationProfile);
  if (updates.executionMode) {
    const mode = safeSlug(updates.executionMode);
    patched.executionMode = mode;
  }
  if (updates.executionType) {
    const type = safeSlug(updates.executionType);
    patched.executionType = type;
  }
  if (updates.timeoutMs !== undefined) patched.timeoutMs = normalizeNumber(updates.timeoutMs, 30000);
  if (updates.queue !== undefined) patched.queue = normalizeString(updates.queue);
  if (updates.priority !== undefined) patched.priority = normalizeNumber(updates.priority, 5);
  if (updates.idempotent !== undefined) patched.idempotent = normalizeBoolean(updates.idempotent);
  if (updates.sideEffectLevel !== undefined) patched.sideEffectLevel = normalizeString(updates.sideEffectLevel);
  if (updates.riskLevel) {
    const risk = safeSlug(updates.riskLevel);
    patched.riskLevel = risk;
  }
  if (updates.dataSensitivity) {
    const sensitivity = safeSlug(updates.dataSensitivity);
    patched.dataSensitivity = sensitivity;
  }
  if (updates.allowedTenants) patched.allowedTenants = normalizeArray(updates.allowedTenants);
  if (updates.blockedTenants) patched.blockedTenants = normalizeArray(updates.blockedTenants);
  if (updates.allowedCountries) patched.allowedCountries = normalizeArray(updates.allowedCountries);
  if (updates.blockedCountries) patched.blockedCountries = normalizeArray(updates.blockedCountries);
  if (updates.requiredScopes) patched.requiredScopes = normalizeArray(updates.requiredScopes);
  if (updates.requiredRoles) patched.requiredRoles = normalizeArray(updates.requiredRoles);
  if (updates.previousVersions) patched.previousVersions = updates.previousVersions;
  if (updates.migrationHistory) patched.migrationHistory = updates.migrationHistory;
  if (updates.deprecatedSince) patched.deprecatedSince = updates.deprecatedSince;
  if (updates.replacementTool) patched.replacementTool = updates.replacementTool;

  return patched;
}

function persistRegistry(registry) {
  rebuildIndexes(registry);
  writeRegistry(registry);
  return registry;
}

// ─── CERTIFICATION ───

function certifyTool(id, certificateData = {}, actor = 'system') {
  const existing = getTool(id);
  if (!existing) {
    return { success: false, reason: 'TOOL_NOT_FOUND', id };
  }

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

  if (!CERTIFICATION_LEVELS.includes(updates.certificationLevel)) {
    return { success: false, reason: 'INVALID_CERTIFICATION_LEVEL', level: updates.certificationLevel };
  }

  return updateTool(id, updates, actor);
}

function decertifyTool(id, reason = 'revoked', actor = 'system') {
  const existing = getTool(id);
  if (!existing) {
    return { success: false, reason: 'TOOL_NOT_FOUND', id };
  }

  if (!existing.certified) {
    return { success: false, reason: 'TOOL_NOT_CERTIFIED', id };
  }

  const updates = {
    certified: false,
    certifiedAt: null,
    certifiedBy: null,
    certificateId: null,
    certificateVersion: null,
    certificateHash: null,
    certificateIssuedAt: null,
    certificateExpiresAt: null,
    certificationLevel: 'internal',
    metadata: {
      ...existing.metadata,
      decertifiedAt: now(),
      decertifiedBy: actor,
      decertificationReason: reason
    }
  };

  return updateTool(id, updates, actor);
}

function isCertified(id) {
  const tool = getTool(id);
  if (!tool) return false;
  return tool.certified === true;
}

function isCertificationLevel(id, level) {
  const tool = getTool(id);
  if (!tool) return false;
  return tool.certificationLevel === level;
}

function listCertifiedTools(filter = {}) {
  return listTools({
    ...filter,
    status: 'certified',
    certified: true
  });
}

// ─── CRUD OPERATIONS ───

function getTool(id) {
  const registry = getRegistry();
  return registry.indexes?.byId?.[id] || null;
}

function toolExists(id) {
  return getTool(id) !== null;
}

function registerTool(input = {}, actor = 'system') {
  const tool = normalizeTool(input);
  const validation = validateTool(tool);
  if (!validation.valid) {
    throw new Error(`Invalid tool: ${validation.errors.join(', ')}`);
  }

  const registry = getRegistry();

  if (registry.tools.length >= MAX_REGISTRY_SIZE) {
    throw new Error(`Registry size limit exceeded: ${MAX_REGISTRY_SIZE}`);
  }

  const existingIndex = registry.tools.findIndex(t => t.id === tool.id);

  if (existingIndex >= 0) {
    const existing = registry.tools[existingIndex];
    registry.tools[existingIndex] = {
      ...existing,
      ...tool,
      createdAt: existing.createdAt || tool.createdAt,
      updatedAt: now()
    };
    appendAuditLog(registry, 'tool.updated', tool.id, actor, { previous: existing, current: tool });
  } else {
    registry.tools.push(tool);
    appendAuditLog(registry, 'tool.registered', tool.id, actor, { tool });
  }

  persistRegistry(registry);

  return {
    success: true,
    action: existingIndex >= 0 ? 'updated' : 'registered',
    tool: getTool(tool.id)
  };
}

function updateTool(id, updates = {}, actor = 'system') {
  const existing = getTool(id);
  if (!existing) {
    return { success: false, reason: 'TOOL_NOT_FOUND', id };
  }

  const patched = applyPatch(existing, updates);
  const validation = validateTool(patched);
  if (!validation.valid) {
    throw new Error(`Invalid tool: ${validation.errors.join(', ')}`);
  }

  const registry = getRegistry();
  const index = registry.tools.findIndex(t => t.id === id);
  if (index >= 0) registry.tools[index] = patched;

  appendAuditLog(registry, 'tool.updated', id, actor, { updates, previous: existing, current: patched });
  persistRegistry(registry);

  return {
    success: true,
    action: 'updated',
    tool: getTool(id)
  };
}

function removeTool(id, permanent = false, actor = 'system') {
  const existing = getTool(id);
  if (!existing) {
    return { success: false, reason: 'TOOL_NOT_FOUND', id };
  }

  const registry = getRegistry();

  if (permanent) {
    registry.tools = registry.tools.filter(t => t.id !== id);
    appendAuditLog(registry, 'tool.permanently_removed', id, actor, { tool: existing });
  } else {
    const index = registry.tools.findIndex(t => t.id === id);
    if (index >= 0) {
      registry.tools[index].status = 'archived';
      registry.tools[index].updatedAt = now();
      appendAuditLog(registry, 'tool.archived', id, actor, { tool: registry.tools[index] });
    }
  }

  persistRegistry(registry);

  return {
    success: true,
    action: permanent ? 'permanently_removed' : 'archived',
    id
  };
}

function listTools(filter = {}) {
  const registry = getRegistry();
  let tools = registry.tools.slice();

  if (filter.category) {
    const category = safeSlug(filter.category);
    tools = tools.filter(t => t.category === category);
  }
  if (filter.status) {
    const status = safeSlug(filter.status);
    tools = tools.filter(t => t.status === status);
  }
  if (filter.certificationLevel) {
    const level = safeSlug(filter.certificationLevel);
    tools = tools.filter(t => t.certificationLevel === level);
  }
  if (filter.runtimeStatus) {
    const runtimeStatus = safeSlug(filter.runtimeStatus);
    tools = tools.filter(t => t.runtimeStatus === runtimeStatus);
  }
  if (filter.capability) {
    const capability = safeSlug(filter.capability);
    tools = tools.filter(t => t.capability === capability);
  }
  if (filter.package) {
    const pkg = safeSlug(filter.package);
    tools = tools.filter(t => t.package === pkg);
  }
  if (filter.country) {
    const country = safeSlug(filter.country);
    tools = tools.filter(t => t.countries.includes(country));
  }
  if (filter.channel) {
    const channel = safeSlug(filter.channel);
    tools = tools.filter(t => t.channels.includes(channel));
  }
  if (filter.provider) {
    const provider = safeSlug(filter.provider);
    tools = tools.filter(t => t.providers.includes(provider));
  }
  if (filter.compliance) {
    const compliance = safeSlug(filter.compliance);
    tools = tools.filter(t => t.compliance.includes(compliance));
  }
  if (filter.tag) {
    const tag = safeSlug(filter.tag);
    tools = tools.filter(t => t.tags.includes(tag));
  }
  if (filter.permission) {
    const permission = safeSlug(filter.permission);
    tools = tools.filter(t => t.permissions.includes(permission));
  }
  if (filter.riskLevel) {
    const risk = safeSlug(filter.riskLevel);
    tools = tools.filter(t => t.riskLevel === risk);
  }
  if (filter.certified !== undefined) {
    tools = tools.filter(t => t.certified === Boolean(filter.certified));
  }

  return tools.sort((a, b) => a.id.localeCompare(b.id));
}

// ─── SEARCH FUNCTIONS (Using Indexes) ───

function findByCategory(category) {
  const registry = getRegistry();
  const ids = registry.indexes?.byCategory?.[safeSlug(category)] || [];
  return ids.map(id => registry.indexes.byId[id]).filter(Boolean);
}

function findByCapability(capability) {
  const registry = getRegistry();
  const ids = registry.indexes?.byCapability?.[safeSlug(capability)] || [];
  return ids.map(id => registry.indexes.byId[id]).filter(Boolean);
}

function findByPackage(pkg) {
  const registry = getRegistry();
  const ids = registry.indexes?.byPackage?.[safeSlug(pkg)] || [];
  return ids.map(id => registry.indexes.byId[id]).filter(Boolean);
}

function findByChannel(channel) {
  const registry = getRegistry();
  const ids = registry.indexes?.byChannel?.[safeSlug(channel)] || [];
  return ids.map(id => registry.indexes.byId[id]).filter(Boolean);
}

function findByProvider(provider) {
  const registry = getRegistry();
  const ids = registry.indexes?.byProvider?.[safeSlug(provider)] || [];
  return ids.map(id => registry.indexes.byId[id]).filter(Boolean);
}

function findByCountry(country) {
  const registry = getRegistry();
  const ids = registry.indexes?.byCountry?.[safeSlug(country)] || [];
  return ids.map(id => registry.indexes.byId[id]).filter(Boolean);
}

function findByCompliance(compliance) {
  const registry = getRegistry();
  const ids = registry.indexes?.byCompliance?.[safeSlug(compliance)] || [];
  return ids.map(id => registry.indexes.byId[id]).filter(Boolean);
}

function findByTag(tag) {
  const registry = getRegistry();
  const ids = registry.indexes?.byTag?.[safeSlug(tag)] || [];
  return ids.map(id => registry.indexes.byId[id]).filter(Boolean);
}

function findByStatus(status) {
  const registry = getRegistry();
  const ids = registry.indexes?.byStatus?.[safeSlug(status)] || [];
  return ids.map(id => registry.indexes.byId[id]).filter(Boolean);
}

function findByCertificationLevel(level) {
  const registry = getRegistry();
  const ids = registry.indexes?.byCertificationLevel?.[safeSlug(level)] || [];
  return ids.map(id => registry.indexes.byId[id]).filter(Boolean);
}

function findByRuntimeStatus(runtimeStatus) {
  const registry = getRegistry();
  const ids = registry.indexes?.byRuntimeStatus?.[safeSlug(runtimeStatus)] || [];
  return ids.map(id => registry.indexes.byId[id]).filter(Boolean);
}

function findByPermission(permission) {
  const registry = getRegistry();
  const ids = registry.indexes?.byPermission?.[safeSlug(permission)] || [];
  return ids.map(id => registry.indexes.byId[id]).filter(Boolean);
}

function findByDependency(dependency) {
  const registry = getRegistry();
  const ids = registry.indexes?.byDependency?.[safeSlug(dependency)] || [];
  return ids.map(id => registry.indexes.byId[id]).filter(Boolean);
}

// ─── DEPENDENCY GRAPH ───

function getGraph() {
  if (graphCache && !graphDirty) {
    return graphCache;
  }

  const registry = getRegistry();
  const graph = {};

  for (const tool of registry.tools) {
    graph[tool.id] = {
      id: tool.id,
      name: tool.name,
      category: tool.category,
      status: tool.status,
      certificationLevel: tool.certificationLevel,
      runtimeStatus: tool.runtimeStatus,
      dependencies: tool.dependencies.slice(),
      dependents: [],
      depth: 0,
      capability: tool.capability,
      riskLevel: tool.riskLevel,
      certified: tool.certified
    };
  }

  for (const tool of registry.tools) {
    for (const dep of tool.dependencies) {
      if (graph[dep]) {
        if (!graph[dep].dependents.includes(tool.id)) {
          graph[dep].dependents.push(tool.id);
        }
      }
    }
  }

  const inDegree = {};
  const sorted = [];
  const queue = [];

  for (const id in graph) {
    inDegree[id] = graph[id].dependencies.length;
    if (inDegree[id] === 0) {
      queue.push(id);
    }
  }

  while (queue.length > 0) {
    const node = queue.shift();
    sorted.push(node);
    for (const dependent of graph[node].dependents) {
      inDegree[dependent]--;
      if (inDegree[dependent] === 0) {
        queue.push(dependent);
      }
    }
  }

  for (let i = 0; i < sorted.length; i++) {
    const id = sorted[i];
    if (graph[id]) {
      graph[id].depth = i;
    }
  }

  graphCache = graph;
  graphDirty = false;
  return graphCache;
}

function buildDependencyGraph() {
  return getGraph();
}

function getDependencies(id) {
  const graph = getGraph();
  const node = graph[id];
  if (!node) return [];

  const result = [];
  const queue = node.dependencies.slice();
  const seen = new Set();

  while (queue.length > 0) {
    const depId = queue.shift();
    if (seen.has(depId)) continue;
    seen.add(depId);
    const depNode = graph[depId];
    if (depNode) {
      result.push(depNode);
      queue.push(...depNode.dependencies);
    }
  }

  return result;
}

function getDependents(id) {
  const graph = getGraph();
  const node = graph[id];
  if (!node) return [];
  return node.dependents || [];
}

function detectCircularDependencies() {
  const graph = getGraph();
  const cycles = [];
  const visited = new Set();
  const recursionStack = new Set();
  const path = [];

  function dfs(nodeId) {
    if (recursionStack.has(nodeId)) {
      const cycleStart = path.indexOf(nodeId);
      if (cycleStart !== -1) {
        cycles.push(path.slice(cycleStart).concat(nodeId));
      }
      return;
    }
    if (visited.has(nodeId)) return;

    visited.add(nodeId);
    recursionStack.add(nodeId);
    path.push(nodeId);

    const node = graph[nodeId];
    if (node) {
      for (const depId of node.dependencies) {
        dfs(depId);
      }
    }

    path.pop();
    recursionStack.delete(nodeId);
  }

  for (const id in graph) {
    if (!visited.has(id)) {
      dfs(id);
    }
  }

  const uniqueCycles = [];
  const cycleStrings = new Set();
  for (const cycle of cycles) {
    const key = cycle.slice().sort().join('->');
    if (!cycleStrings.has(key)) {
      cycleStrings.add(key);
      uniqueCycles.push(cycle);
    }
  }

  return uniqueCycles;
}

function resolveExecutionOrder() {
  const graph = getGraph();
  const inDegree = {};
  const queue = [];
  const result = [];

  for (const id in graph) {
    const node = graph[id];
    inDegree[id] = node.dependencies.length;
    if (inDegree[id] === 0 && node.runtimeStatus === 'running') {
      queue.push(id);
    }
  }

  while (queue.length > 0) {
    queue.sort((a, b) => graph[a].depth - graph[b].depth);
    const nodeId = queue.shift();
    result.push(nodeId);

    for (const dependent of graph[nodeId].dependents) {
      inDegree[dependent]--;
      if (inDegree[dependent] === 0 && graph[dependent].runtimeStatus === 'running') {
        queue.push(dependent);
      }
    }
  }

  return result;
}

function findBrokenDependencies() {
  const registry = getRegistry();
  const allIds = new Set(registry.tools.map(t => t.id));
  const broken = [];

  for (const tool of registry.tools) {
    for (const dep of tool.dependencies) {
      if (!allIds.has(dep)) {
        broken.push({
          tool: tool.id,
          missingDependency: dep
        });
      }
    }
  }

  return broken;
}

function findOrphanTools() {
  const graph = getGraph();
  const orphans = [];
  for (const id in graph) {
    const node = graph[id];
    if (node.dependencies.length === 0 && node.dependents.length === 0) {
      orphans.push(id);
    }
  }
  return orphans;
}

function findDuplicateTools() {
  const registry = getRegistry();
  const nameMap = {};
  const duplicates = [];

  for (const tool of registry.tools) {
    const key = safeSlug(tool.name);
    if (!nameMap[key]) nameMap[key] = [];
    nameMap[key].push(tool.id);
  }

  for (const [key, ids] of Object.entries(nameMap)) {
    if (ids.length > 1) {
      duplicates.push({
        name: key,
        ids
      });
    }
  }

  return duplicates;
}

// ─── DISCOVERY API ───

function discoverTools(filter = {}) {
  return listTools(filter);
}

function discoverByTool(toolName) {
  return listTools({
    tag: safeSlug(toolName),
    status: 'active',
    runtimeStatus: 'running'
  });
}

function discoverByCapability(capabilityName) {
  return listTools({
    capability: safeSlug(capabilityName)
  });
}

function discoverByChannel(channel) {
  return listTools({
    channel: safeSlug(channel)
  });
}

function discoverByCountry(country) {
  return listTools({
    country: safeSlug(country)
  });
}

function discoverByProvider(provider) {
  return listTools({
    provider: safeSlug(provider)
  });
}

function discoverByCompliance(compliance) {
  return listTools({
    compliance: safeSlug(compliance)
  });
}

// ─── REGISTRY MANAGEMENT ───

function exportRegistry() {
  const registry = getRegistry();
  return {
    success: true,
    data: registry,
    checksum: registry.checksum,
    exportedAt: now()
  };
}

function importRegistry(data) {
  if (!data || !Array.isArray(data.tools)) {
    return { success: false, reason: 'INVALID_REGISTRY_DATA' };
  }

  const registry = getRegistry();
  registry.tools = [];

  for (const tool of data.tools) {
    const validation = validateTool(tool);
    if (validation.valid) {
      registry.tools.push(tool);
    } else {
      console.warn(`Skipping invalid tool: ${tool.id} - ${validation.errors.join(', ')}`);
    }
  }

  persistRegistry(registry);

  return {
    success: true,
    importedCount: registry.tools.length
  };
}

function backupRegistry() {
  const registry = getRegistry();
  const backupPath = path.join(DOC_ROOT, `tool-registry-${Date.now()}.json`);
  writeJsonAtomic(backupPath, registry);
  return {
    success: true,
    backupPath,
    timestamp: now()
  };
}

function restoreRegistry(backupPath) {
  const backup = readJson(backupPath, null);
  if (!backup || !Array.isArray(backup.tools)) {
    return { success: false, reason: 'INVALID_BACKUP_FILE' };
  }
  return importRegistry(backup);
}

function getRegistryManifest() {
  const registry = getRegistry();
  return {
    engine: registry.engine,
    engineVersion: registry.engineVersion,
    schemaVersion: registry.schemaVersion,
    registryRevision: registry.registryRevision,
    checksum: registry.checksum,
    initialized: registry.initialized,
    totalTools: registry.tools.length,
    certifiedTools: registry.tools.filter(t => t.certified).length,
    lastUpdated: registry.updatedAt,
    auditCount: (registry.auditLog || []).length
  };
}

// ─── MIGRATION ───

function upgradeRegistry(schemaVersion) {
  const registry = getRegistry();
  const currentSchema = registry.schemaVersion || '1.0.0';

  if (currentSchema === schemaVersion) {
    return { success: true, message: 'Already at target schema' };
  }

  registry.schemaVersion = schemaVersion;
  registry.updatedAt = now();
  persistRegistry(registry);

  return {
    success: true,
    from: currentSchema,
    to: schemaVersion,
    migratedAt: now()
  };
}

function migrateSchema(schemaVersion) {
  return upgradeRegistry(schemaVersion);
}

// ─── DASHBOARD ───

function dashboard() {
  const registry = getRegistry();
  const tools = registry.tools;
  const graph = getGraph();
  const cycles = detectCircularDependencies();
  const broken = findBrokenDependencies();
  const orphans = findOrphanTools();
  const duplicates = findDuplicateTools();

  const byCategory = {};
  const byCapability = {};
  const byStatus = {};
  const byCertificationLevel = {};
  const byRuntimeStatus = {};
  const byChannel = {};
  const byCountry = {};
  const byProvider = {};
  const byCompliance = {};
  const byPackage = {};
  const byRiskLevel = {};

  let highRiskCount = 0;

  for (const tool of tools) {
    byCategory[tool.category] = (byCategory[tool.category] || 0) + 1;
    if (tool.capability) byCapability[tool.capability] = (byCapability[tool.capability] || 0) + 1;
    byStatus[tool.status] = (byStatus[tool.status] || 0) + 1;
    byCertificationLevel[tool.certificationLevel] = (byCertificationLevel[tool.certificationLevel] || 0) + 1;
    byRuntimeStatus[tool.runtimeStatus] = (byRuntimeStatus[tool.runtimeStatus] || 0) + 1;
    for (const channel of tool.channels) byChannel[channel] = (byChannel[channel] || 0) + 1;
    for (const country of tool.countries) byCountry[country] = (byCountry[country] || 0) + 1;
    for (const provider of tool.providers) byProvider[provider] = (byProvider[provider] || 0) + 1;
    for (const compliance of tool.compliance) byCompliance[compliance] = (byCompliance[compliance] || 0) + 1;
    if (tool.package) byPackage[tool.package] = (byPackage[tool.package] || 0) + 1;
    byRiskLevel[tool.riskLevel] = (byRiskLevel[tool.riskLevel] || 0) + 1;
    if (tool.riskLevel === 'high' || tool.riskLevel === 'critical') highRiskCount++;
  }

  const graphNodes = Object.values(graph);
  const running = graphNodes.filter(n => n.status === 'active' && n.runtimeStatus === 'running');

  return {
    engine: ENGINE,
    engineVersion: ENGINE_VERSION,
    schemaVersion: registry.schemaVersion,
    registryRevision: registry.registryRevision,
    checksum: registry.checksum,
    initialized: true,
    generatedAt: now(),
    summary: {
      totalTools: tools.length,
      activeTools: tools.filter(t => t.status === 'active').length,
      runningTools: tools.filter(t => t.runtimeStatus === 'running').length,
      certifiedTools: tools.filter(t => t.certified).length,
      internalTools: tools.filter(t => t.certificationLevel === 'internal').length,
      experimentalTools: tools.filter(t => t.certificationLevel === 'experimental').length,
      communityTools: tools.filter(t => t.certificationLevel === 'community').length,
      archivedTools: tools.filter(t => t.status === 'archived').length,
      blockedTools: tools.filter(t => t.status === 'blocked').length,
      categories: Object.keys(byCategory).length,
      capabilities: Object.keys(byCapability).length,
      channels: Object.keys(byChannel).length,
      countries: Object.keys(byCountry).length,
      providers: Object.keys(byProvider).length,
      packages: Object.keys(byPackage).length,
      partnerReadyCount: tools.filter(t => t.partnerReady).length,
      whiteLabelReadyCount: tools.filter(t => t.whiteLabelReady).length,
      observableCount: tools.filter(t => t.observable).length,
      explainableCount: tools.filter(t => t.explainable).length,
      evolvableCount: tools.filter(t => t.evolvable).length,
      highRiskTools: highRiskCount,
      circularDependencies: cycles.length,
      brokenDependencies: broken.length,
      orphanTools: orphans.length,
      duplicateTools: duplicates.length
    },
    breakdown: {
      byCategory,
      byCapability,
      byStatus,
      byCertificationLevel,
      byRuntimeStatus,
      byChannel,
      byCountry,
      byProvider,
      byCompliance,
      byPackage,
      byRiskLevel
    },
    health: {
      status: cycles.length > 0 || broken.length > 0 ? 'warning' : 'healthy',
      brokenDependencies: broken.length,
      circularDependencies: cycles.length,
      orphanTools: orphans.length,
      duplicateTools: duplicates.length,
      runningExecutionOrder: running.map(n => n.id)
    },
    topCategories: Object.entries(byCategory)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10),
    dependencies: {
      graph: graph,
      circular: cycles
    },
    issues: {
      brokenDependencies: broken,
      orphanTools: orphans,
      duplicateTools: duplicates
    },
    auditSummary: {
      totalEntries: (registry.auditLog || []).length,
      lastEntry: registry.auditLog?.slice(-1)[0] || null
    }
  };
}

// ─── REPORTING ───

function statistics() {
  const registry = getRegistry();
  const tools = registry.tools;

  return {
    totalTools: tools.length,
    averageDependencies: tools.reduce((sum, t) => sum + t.dependencies.length, 0) / (tools.length || 1),
    averageDependents: tools.reduce((sum, t) => sum + (getDependents(t.id) || []).length, 0) / (tools.length || 1),
    runningCount: tools.filter(t => t.runtimeStatus === 'running').length,
    activeCount: tools.filter(t => t.status === 'active').length,
    certifiedCount: tools.filter(t => t.certified).length,
    highRiskCount: tools.filter(t => t.riskLevel === 'high' || t.riskLevel === 'critical').length,
    partnerReadyCount: tools.filter(t => t.partnerReady).length,
    whiteLabelReadyCount: tools.filter(t => t.whiteLabelReady).length
  };
}

function summary() {
  const dashboardData = dashboard();
  return {
    engine: ENGINE,
    engineVersion: ENGINE_VERSION,
    registryRevision: dashboardData.registryRevision,
    initialized: true,
    generatedAt: now(),
    total: dashboardData.summary.totalTools,
    active: dashboardData.summary.activeTools,
    running: dashboardData.summary.runningTools,
    certified: dashboardData.summary.certifiedTools,
    categories: dashboardData.summary.categories,
    capabilities: dashboardData.summary.capabilities,
    health: dashboardData.health.status,
    circularDependencies: dashboardData.health.circularDependencies,
    brokenDependencies: dashboardData.health.brokenDependencies,
    partnerReady: dashboardData.summary.partnerReadyCount,
    whiteLabelReady: dashboardData.summary.whiteLabelReadyCount,
    highRisk: dashboardData.summary.highRiskTools
  };
}

function health() {
  const dashboardData = dashboard();

  return {
    status: dashboardData.health.status,
    checks: {
      circularDependencies: dashboardData.health.circularDependencies === 0,
      brokenDependencies: dashboardData.health.brokenDependencies === 0,
      hasActiveTools: dashboardData.summary.activeTools > 0,
      hasRunningTools: dashboardData.summary.runningTools > 0,
      hasCertifiedTools: dashboardData.summary.certifiedTools > 0,
      partnerReady: dashboardData.summary.partnerReadyCount > 0,
      whiteLabelReady: dashboardData.summary.whiteLabelReadyCount > 0,
      observable: dashboardData.summary.observableCount > 0,
      explainable: dashboardData.summary.explainableCount > 0,
      evolvable: dashboardData.summary.evolvableCount > 0,
      noOrphans: dashboardData.health.orphanTools === 0,
      noDuplicates: dashboardData.health.duplicateTools === 0,
      noHighRisk: dashboardData.summary.highRiskTools === 0
    },
    details: {
      brokenDependencies: dashboardData.health.brokenDependencies,
      circularDependencies: dashboardData.health.circularDependencies,
      orphanTools: dashboardData.health.orphanTools,
      duplicateTools: dashboardData.health.duplicateTools,
      activeTools: dashboardData.summary.activeTools,
      runningTools: dashboardData.summary.runningTools,
      certifiedTools: dashboardData.summary.certifiedTools,
      highRiskTools: dashboardData.summary.highRiskTools
    }
  };
}

function report() {
  const dashboardData = dashboard();
  const graph = getGraph();
  const broken = findBrokenDependencies();
  const cycles = detectCircularDependencies();
  const orphans = findOrphanTools();
  const duplicates = findDuplicateTools();

  return {
    engine: ENGINE,
    engineVersion: ENGINE_VERSION,
    schemaVersion: dashboardData.schemaVersion,
    registryRevision: dashboardData.registryRevision,
    checksum: dashboardData.checksum,
    initialized: true,
    title: 'Secret Intelligence Tool Registry Report',
    generatedAt: now(),
    purpose: 'Canonical registry of executable tools available to TAI.',
    architecture: {
      aiFirst: true,
      eventDriven: true,
      providerNeutral: true,
      modular: true,
      pluginBased: true,
      observable: true,
      explainable: true,
      extensible: true,
      multiTenant: true,
      countryAware: true,
      complianceAware: true,
      partnerReady: true,
      whiteLabelReady: true
    },
    dashboard: dashboardData,
    dependencies: {
      graph: graph,
      circular: cycles
    },
    brokenDependencies: broken,
    orphanTools: orphans,
    duplicateTools: duplicates,
    certification: {
      certified: dashboardData.summary.certifiedTools,
      internal: dashboardData.summary.internalTools,
      experimental: dashboardData.summary.experimentalTools,
      community: dashboardData.summary.communityTools
    },
    statistics: statistics(),
    summary: summary(),
    health: health(),
    audit: {
      totalEntries: (dashboardData.auditSummary || {}).totalEntries || 0,
      lastEntry: (dashboardData.auditSummary || {}).lastEntry || null
    },
    recommendations: [
      'Register new tools as they become available',
      'Monitor dependency health using the dependency graph',
      'Resolve circular dependencies before deploying critical workflows',
      'Ensure all tools are observable and explainable',
      'Mark tools as partner-ready or white-label-ready where appropriate',
      'Resolve orphan tools by adding dependencies or removing them',
      'Resolve duplicate tools by merging or deprecating',
      'Review certified tools periodically to ensure they meet standards',
      'Monitor runtime status to ensure critical tools are running',
      'Review audit log for unauthorized changes',
      'Review high-risk tools and ensure proper controls are in place'
    ]
  };
}

function writeReport() {
  const reportData = report();
  writeJsonAtomic(REPORT_PATH, reportData);
  writeJsonAtomic(DASHBOARD_PATH, reportData.dashboard);
  return {
    success: true,
    reportPath: REPORT_PATH,
    dashboardPath: DASHBOARD_PATH,
    registryPath: REGISTRY_PATH,
    report: reportData
  };
}

// ─── INITIALIZATION ───

ensureDir();
const initialized = true;

// ─── EXPORTS ───

module.exports = {
  engine: ENGINE,
  version: ENGINE_VERSION,
  initialized: true,

  // CRUD
  normalizeTool,
  registerTool,
  updateTool,
  removeTool,
  getTool,
  listTools,
  toolExists,

  // Certification
  certifyTool,
  decertifyTool,
  isCertified,
  isCertificationLevel,
  listCertifiedTools,

  // Search (Index-based)
  findByCategory,
  findByCapability,
  findByPackage,
  findByChannel,
  findByProvider,
  findByCountry,
  findByCompliance,
  findByTag,
  findByStatus,
  findByCertificationLevel,
  findByRuntimeStatus,
  findByPermission,
  findByDependency,

  // Dependency Graph
  buildDependencyGraph,
  getDependencies,
  getDependents,
  detectCircularDependencies,
  resolveExecutionOrder,
  findBrokenDependencies,
  findOrphanTools,
  findDuplicateTools,

  // Discovery API
  discoverTools,
  discoverByTool,
  discoverByCapability,
  discoverByChannel,
  discoverByCountry,
  discoverByProvider,
  discoverByCompliance,

  // Registry Management
  exportRegistry,
  importRegistry,
  backupRegistry,
  restoreRegistry,
  getRegistryManifest,

  // Migration
  upgradeRegistry,
  migrateSchema,

  // Dashboard & Reporting
  dashboard,
  report,
  writeReport,

  // Statistics
  statistics,
  summary,
  health,

  // Validation
  validateTool,

  // Audit
  appendAuditLog
};
NODE

echo "✅ Engine file written"
echo

echo "=== WRITING README ==="

cat > "$ENGINE_DIR/README.md" << 'MD'
# W28 — Secret Intelligence Tool Registry Engine

The Tool Registry Engine is the canonical registry of executable tools available to TAI.

## What is a Tool?

A **tool** is an executable unit that capabilities, agents, workflows, products, and AI employees can invoke.

**Difference from other concepts:**
- **Capability** — What the system can do (declarative)
- **Tool** — How the system does it (executable)
- **Agent** — Who orchestrates tools (persona)
- **Package** — How tools are distributed (installable)

## Purpose

- Register and discover executable tools
- Track tool metadata (input/output schemas, dependencies)
- Manage certification levels (internal, certified, experimental, community)
- Integrate with W27 Capability Registry via capability references
- Provide audit trail for all changes
- Generate registry reports and dashboards

## Certification System

Tools can be certified to indicate trust level:

| Level | Purpose |
|-------|---------|
| **internal** | Core TAI tools (highest trust) |
| **certified** | Verified by TAI for production use |
| **experimental** | In development, use with caution |
| **community** | Community-contributed |
| **deprecated** | No longer recommended |

## Integration

This engine integrates with:
- W27 Capability Registry (via capability references)
- W17 Certification Engine (via certification metadata)
- W19 Observability Engine (via metrics delegation)
- W20 Evolution Engine (via versioning)
- W23 Simulation Lab (via simulation metadata)
- W24 Explainability Engine (via explainability metadata)

## Files

- `index.js` — Main engine implementation
- `README.md` — This file
- Tool registry stored at `docs/secret-intelligence/w28-tool-registry/tool-registry.json`

## Dashboard & Reports

| File | Purpose |
|------|---------|
| `tool-registry.json` | Canonical registry of all tools |
| `tool-dashboard.json` | Summary dashboard metrics |
| `tool-report.json` | Detailed architectural report |

## Public Exports

- CRUD: `registerTool`, `updateTool`, `removeTool`, `getTool`, `listTools`
- Certification: `certifyTool`, `decertifyTool`, `isCertified`, `listCertifiedTools`
- Search: `findByCategory`, `findByCapability`, `findByCertificationLevel`, etc.
- Dependency Graph: `buildDependencyGraph`, `getDependencies`, `detectCircularDependencies`
- Discovery: `discoverTools`, `discoverByTool`, `discoverByCapability`
- Registry Management: `exportRegistry`, `importRegistry`, `backupRegistry`, `restoreRegistry`
- Dashboard & Reports: `dashboard`, `report`, `writeReport`
- Statistics: `statistics`, `summary`, `health`

## Version

1.0.0
MD

echo "✅ README written"
echo

echo "=== WRITING TEST FILE ==="

cat > "$TEST_FILE" << 'NODE'
'use strict';

const assert = require('assert');
const registry = require('../src/services/taiCore/secretIntelligenceToolRegistryEngine');

(async () => {
  console.log('🧪 Testing W28 Tool Registry Engine...');

  // Test exports
  assert.strictEqual(registry.engine, 'secretIntelligenceToolRegistryEngine');
  assert.strictEqual(registry.version, '1.0.0');
  assert.strictEqual(registry.initialized, true);
  assert.strictEqual(typeof registry.registerTool, 'function');
  assert.strictEqual(typeof registry.getTool, 'function');
  assert.strictEqual(typeof registry.listTools, 'function');
  assert.strictEqual(typeof registry.updateTool, 'function');
  assert.strictEqual(typeof registry.removeTool, 'function');
  assert.strictEqual(typeof registry.certifyTool, 'function');
  assert.strictEqual(typeof registry.decertifyTool, 'function');
  assert.strictEqual(typeof registry.isCertified, 'function');
  assert.strictEqual(typeof registry.findByCategory, 'function');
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

  // Create test tool
  const testTool = await registry.registerTool({
    name: 'test-tool',
    title: 'Test Tool',
    description: 'A test tool for W28 validation',
    category: 'core',
    status: 'draft',
    tags: ['test', 'validation']
  }, 'test_runner');

  assert.strictEqual(testTool.success, true);
  assert.ok(testTool.tool.id);

  const retrieved = registry.getTool(testTool.tool.id);
  assert.strictEqual(retrieved.name, 'test-tool');
  assert.strictEqual(retrieved.status, 'draft');

  // Test certification
  const certified = await registry.certifyTool(testTool.tool.id, {
    certifiedBy: 'test_runner',
    certificationLevel: 'certified'
  });
  assert.strictEqual(certified.success, true);
  assert.strictEqual(certified.tool.certified, true);
  assert.strictEqual(certified.tool.certificationLevel, 'certified');

  const isCert = registry.isCertified(testTool.tool.id);
  assert.strictEqual(isCert, true);

  // Test decertification
  const decertified = await registry.decertifyTool(testTool.tool.id, 'test_revocation', 'test_runner');
  assert.strictEqual(decertified.success, true);
  assert.strictEqual(decertified.tool.certified, false);
  assert.strictEqual(decertified.tool.certificationLevel, 'internal');

  // Test update
  const updated = await registry.updateTool(testTool.tool.id, {
    status: 'active',
    runtimeStatus: 'running'
  }, 'test_runner');

  assert.strictEqual(updated.success, true);
  assert.strictEqual(updated.tool.status, 'active');
  assert.strictEqual(updated.tool.runtimeStatus, 'running');

  // Test search
  const byCategory = registry.findByCategory('core');
  assert.ok(byCategory.length >= 1);

  const byCertLevel = registry.findByCertificationLevel('internal');
  assert.ok(byCertLevel.length >= 1);

  // Test dependency graph
  const graph = registry.buildDependencyGraph();
  assert.ok(typeof graph === 'object');
  assert.ok(graph[testTool.tool.id]);

  // Test execution order
  const order = registry.resolveExecutionOrder();
  assert.ok(Array.isArray(order));

  // Test dashboard
  const dashboard = registry.dashboard();
  assert.strictEqual(dashboard.engine, 'secretIntelligenceToolRegistryEngine');
  assert.ok(dashboard.summary.totalTools >= 1);

  // Test health
  const health = registry.health();
  assert.ok(health.status === 'healthy' || health.status === 'warning');

  // Test statistics
  const stats = registry.statistics();
  assert.ok(stats.totalTools >= 1);

  // Test summary
  const summary = registry.summary();
  assert.ok(summary.total >= 1);

  // Test registry manifest
  const manifest = registry.getRegistryManifest();
  assert.strictEqual(manifest.engine, 'secretIntelligenceToolRegistryEngine');

  // Test export
  const exported = registry.exportRegistry();
  assert.strictEqual(exported.success, true);
  assert.ok(exported.data.tools);

  // Test backup
  const backup = registry.backupRegistry();
  assert.strictEqual(backup.success, true);
  assert.ok(backup.backupPath);

  // Clean up
  await registry.removeTool(testTool.tool.id, true, 'test_cleanup');
  const afterDelete = registry.getTool(testTool.tool.id);
  assert.strictEqual(afterDelete, null);

  console.log('✅ All W28 tests passed');
  process.exit(0);
})().catch((err) => {
  console.error('❌ Test failed:', err.message);
  console.error(err.stack);
  process.exit(1);
});
NODE

echo "✅ Test file written"
echo

echo "=== SEEDING STARTER TOOLS ==="
node - << 'NODE'
const registry = require('./src/services/taiCore/secretIntelligenceToolRegistryEngine');

const seeds = [
  {
    name: 'cv-builder',
    title: 'CV Builder Tool',
    description: 'Executable tool for building professional CVs from user data',
    category: 'product',
    status: 'active',
    runtimeStatus: 'running',
    capability: 'product:cv-generation',
    tags: ['cv', 'career', 'document'],
    channels: ['api', 'whatsapp', 'telegram', 'web'],
    partnerReady: true,
    whiteLabelReady: true,
    certified: true,
    certifiedBy: 'tai-os',
    certificationLevel: 'certified',
    executionMode: 'sync',
    executionType: 'function',
    timeoutMs: 60000,
    explanation: 'Generates professional CVs with multiple templates and formatting',
    reasoning: 'Core product for job seekers and professionals'
  },
  {
    name: 'pdf-generator',
    title: 'PDF Generator Tool',
    description: 'Generates PDF documents from templates and data',
    category: 'core',
    status: 'active',
    runtimeStatus: 'running',
    capability: 'core:pdf-generation',
    tags: ['pdf', 'document', 'renderer'],
    channels: ['api'],
    partnerReady: true,
    whiteLabelReady: true,
    certified: true,
    certifiedBy: 'tai-os',
    certificationLevel: 'certified',
    executionMode: 'async',
    executionType: 'function',
    timeoutMs: 30000,
    explanation: 'Renders HTML templates to PDF with watermark support',
    reasoning: 'Core rendering capability for document generation'
  },
  {
    name: 'receipt-renderer',
    title: 'Receipt Renderer Tool',
    description: 'Renders professional receipts from transaction data',
    category: 'product',
    status: 'active',
    runtimeStatus: 'running',
    capability: 'product:receipt-generation',
    tags: ['receipt', 'finance', 'document'],
    channels: ['api', 'whatsapp', 'telegram', 'web'],
    partnerReady: true,
    whiteLabelReady: true,
    certified: true,
    certifiedBy: 'tai-os',
    certificationLevel: 'certified',
    executionMode: 'sync',
    executionType: 'function',
    timeoutMs: 15000,
    explanation: 'Generates professional receipts from transaction data',
    reasoning: 'Essential for merchants and service providers'
  },
  {
    name: 'invoice-renderer',
    title: 'Invoice Renderer Tool',
    description: 'Renders professional invoices with payment links',
    category: 'product',
    status: 'active',
    runtimeStatus: 'running',
    capability: 'product:invoice-generation',
    tags: ['invoice', 'finance', 'document'],
    channels: ['api', 'whatsapp', 'telegram', 'web'],
    partnerReady: true,
    whiteLabelReady: true,
    certified: true,
    certifiedBy: 'tai-os',
    certificationLevel: 'certified',
    executionMode: 'sync',
    executionType: 'function',
    timeoutMs: 15000,
    explanation: 'Generates professional invoices with payment integration',
    reasoning: 'Essential for businesses and freelancers'
  },
  {
    name: 'qr-generator',
    title: 'QR Code Generator Tool',
    description: 'Generates QR codes with customizable design and tracking',
    category: 'product',
    status: 'active',
    runtimeStatus: 'running',
    capability: 'product:qr-generation',
    tags: ['qr', 'marketing', 'tracking'],
    channels: ['api', 'whatsapp', 'web'],
    partnerReady: true,
    whiteLabelReady: true,
    certified: true,
    certifiedBy: 'tai-os',
    certificationLevel: 'certified',
    executionMode: 'sync',
    executionType: 'function',
    timeoutMs: 10000,
    explanation: 'Creates QR codes with customizable colors, logos, and tracking',
    reasoning: 'Marketing intelligence for QR campaigns'
  },
  {
    name: 'identity-resolver',
    title: 'Identity Resolver Tool',
    description: 'Resolves user identities across channels and sessions',
    category: 'core',
    status: 'active',
    runtimeStatus: 'running',
    capability: 'core:identity-resolution',
    tags: ['identity', 'security', 'core'],
    channels: ['api'],
    partnerReady: true,
    whiteLabelReady: true,
    certified: true,
    certifiedBy: 'tai-os',
    certificationLevel: 'certified',
    executionMode: 'sync',
    executionType: 'function',
    timeoutMs: 5000,
    explanation: 'Unifies user identity across all channels',
    reasoning: 'Foundational for multi-channel user experiences'
  },
  {
    name: 'payment-verifier',
    title: 'Payment Verifier Tool',
    description: 'Verifies payment status and processes refunds',
    category: 'core',
    status: 'active',
    runtimeStatus: 'running',
    capability: 'core:payment-verification',
    tags: ['payment', 'finance', 'verification'],
    channels: ['api'],
    partnerReady: true,
    whiteLabelReady: true,
    certified: true,
    certifiedBy: 'tai-os',
    certificationLevel: 'certified',
    executionMode: 'async',
    executionType: 'api',
    timeoutMs: 30000,
    riskLevel: 'high',
    dataSensitivity: 'restricted',
    explanation: 'Verifies payment status and processes payment operations',
    reasoning: 'Essential for payment processing and financial operations'
  },
  {
    name: 'whatsapp-sender',
    title: 'WhatsApp Sender Tool',
    description: 'Sends messages via WhatsApp Business API',
    category: 'communication',
    status: 'active',
    runtimeStatus: 'running',
    capability: 'core:whatsapp-sender',
    tags: ['whatsapp', 'messaging', 'communication'],
    channels: ['api'],
    partnerReady: true,
    whiteLabelReady: true,
    certified: true,
    certifiedBy: 'tai-os',
    certificationLevel: 'certified',
    executionMode: 'async',
    executionType: 'api',
    timeoutMs: 30000,
    explanation: 'Sends messages, images, documents, and interactive messages via WhatsApp',
    reasoning: 'Primary communication channel for TAI'
  },
  {
    name: 'telegram-sender',
    title: 'Telegram Sender Tool',
    description: 'Sends messages via Telegram Bot API',
    category: 'communication',
    status: 'active',
    runtimeStatus: 'running',
    capability: 'core:telegram-sender',
    tags: ['telegram', 'messaging', 'communication'],
    channels: ['api'],
    partnerReady: true,
    whiteLabelReady: true,
    certified: true,
    certifiedBy: 'tai-os',
    certificationLevel: 'certified',
    executionMode: 'async',
    executionType: 'api',
    timeoutMs: 15000,
    explanation: 'Sends messages, documents, and media via Telegram',
    reasoning: 'Secondary communication channel for TAI'
  },
  {
    name: 'report-generator',
    title: 'Report Generator Tool',
    description: 'Generates reports in multiple formats (PDF, Excel, CSV, PNG)',
    category: 'analytics',
    status: 'active',
    runtimeStatus: 'running',
    capability: 'core:report-generation',
    tags: ['report', 'analytics', 'export'],
    channels: ['api', 'whatsapp', 'web'],
    partnerReady: true,
    whiteLabelReady: true,
    certified: true,
    certifiedBy: 'tai-os',
    certificationLevel: 'certified',
    executionMode: 'async',
    executionType: 'function',
    timeoutMs: 60000,
    explanation: 'Generates reports from data in multiple export formats',
    reasoning: 'Core reporting capability for TAI'
  },
  {
    name: 'workflow-runner',
    title: 'Workflow Runner Tool',
    description: 'Executes multi-step workflows across capabilities',
    category: 'workflow',
    status: 'active',
    runtimeStatus: 'running',
    capability: 'workflow:workflow-orchestration',
    tags: ['workflow', 'automation', 'orchestration'],
    channels: ['api'],
    partnerReady: true,
    whiteLabelReady: true,
    certified: true,
    certifiedBy: 'tai-os',
    certificationLevel: 'certified',
    executionMode: 'async',
    executionType: 'workflow',
    timeoutMs: 300000,
    explanation: 'Orchestrates multi-step workflows across multiple capabilities',
    reasoning: 'Core orchestration layer for AI products'
  }
];

let registered = 0;
for (const seed of seeds) {
  try {
    const result = registry.registerTool(seed, 'seed_initializer');
    if (result.success) registered++;
  } catch (err) {
    console.warn('Seed failed:', seed.name, err.message);
  }
}
console.log('✅ Seeded ' + registered + ' starter tools');
const manifest = registry.getRegistryManifest();
console.log('Total tools: ' + manifest.totalTools);
NODE

echo "✅ Starter tools seeded"
echo

echo "=== WRITING REPORTS ==="
node - << 'NODE'
const registry = require('./src/services/taiCore/secretIntelligenceToolRegistryEngine');

console.log('Writing reports...');
const result = registry.writeReport();
console.log('Report written: ' + result.reportPath);
console.log('Dashboard written: ' + result.dashboardPath);
console.log('Registry: ' + result.registryPath);
NODE

echo "✅ Reports written"
echo

echo "=== PATCHING taiCore INDEX ==="
node - << 'NODE'
const fs = require('fs');

const file = 'src/services/taiCore/index.js';
let src = fs.readFileSync(file, 'utf8');

const requireLine = "const secretToolRegistry = require('./secretIntelligenceToolRegistryEngine');\n";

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

// Check if secretToolRegistry is already exported in module.exports
// Use a proper lexical scanner to handle nested objects
function parseModuleExports(content) {
  const startIdx = content.indexOf('module.exports = {');
  if (startIdx === -1) return null;

  let braceCount = 0;
  let endIdx = -1;
  let inString = false;
  let inTemplate = false;
  let inComment = false;
  let inRegex = false;
  let escapeNext = false;

  for (let i = startIdx + 'module.exports = {'.length; i < content.length; i++) {
    const char = content[i];
    const prevChar = i > 0 ? content[i - 1] : '';

    // Skip comments
    if (!inString && !inTemplate && !inRegex) {
      if (char === '/' && content[i + 1] === '/') {
        inComment = true;
        continue;
      }
      if (char === '/' && content[i + 1] === '*') {
        inComment = true;
        continue;
      }
      if (char === '\n' && inComment) {
        inComment = false;
        continue;
      }
      if (char === '*' && content[i + 1] === '/' && inComment) {
        inComment = false;
        i++;
        continue;
      }
    }

    if (inComment) continue;

    // Handle strings
    if (!inTemplate && !inRegex && !escapeNext && (char === '"' || char === "'")) {
      inString = !inString;
      continue;
    }

    // Handle template literals
    if (!inString && !inRegex && !escapeNext && char === '`') {
      inTemplate = !inTemplate;
      continue;
    }

    // Handle regex
    if (!inString && !inTemplate && !escapeNext && char === '/' && prevChar !== '\\' && !/\w/.test(prevChar)) {
      inRegex = !inRegex;
      continue;
    }

    if (escapeNext) {
      escapeNext = false;
      continue;
    }

    if (char === '\\') {
      escapeNext = true;
      continue;
    }

    if (!inString && !inTemplate && !inRegex) {
      if (char === '{') braceCount++;
      if (char === '}') {
        braceCount--;
        if (braceCount === 0) {
          endIdx = i;
          break;
        }
      }
    }
  }

  if (endIdx === -1) return null;

  const exportBlock = content.substring(startIdx + 'module.exports = {'.length, endIdx);
  return { exportBlock, startIdx, endIdx };
}

const parsed = parseModuleExports(src);

if (parsed) {
  const { exportBlock, startIdx, endIdx } = parsed;
  if (!exportBlock.includes('secretToolRegistry')) {
    const newBlock = `  secretToolRegistry,${exportBlock}`;
    src = src.substring(0, startIdx + 'module.exports = {'.length) + newBlock + src.substring(endIdx + 1);
    console.log('✅ Added secretToolRegistry to module.exports');
  } else {
    console.log('✅ secretToolRegistry already exported');
  }
} else {
  console.log('⚠️ Could not find module.exports block, checking for alternative...');
  if (!src.includes('secretToolRegistry')) {
    src = src.replace(/module\.exports\s*=\s*{/, 'module.exports = {\n  secretToolRegistry,');
    console.log('✅ Added secretToolRegistry via fallback');
  }
}

fs.writeFileSync(file, src);
console.log('✅ taiCore/index.js patched');
NODE

echo "✅ Index patched"
echo

echo "=== RUNNING TESTS ==="
node "$TEST_FILE"
echo

echo "=== FINAL VERIFICATION ==="

echo "🔍 Checking engine directory..."
if [ -d "$ENGINE_DIR" ] && [ -f "$ENGINE_DIR/index.js" ] && [ -f "$ENGINE_DIR/README.md" ]; then
  echo "✅ Engine directory exists with index.js and README.md"
else
  echo "❌ Engine directory incomplete"
  exit 1
fi

echo "🔍 Checking report files..."
if [ -f "$DOC_DIR/tool-registry.json" ]; then
  echo "✅ Registry exists"
else
  echo "❌ Registry missing"
  exit 1
fi

if [ -f "$DOC_DIR/tool-dashboard.json" ]; then
  echo "✅ Dashboard exists"
else
  echo "❌ Dashboard missing"
  exit 1
fi

if [ -f "$DOC_DIR/tool-report.json" ]; then
  echo "✅ Report exists"
else
  echo "❌ Report missing"
  exit 1
fi

echo "🔍 Checking test file..."
if [ -f "$TEST_FILE" ]; then
  echo "✅ Test file exists"
else
  echo "❌ Test file missing"
  exit 1
fi

echo "🔍 Checking index registration..."
if grep -q "secretToolRegistry" "$CORE_INDEX"; then
  echo "✅ W28 export present in taiCore/index.js"
else
  echo "❌ W28 export missing"
  exit 1
fi

echo
echo "=== STATUS ==="
git status --short

echo
echo "========== W28 INSTALL COMPLETE =========="
echo "Review files, then commit only W28 files:"
echo
echo "git add \\"
echo "  $ENGINE_DIR \\"
echo "  $DOC_DIR \\"
echo "  $TEST_FILE \\"
echo "  $CORE_INDEX \\"
echo "  $INSTALLER_FILE"
echo
echo "git commit -m \"feat(tai-core): add secret intelligence tool registry engine\""
echo "git tag -f secret-intelligence-w28-tool-registry-engine-v1"
echo
echo "========== ROLLBACK =========="
echo "If something fails, restore from: $BACKUP_DIR"
echo "  cp $BACKUP_DIR/index.backup.js $CORE_INDEX"
echo "  rm -rf $ENGINE_DIR && cp -r $BACKUP_DIR/engine_backup $ENGINE_DIR"
echo "  rm -rf $DOC_DIR && cp -r $BACKUP_DIR/docs_backup $DOC_DIR"
echo
echo "✅ W28 installation complete."
