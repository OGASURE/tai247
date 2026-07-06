#!/usr/bin/env bash
set -euo pipefail

cd ~/tai247

echo "========== W27 SECRET INTELLIGENCE CAPABILITY REGISTRY ENGINE INSTALLER =========="
echo

BACKUP_DIR="backups/w27-$(date +%Y%m%d_%H%M%S)"
mkdir -p "$BACKUP_DIR"

ENGINE_DIR="src/services/taiCore/secretIntelligenceCapabilityRegistryEngine"
DOC_DIR="docs/secret-intelligence/w27-capability-registry"
TEST_FILE="tests/secret-intelligence-capability-registry-engine.test.js"
INSTALLER_FILE="scripts/installers/36gf2w27_secret_intelligence_capability_registry_engine.sh"
CORE_INDEX="src/services/taiCore/index.js"

ROLLBACK_TRIGGERED=false

rollback() {
  if [ "$ROLLBACK_TRIGGERED" = true ]; then
    return
  fi
  ROLLBACK_TRIGGERED=true
  echo
  echo "⚠️  INSTALLATION FAILED — Rolling back..."

  if [ -f "$BACKUP_DIR/index.backup.js" ]; then
    cp "$BACKUP_DIR/index.backup.js" "$CORE_INDEX"
    echo "✅ Restored $CORE_INDEX"
  fi

  if [ -d "$BACKUP_DIR/engine_backup" ]; then
    rm -rf "$ENGINE_DIR"
    cp -r "$BACKUP_DIR/engine_backup" "$ENGINE_DIR"
    echo "✅ Restored $ENGINE_DIR"
  fi

  if [ -d "$BACKUP_DIR/docs_backup" ]; then
    rm -rf "$DOC_DIR"
    cp -r "$BACKUP_DIR/docs_backup" "$DOC_DIR"
    echo "✅ Restored $DOC_DIR"
  fi

  echo "✅ Rollback complete"
  exit 1
}

trap rollback ERR

echo "=== SAFETY CHECKS ==="

if [ -d "$ENGINE_DIR" ]; then
  echo "⚠️  $ENGINE_DIR already exists. Backing up to $BACKUP_DIR/engine_backup"
  cp -r "$ENGINE_DIR" "$BACKUP_DIR/engine_backup"
fi

if [ -d "$DOC_DIR" ]; then
  echo "⚠️  $DOC_DIR already exists. Backing up to $BACKUP_DIR/docs_backup"
  cp -r "$DOC_DIR" "$BACKUP_DIR/docs_backup"
fi

if [ -f "$CORE_INDEX" ]; then
  cp "$CORE_INDEX" "$BACKUP_DIR/index.backup.js"
  echo "✅ Backed up $CORE_INDEX"
fi

echo "OK: W27 target backed up"
echo

echo "=== CREATING DIRECTORIES ==="
mkdir -p "$ENGINE_DIR" "$DOC_DIR" tests scripts/installers
echo

echo "=== WRITING ENGINE FILE ==="

cat > "$ENGINE_DIR/index.js" << 'NODE'
// src/services/taiCore/secretIntelligenceCapabilityRegistryEngine/index.js

'use strict';

const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');

const ENGINE = 'secretIntelligenceCapabilityRegistryEngine';
const ENGINE_VERSION = '1.0.0';
const SCHEMA_VERSION = '1.0.0';

const DOC_ROOT = path.resolve(process.cwd(), 'docs/secret-intelligence/w27-capability-registry');
const REGISTRY_PATH = path.join(DOC_ROOT, 'capability-registry.json');
const DASHBOARD_PATH = path.join(DOC_ROOT, 'capability-dashboard.json');
const REPORT_PATH = path.join(DOC_ROOT, 'capability-report.json');

const CAPABILITY_STATUSES = Object.freeze([
  'draft',
  'review',
  'certified',
  'active',
  'deprecated',
  'archived',
  'blocked'
]);

const RUNTIME_STATUSES = Object.freeze([
  'running',
  'stopped',
  'maintenance',
  'paused'
]);

const CAPABILITY_CATEGORIES = Object.freeze([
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
  'compliance'
]);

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

function writeJson(filePath, data) {
  ensureDir();
  const backupPath = filePath + '.backup';
  if (fs.existsSync(filePath)) {
    fs.copyFileSync(filePath, backupPath);
  }
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
  return filePath;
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

function generateId() {
  return `cap_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

// ─── AUDIT ───

function appendAuditLog(registry, event, capabilityId, actor, details = {}) {
  if (!registry.auditLog) registry.auditLog = [];
  registry.auditLog.push({
    id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    event,
    capabilityId,
    actor: actor || 'system',
    details,
    timestamp: now()
  });
  // Keep audit log manageable
  if (registry.auditLog.length > 10000) {
    registry.auditLog = registry.auditLog.slice(-5000);
  }
  return registry;
}

// ─── CREATE CAPABILITY ───

function createCapability(input = {}) {
  const id = input.id || generateId();

  const category = safeSlug(input.category || 'core');
  if (!CAPABILITY_CATEGORIES.includes(category)) {
    throw new Error(`Unsupported capability category: ${category}`);
  }

  const status = safeSlug(input.status || 'draft');
  if (!CAPABILITY_STATUSES.includes(status)) {
    throw new Error(`Unsupported capability status: ${status}`);
  }

  const runtimeStatus = safeSlug(input.runtimeStatus || 'running');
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
    runtimeStatus,
    package: normalizeString(input.package || ''),
    engine: normalizeString(input.engine || 'tai-os'),
    owner: normalizeString(input.owner || 'tai-os'),

    // Certification (W17)
    certified: normalizeBoolean(input.certified, false),
    certifiedAt: input.certifiedAt || null,
    certifiedBy: input.certifiedBy || null,
    certificateId: input.certificateId || null,
    certificateVersion: input.certificateVersion || null,
    certificateHash: input.certificateHash || null,
    certificateIssuedAt: input.certificateIssuedAt || null,
    certificateExpiresAt: input.certificateExpiresAt || null,

    // Dependencies
    dependencies: normalizeArray(input.dependencies),
    dependents: normalizeArray(input.dependents),

    // Channels & Providers
    channels: normalizeArray(input.channels || ['whatsapp', 'telegram', 'web']),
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
    replacementCapability: input.replacementCapability || null,

    // Knowledge Graph (W22)
    parents: normalizeArray(input.parents || []),
    children: normalizeArray(input.children || []),
    relatedCapabilities: normalizeArray(input.relatedCapabilities || []),
    semanticLinks: input.semanticLinks && typeof input.semanticLinks === 'object' ? input.semanticLinks : {},

    // Simulation (W23) — delegated
    supportsSimulation: normalizeBoolean(input.supportsSimulation, false),
    supportsDryRun: normalizeBoolean(input.supportsDryRun, false),
    simulationEngine: input.simulationEngine || 'secretSimulationLab',
    simulationProfile: input.simulationProfile || 'default',
    impactAssessment: input.impactAssessment && typeof input.impactAssessment === 'object' ? input.impactAssessment : {},

    createdAt,
    updatedAt: now()
  };
}

// ─── VALIDATION ───

function validateCapability(capability) {
  const errors = [];

  if (!capability.id) errors.push('Missing id');
  if (!capability.name) errors.push('Missing name');
  if (!capability.category) errors.push('Missing category');
  if (!CAPABILITY_CATEGORIES.includes(capability.category)) {
    errors.push(`Invalid category: ${capability.category}`);
  }
  if (!CAPABILITY_STATUSES.includes(capability.status)) {
    errors.push(`Invalid status: ${capability.status}`);
  }
  if (!RUNTIME_STATUSES.includes(capability.runtimeStatus)) {
    errors.push(`Invalid runtime status: ${capability.runtimeStatus}`);
  }
  if (!capability.providerNeutral) errors.push('Must be provider neutral');
  if (!capability.identityFirst) errors.push('Must be identity first');
  if (!capability.eventDriven) errors.push('Must be event driven');
  if (!capability.channelAgnostic) errors.push('Must be channel agnostic');
  if (!capability.partnerReady) errors.push('Must be partner ready');
  if (!capability.whiteLabelReady) errors.push('Must be white label ready');
  if (!capability.observable) errors.push('Must be observable');
  if (!capability.explainable) errors.push('Must be explainable');
  if (!capability.evolvable) errors.push('Must be evolvable');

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
  if (raw && Array.isArray(raw.capabilities)) {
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
    initialized: true,
    capabilities: [],
    auditLog: [],
    indexes: {
      byId: {},
      byCategory: {},
      byPackage: {},
      byStatus: {},
      byRuntimeStatus: {},
      byCountry: {},
      byChannel: {},
      byProvider: {},
      byCompliance: {},
      byTag: {},
      byDependency: {},
      byParent: {},
      byChild: {}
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
  registryCache = registry;
  dirty = false;
  graphDirty = true;
  writeJson(REGISTRY_PATH, registry);
  return registry;
}

function rebuildIndexes(registry) {
  const indexes = {
    byId: {},
    byCategory: {},
    byPackage: {},
    byStatus: {},
    byRuntimeStatus: {},
    byCountry: {},
    byChannel: {},
    byProvider: {},
    byCompliance: {},
    byTag: {},
    byDependency: {},
    byParent: {},
    byChild: {}
  };

  for (const cap of registry.capabilities) {
    indexes.byId[cap.id] = cap;

    if (!indexes.byCategory[cap.category]) indexes.byCategory[cap.category] = [];
    indexes.byCategory[cap.category].push(cap.id);

    if (cap.package) {
      if (!indexes.byPackage[cap.package]) indexes.byPackage[cap.package] = [];
      indexes.byPackage[cap.package].push(cap.id);
    }

    if (!indexes.byStatus[cap.status]) indexes.byStatus[cap.status] = [];
    indexes.byStatus[cap.status].push(cap.id);

    if (!indexes.byRuntimeStatus[cap.runtimeStatus]) indexes.byRuntimeStatus[cap.runtimeStatus] = [];
    indexes.byRuntimeStatus[cap.runtimeStatus].push(cap.id);

    for (const country of cap.countries) {
      if (!indexes.byCountry[country]) indexes.byCountry[country] = [];
      indexes.byCountry[country].push(cap.id);
    }

    for (const channel of cap.channels) {
      if (!indexes.byChannel[channel]) indexes.byChannel[channel] = [];
      indexes.byChannel[channel].push(cap.id);
    }

    for (const provider of cap.providers) {
      if (!indexes.byProvider[provider]) indexes.byProvider[provider] = [];
      indexes.byProvider[provider].push(cap.id);
    }

    for (const compliance of cap.compliance) {
      if (!indexes.byCompliance[compliance]) indexes.byCompliance[compliance] = [];
      indexes.byCompliance[compliance].push(cap.id);
    }

    for (const tag of cap.tags) {
      if (!indexes.byTag[tag]) indexes.byTag[tag] = [];
      indexes.byTag[tag].push(cap.id);
    }

    for (const dep of cap.dependencies) {
      if (!indexes.byDependency[dep]) indexes.byDependency[dep] = [];
      indexes.byDependency[dep].push(cap.id);
    }

    for (const parent of cap.parents) {
      if (!indexes.byParent[parent]) indexes.byParent[parent] = [];
      indexes.byParent[parent].push(cap.id);
    }

    for (const child of cap.children) {
      if (!indexes.byChild[child]) indexes.byChild[child] = [];
      indexes.byChild[child].push(cap.id);
    }
  }

  registry.indexes = indexes;
  graphDirty = true;
  return registry;
}

// ─── CRUD OPERATIONS ───

function getCapability(id) {
  const registry = getRegistry();
  return registry.indexes?.byId?.[id] || null;
}

function capabilityExists(id) {
  return getCapability(id) !== null;
}

function registerCapability(input = {}, actor = 'system') {
  const capability = createCapability(input);
  const validation = validateCapability(capability);
  if (!validation.valid) {
    throw new Error(`Invalid capability: ${validation.errors.join(', ')}`);
  }

  const registry = getRegistry();
  const existingIndex = registry.capabilities.findIndex(cap => cap.id === capability.id);

  if (existingIndex >= 0) {
    const existing = registry.capabilities[existingIndex];
    registry.capabilities[existingIndex] = {
      ...existing,
      ...capability,
      createdAt: existing.createdAt || capability.createdAt,
      updatedAt: now()
    };
    appendAuditLog(registry, 'capability.updated', capability.id, actor, { previous: existing, current: capability });
  } else {
    registry.capabilities.push(capability);
    appendAuditLog(registry, 'capability.registered', capability.id, actor, { capability });
  }

  rebuildIndexes(registry);
  writeRegistry(registry);

  return {
    success: true,
    action: existingIndex >= 0 ? 'updated' : 'registered',
    capability: getCapability(capability.id)
  };
}

function updateCapability(id, updates = {}, actor = 'system') {
  const existing = getCapability(id);
  if (!existing) {
    return { success: false, reason: 'CAPABILITY_NOT_FOUND', id };
  }

  const updated = {
    ...existing,
    ...updates,
    id: existing.id,
    updatedAt: now()
  };

  if (updates.name) updated.name = normalizeString(updates.name);
  if (updates.title) updated.title = normalizeString(updates.title);
  if (updates.description) updated.description = normalizeString(updates.description);
  if (updates.version) updated.version = normalizeString(updates.version);
  if (updates.category) {
    const category = safeSlug(updates.category);
    if (!CAPABILITY_CATEGORIES.includes(category)) {
      throw new Error(`Unsupported category: ${category}`);
    }
    updated.category = category;
  }
  if (updates.status) {
    const status = safeSlug(updates.status);
    if (!CAPABILITY_STATUSES.includes(status)) {
      throw new Error(`Unsupported status: ${status}`);
    }
    updated.status = status;
  }
  if (updates.runtimeStatus) {
    const runtimeStatus = safeSlug(updates.runtimeStatus);
    if (!RUNTIME_STATUSES.includes(runtimeStatus)) {
      throw new Error(`Unsupported runtime status: ${runtimeStatus}`);
    }
    updated.runtimeStatus = runtimeStatus;
  }
  if (updates.dependencies) updated.dependencies = normalizeArray(updates.dependencies);
  if (updates.dependents) updated.dependents = normalizeArray(updates.dependents);
  if (updates.channels) updated.channels = normalizeArray(updates.channels);
  if (updates.providers) updated.providers = normalizeArray(updates.providers);
  if (updates.countries) updated.countries = normalizeArray(updates.countries);
  if (updates.compliance) updated.compliance = normalizeArray(updates.compliance);
  if (updates.tags) updated.tags = normalizeArray(updates.tags);
  if (updates.metadata) updated.metadata = updates.metadata;
  if (updates.package) updated.package = normalizeString(updates.package);
  if (updates.engine) updated.engine = normalizeString(updates.engine);
  if (updates.owner) updated.owner = normalizeString(updates.owner);

  // Certification updates
  if (updates.certified !== undefined) updated.certified = normalizeBoolean(updates.certified);
  if (updates.certifiedAt) updated.certifiedAt = updates.certifiedAt;
  if (updates.certifiedBy) updated.certifiedBy = updates.certifiedBy;
  if (updates.certificateId) updated.certificateId = updates.certificateId;
  if (updates.certificateVersion) updated.certificateVersion = updates.certificateVersion;
  if (updates.certificateHash) updated.certificateHash = updates.certificateHash;
  if (updates.certificateIssuedAt) updated.certificateIssuedAt = updates.certificateIssuedAt;
  if (updates.certificateExpiresAt) updated.certificateExpiresAt = updates.certificateExpiresAt;

  // Observability updates
  if (updates.metrics) updated.metrics = updates.metrics;
  if (updates.events) updated.events = normalizeArray(updates.events);

  // Explainability updates
  if (updates.explanation) updated.explanation = normalizeString(updates.explanation);
  if (updates.reasoning) updated.reasoning = normalizeString(updates.reasoning);
  if (updates.decisionTrace) updated.decisionTrace = updates.decisionTrace;

  // Evolution updates
  if (updates.previousVersions) updated.previousVersions = updates.previousVersions;
  if (updates.migrationHistory) updated.migrationHistory = updates.migrationHistory;
  if (updates.deprecatedSince) updated.deprecatedSince = updates.deprecatedSince;
  if (updates.replacementCapability) updated.replacementCapability = updates.replacementCapability;

  // Knowledge Graph updates
  if (updates.parents) updated.parents = normalizeArray(updates.parents);
  if (updates.children) updated.children = normalizeArray(updates.children);
  if (updates.relatedCapabilities) updated.relatedCapabilities = normalizeArray(updates.relatedCapabilities);
  if (updates.semanticLinks) updated.semanticLinks = updates.semanticLinks;

  // Simulation updates
  if (updates.supportsSimulation !== undefined) updated.supportsSimulation = normalizeBoolean(updates.supportsSimulation);
  if (updates.supportsDryRun !== undefined) updated.supportsDryRun = normalizeBoolean(updates.supportsDryRun);
  if (updates.simulationEngine) updated.simulationEngine = normalizeString(updates.simulationEngine);
  if (updates.simulationProfile) updated.simulationProfile = normalizeString(updates.simulationProfile);
  if (updates.impactAssessment) updated.impactAssessment = updates.impactAssessment;

  const validation = validateCapability(updated);
  if (!validation.valid) {
    throw new Error(`Invalid capability: ${validation.errors.join(', ')}`);
  }

  const registry = getRegistry();
  const index = registry.capabilities.findIndex(cap => cap.id === id);
  if (index >= 0) {
    registry.capabilities[index] = updated;
  }

  appendAuditLog(registry, 'capability.updated', id, actor, { updates, previous: existing, current: updated });
  rebuildIndexes(registry);
  writeRegistry(registry);

  return {
    success: true,
    action: 'updated',
    capability: getCapability(id)
  };
}

function removeCapability(id, permanent = false, actor = 'system') {
  const existing = getCapability(id);
  if (!existing) {
    return { success: false, reason: 'CAPABILITY_NOT_FOUND', id };
  }

  const registry = getRegistry();

  if (permanent) {
    registry.capabilities = registry.capabilities.filter(cap => cap.id !== id);
    appendAuditLog(registry, 'capability.permanently_removed', id, actor, { capability: existing });
  } else {
    const index = registry.capabilities.findIndex(cap => cap.id === id);
    if (index >= 0) {
      registry.capabilities[index].status = 'archived';
      registry.capabilities[index].updatedAt = now();
      appendAuditLog(registry, 'capability.archived', id, actor, { capability: registry.capabilities[index] });
    }
  }

  rebuildIndexes(registry);
  writeRegistry(registry);

  return {
    success: true,
    action: permanent ? 'permanently_removed' : 'archived',
    id
  };
}

function listCapabilities(filter = {}) {
  const registry = getRegistry();
  let capabilities = registry.capabilities.slice();

  if (filter.category) {
    const category = safeSlug(filter.category);
    capabilities = capabilities.filter(cap => cap.category === category);
  }
  if (filter.status) {
    const status = safeSlug(filter.status);
    capabilities = capabilities.filter(cap => cap.status === status);
  }
  if (filter.runtimeStatus) {
    const runtimeStatus = safeSlug(filter.runtimeStatus);
    capabilities = capabilities.filter(cap => cap.runtimeStatus === runtimeStatus);
  }
  if (filter.package) {
    const pkg = safeSlug(filter.package);
    capabilities = capabilities.filter(cap => cap.package === pkg);
  }
  if (filter.country) {
    const country = safeSlug(filter.country);
    capabilities = capabilities.filter(cap => cap.countries.includes(country));
  }
  if (filter.channel) {
    const channel = safeSlug(filter.channel);
    capabilities = capabilities.filter(cap => cap.channels.includes(channel));
  }
  if (filter.provider) {
    const provider = safeSlug(filter.provider);
    capabilities = capabilities.filter(cap => cap.providers.includes(provider));
  }
  if (filter.compliance) {
    const compliance = safeSlug(filter.compliance);
    capabilities = capabilities.filter(cap => cap.compliance.includes(compliance));
  }
  if (filter.tag) {
    const tag = safeSlug(filter.tag);
    capabilities = capabilities.filter(cap => cap.tags.includes(tag));
  }
  if (filter.parent) {
    const parent = safeSlug(filter.parent);
    capabilities = capabilities.filter(cap => cap.parents.includes(parent));
  }
  if (filter.child) {
    const child = safeSlug(filter.child);
    capabilities = capabilities.filter(cap => cap.children.includes(child));
  }

  return capabilities.sort((a, b) => a.id.localeCompare(b.id));
}

// ─── SEARCH FUNCTIONS (Using Indexes) ───

function findByCategory(category) {
  const registry = getRegistry();
  const ids = registry.indexes?.byCategory?.[safeSlug(category)] || [];
  return ids.map(id => registry.indexes.byId[id]).filter(Boolean);
}

function findByTag(tag) {
  const registry = getRegistry();
  const ids = registry.indexes?.byTag?.[safeSlug(tag)] || [];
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

function findByPackage(pkg) {
  const registry = getRegistry();
  const ids = registry.indexes?.byPackage?.[safeSlug(pkg)] || [];
  return ids.map(id => registry.indexes.byId[id]).filter(Boolean);
}

function findByStatus(status) {
  const registry = getRegistry();
  const ids = registry.indexes?.byStatus?.[safeSlug(status)] || [];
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

  for (const cap of registry.capabilities) {
    graph[cap.id] = {
      id: cap.id,
      name: cap.name,
      category: cap.category,
      status: cap.status,
      runtimeStatus: cap.runtimeStatus,
      dependencies: cap.dependencies.slice(),
      dependents: cap.dependents.slice(),
      depth: 0,
      parents: cap.parents.slice(),
      children: cap.children.slice()
    };
  }

  // Build dependents from dependencies
  for (const cap of registry.capabilities) {
    for (const dep of cap.dependencies) {
      if (graph[dep]) {
        if (!graph[dep].dependents.includes(cap.id)) {
          graph[dep].dependents.push(cap.id);
        }
      }
    }
  }

  // Build children from parents
  for (const cap of registry.capabilities) {
    for (const parent of cap.parents) {
      if (graph[parent]) {
        if (!graph[parent].children.includes(cap.id)) {
          graph[parent].children.push(cap.id);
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

  const result = [];
  const queue = node.dependents.slice();
  const seen = new Set();

  while (queue.length > 0) {
    const depId = queue.shift();
    if (seen.has(depId)) continue;
    seen.add(depId);
    const depNode = graph[depId];
    if (depNode) {
      result.push(depNode);
      queue.push(...depNode.dependents);
    }
  }

  return result;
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
  const allIds = new Set(registry.capabilities.map(c => c.id));
  const broken = [];

  for (const cap of registry.capabilities) {
    for (const dep of cap.dependencies) {
      if (!allIds.has(dep)) {
        broken.push({
          capability: cap.id,
          missingDependency: dep
        });
      }
    }
    for (const parent of cap.parents) {
      if (!allIds.has(parent)) {
        broken.push({
          capability: cap.id,
          missingParent: parent
        });
      }
    }
  }

  return broken;
}

function findOrphanCapabilities() {
  const registry = getRegistry();
  const allIds = new Set(registry.capabilities.map(c => c.id));
  const orphans = [];

  for (const cap of registry.capabilities) {
    const hasParent = cap.parents.length > 0 && cap.parents.some(p => allIds.has(p));
    const hasDependents = cap.dependents.length > 0;
    const hasDependencies = cap.dependencies.length > 0;

    if (!hasParent && !hasDependents && !hasDependencies) {
      orphans.push(cap.id);
    }
  }

  return orphans;
}

function findDuplicateCapabilities() {
  const registry = getRegistry();
  const nameMap = {};
  const duplicates = [];

  for (const cap of registry.capabilities) {
    const key = safeSlug(cap.name);
    if (!nameMap[key]) nameMap[key] = [];
    nameMap[key].push(cap.id);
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

// ─── REGISTRY MANIFEST / MARKETPLACE INTEGRATION ───

function getRegistryManifest() {
  const registry = getRegistry();
  return {
    engine: registry.engine,
    engineVersion: registry.engineVersion,
    schemaVersion: registry.schemaVersion,
    registryRevision: registry.registryRevision,
    initialized: registry.initialized,
    totalCapabilities: registry.capabilities.length,
    lastUpdated: registry.updatedAt,
    auditCount: (registry.auditLog || []).length
  };
}

function syncMarketplace() {
  const MANIFEST_PATH = path.resolve(
    process.cwd(),
    'docs/secret-intelligence/w26-marketplace/registry-manifest.json'
  );

  const manifest = readJson(MANIFEST_PATH, null);
  if (!manifest || !manifest.marketplace || !Array.isArray(manifest.marketplace.packages)) {
    return { success: false, reason: 'MARKETPLACE_MANIFEST_NOT_FOUND' };
  }

  const packages = manifest.marketplace.packages || [];
  const results = [];

  for (const pkg of packages) {
    const capabilities = pkg.capabilities || [];
    for (const capabilityName of capabilities) {
      try {
        const result = registerCapability({
          name: capabilityName,
          title: `${capabilityName} (from ${pkg.id})`,
          description: `Capability from marketplace package: ${pkg.id}`,
          category: pkg.type === 'business_blueprint' ? 'business' : 'core',
          status: pkg.status === 'active' ? 'active' : 'draft',
          package: pkg.id,
          engine: pkg.engine || 'tai-os',
          owner: pkg.owner || 'tai-os',
          tags: [pkg.type, ...(pkg.tags || [])],
          channels: pkg.channels || [],
          providerNeutral: pkg.providerNeutral !== false,
          channelAgnostic: pkg.channelAgnostic !== false,
          eventDriven: pkg.eventDriven !== false,
          identityFirst: pkg.identityFirst !== false,
          observable: pkg.observable !== false,
          explainable: pkg.explainable !== false,
          evolvable: pkg.evolvable !== false,
          partnerReady: pkg.partnerReady !== false,
          whiteLabelReady: pkg.whiteLabelReady !== false
        }, 'marketplace_sync');
        results.push({ capability: capabilityName, success: true, result });
      } catch (err) {
        results.push({ capability: capabilityName, success: false, error: err.message });
      }
    }
  }

  return {
    success: true,
    results,
    totalProcessed: results.length
  };
}

function importMarketplacePackages() {
  return syncMarketplace();
}

// ─── DISCOVERY API ───

function discoverCapabilities(filter = {}) {
  return listCapabilities(filter);
}

function discoverByCapability(capabilityName) {
  return listCapabilities({
    tag: safeSlug(capabilityName),
    status: 'active',
    runtimeStatus: 'running'
  });
}

function discoverByPackage(packageName) {
  return listCapabilities({
    package: safeSlug(packageName)
  });
}

function discoverByChannel(channel) {
  return listCapabilities({
    channel: safeSlug(channel)
  });
}

function discoverByCountry(country) {
  return listCapabilities({
    country: safeSlug(country)
  });
}

function discoverByProvider(provider) {
  return listCapabilities({
    provider: safeSlug(provider)
  });
}

function discoverByCompliance(compliance) {
  return listCapabilities({
    compliance: safeSlug(compliance)
  });
}

// ─── REGISTRY MANAGEMENT ───

function exportRegistry() {
  const registry = getRegistry();
  return {
    success: true,
    data: registry,
    exportedAt: now()
  };
}

function importRegistry(data) {
  if (!data || !Array.isArray(data.capabilities)) {
    return { success: false, reason: 'INVALID_REGISTRY_DATA' };
  }

  const registry = getRegistry();
  registry.capabilities = [];

  for (const cap of data.capabilities) {
    const validation = validateCapability(cap);
    if (validation.valid) {
      registry.capabilities.push(cap);
    } else {
      console.warn(`Skipping invalid capability: ${cap.id} - ${validation.errors.join(', ')}`);
    }
  }

  rebuildIndexes(registry);
  writeRegistry(registry);

  return {
    success: true,
    importedCount: registry.capabilities.length
  };
}

function backupRegistry() {
  const registry = getRegistry();
  const backupPath = path.join(DOC_ROOT, `capability-registry-${Date.now()}.json`);
  writeJson(backupPath, registry);
  return {
    success: true,
    backupPath,
    timestamp: now()
  };
}

function restoreRegistry(backupPath) {
  const backup = readJson(backupPath, null);
  if (!backup || !Array.isArray(backup.capabilities)) {
    return { success: false, reason: 'INVALID_BACKUP_FILE' };
  }
  return importRegistry(backup);
}

// ─── SIMULATION (Delegated to W23) ───

function simulateCapability(id, input = {}) {
  const capability = getCapability(id);
  if (!capability) {
    return { success: false, reason: 'CAPABILITY_NOT_FOUND', id };
  }

  if (!capability.supportsSimulation) {
    return {
      success: false,
      reason: 'SIMULATION_NOT_SUPPORTED',
      message: `Capability ${capability.name} does not support simulation.`,
      capability: { id, name: capability.name }
    };
  }

  return {
    success: true,
    message: `Simulation request for ${capability.name} (${capability.id})`,
    capability: { id: capability.id, name: capability.name },
    simulationEngine: capability.simulationEngine || 'secretSimulationLab',
    simulationProfile: capability.simulationProfile || 'default',
    input,
    status: 'pending',
    requestedAt: now()
  };
}

function dryRunCapability(id, input = {}) {
  const capability = getCapability(id);
  if (!capability) {
    return { success: false, reason: 'CAPABILITY_NOT_FOUND', id };
  }

  if (!capability.supportsDryRun) {
    return {
      success: false,
      reason: 'DRY_RUN_NOT_SUPPORTED',
      message: `Capability ${capability.name} does not support dry run.`,
      capability: { id, name: capability.name }
    };
  }

  return {
    success: true,
    message: `Dry run request for ${capability.name} (${capability.id})`,
    capability: { id: capability.id, name: capability.name },
    simulationEngine: capability.simulationEngine || 'secretSimulationLab',
    simulationProfile: capability.simulationProfile || 'default',
    input,
    status: 'pending',
    requestedAt: now()
  };
}

function impactAssessmentCapability(id) {
  const capability = getCapability(id);
  if (!capability) {
    return { success: false, reason: 'CAPABILITY_NOT_FOUND', id };
  }

  const dependencies = getDependencies(id);
  const dependents = getDependents(id);
  const cycles = detectCircularDependencies().filter(cycle => cycle.includes(id));

  return {
    success: true,
    capability: {
      id: capability.id,
      name: capability.name,
      status: capability.status
    },
    dependencies: dependencies.map(d => d.id),
    dependents: dependents.map(d => d.id),
    circularDependencies: cycles,
    impact: {
      directDependencies: capability.dependencies.length,
      directDependents: capability.dependents.length,
      totalDependencies: dependencies.length,
      totalDependents: dependents.length,
      hasCircularDependency: cycles.length > 0
    },
    assessment: capability.impactAssessment || {}
  };
}

// ─── DASHBOARD ───

function dashboard() {
  const registry = getRegistry();
  const capabilities = registry.capabilities;
  const graph = getGraph();
  const cycles = detectCircularDependencies();
  const broken = findBrokenDependencies();
  const orphans = findOrphanCapabilities();
  const duplicates = findDuplicateCapabilities();

  const byCategory = {};
  const byStatus = {};
  const byRuntimeStatus = {};
  const byChannel = {};
  const byCountry = {};
  const byProvider = {};
  const byCompliance = {};
  const byPackage = {};

  for (const cap of capabilities) {
    byCategory[cap.category] = (byCategory[cap.category] || 0) + 1;
    byStatus[cap.status] = (byStatus[cap.status] || 0) + 1;
    byRuntimeStatus[cap.runtimeStatus] = (byRuntimeStatus[cap.runtimeStatus] || 0) + 1;
    for (const channel of cap.channels) byChannel[channel] = (byChannel[channel] || 0) + 1;
    for (const country of cap.countries) byCountry[country] = (byCountry[country] || 0) + 1;
    for (const provider of cap.providers) byProvider[provider] = (byProvider[provider] || 0) + 1;
    for (const compliance of cap.compliance) byCompliance[compliance] = (byCompliance[compliance] || 0) + 1;
    if (cap.package) byPackage[cap.package] = (byPackage[cap.package] || 0) + 1;
  }

  const graphNodes = Object.values(graph);
  const running = graphNodes.filter(n => n.status === 'active' && n.runtimeStatus === 'running');

  return {
    engine: ENGINE,
    engineVersion: ENGINE_VERSION,
    schemaVersion: SCHEMA_VERSION,
    registryRevision: registry.registryRevision,
    initialized: true,
    generatedAt: now(),
    summary: {
      totalCapabilities: capabilities.length,
      activeCapabilities: capabilities.filter(c => c.status === 'active').length,
      certifiedCapabilities: capabilities.filter(c => c.certified).length,
      archivedCapabilities: capabilities.filter(c => c.status === 'archived').length,
      blockedCapabilities: capabilities.filter(c => c.status === 'blocked').length,
      runningCapabilities: capabilities.filter(c => c.runtimeStatus === 'running').length,
      categories: Object.keys(byCategory).length,
      channels: Object.keys(byChannel).length,
      countries: Object.keys(byCountry).length,
      providers: Object.keys(byProvider).length,
      packages: Object.keys(byPackage).length,
      partnerReadyCount: capabilities.filter(c => c.partnerReady).length,
      whiteLabelReadyCount: capabilities.filter(c => c.whiteLabelReady).length,
      observableCount: capabilities.filter(c => c.observable).length,
      explainableCount: capabilities.filter(c => c.explainable).length,
      evolvableCount: capabilities.filter(c => c.evolvable).length,
      circularDependencies: cycles.length,
      brokenDependencies: broken.length,
      orphanCapabilities: orphans.length,
      duplicateCapabilities: duplicates.length,
      maxDepth: graphNodes.length > 0 ? Math.max(...graphNodes.map(n => n.depth)) : 0
    },
    breakdown: {
      byCategory,
      byStatus,
      byRuntimeStatus,
      byChannel,
      byCountry,
      byProvider,
      byCompliance,
      byPackage
    },
    health: {
      status: cycles.length > 0 || broken.length > 0 ? 'warning' : 'healthy',
      brokenDependencies: broken.length,
      circularDependencies: cycles.length,
      orphanCapabilities: orphans.length,
      duplicateCapabilities: duplicates.length,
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
      orphanCapabilities: orphans,
      duplicateCapabilities: duplicates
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
  const caps = registry.capabilities;

  return {
    totalCapabilities: caps.length,
    averageDependencies: caps.reduce((sum, c) => sum + c.dependencies.length, 0) / (caps.length || 1),
    averageDependents: caps.reduce((sum, c) => sum + c.dependents.length, 0) / (caps.length || 1),
    averageParents: caps.reduce((sum, c) => sum + c.parents.length, 0) / (caps.length || 1),
    averageChildren: caps.reduce((sum, c) => sum + c.children.length, 0) / (caps.length || 1),
    certifiedCount: caps.filter(c => c.certified).length,
    observableCount: caps.filter(c => c.observable).length,
    explainableCount: caps.filter(c => c.explainable).length,
    evolvableCount: caps.filter(c => c.evolvable).length,
    partnerReadyCount: caps.filter(c => c.partnerReady).length,
    whiteLabelReadyCount: caps.filter(c => c.whiteLabelReady).length,
    runningCount: caps.filter(c => c.runtimeStatus === 'running').length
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
    total: dashboardData.summary.totalCapabilities,
    active: dashboardData.summary.activeCapabilities,
    certified: dashboardData.summary.certifiedCapabilities,
    running: dashboardData.summary.runningCapabilities,
    categories: dashboardData.summary.categories,
    health: dashboardData.health.status,
    circularDependencies: dashboardData.health.circularDependencies,
    brokenDependencies: dashboardData.health.brokenDependencies,
    partnerReady: dashboardData.summary.partnerReadyCount,
    whiteLabelReady: dashboardData.summary.whiteLabelReadyCount,
    observable: dashboardData.summary.observableCount,
    explainable: dashboardData.summary.explainableCount,
    evolvable: dashboardData.summary.evolvableCount
  };
}

function health() {
  const dashboardData = dashboard();

  return {
    status: dashboardData.health.status,
    checks: {
      circularDependencies: dashboardData.health.circularDependencies === 0,
      brokenDependencies: dashboardData.health.brokenDependencies === 0,
      hasActiveCapabilities: dashboardData.summary.activeCapabilities > 0,
      hasRunningCapabilities: dashboardData.summary.runningCapabilities > 0,
      partnerReady: dashboardData.summary.partnerReadyCount > 0,
      whiteLabelReady: dashboardData.summary.whiteLabelReadyCount > 0,
      observable: dashboardData.summary.observableCount > 0,
      explainable: dashboardData.summary.explainableCount > 0,
      evolvable: dashboardData.summary.evolvableCount > 0,
      noOrphans: dashboardData.health.orphanCapabilities === 0,
      noDuplicates: dashboardData.health.duplicateCapabilities === 0
    },
    details: {
      brokenDependencies: dashboardData.health.brokenDependencies,
      circularDependencies: dashboardData.health.circularDependencies,
      orphanCapabilities: dashboardData.health.orphanCapabilities,
      duplicateCapabilities: dashboardData.health.duplicateCapabilities,
      activeCapabilities: dashboardData.summary.activeCapabilities,
      runningCapabilities: dashboardData.summary.runningCapabilities
    }
  };
}

function report() {
  const dashboardData = dashboard();
  const graph = getGraph();
  const broken = findBrokenDependencies();
  const cycles = detectCircularDependencies();
  const orphans = findOrphanCapabilities();
  const duplicates = findDuplicateCapabilities();

  return {
    engine: ENGINE,
    engineVersion: ENGINE_VERSION,
    schemaVersion: SCHEMA_VERSION,
    registryRevision: dashboardData.registryRevision,
    initialized: true,
    title: 'Secret Intelligence Capability Registry Report',
    generatedAt: now(),
    purpose: 'Single authoritative registry for every capability available inside TAI.',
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
    orphanCapabilities: orphans,
    duplicateCapabilities: duplicates,
    statistics: statistics(),
    summary: summary(),
    health: health(),
    audit: {
      totalEntries: (dashboardData.auditSummary || {}).totalEntries || 0,
      lastEntry: (dashboardData.auditSummary || {}).lastEntry || null
    },
    recommendations: [
      'Register new capabilities as they become available',
      'Monitor dependency health using the dependency graph',
      'Resolve circular dependencies before deploying critical workflows',
      'Ensure all capabilities are observable and explainable',
      'Mark capabilities as partner-ready or white-label-ready where appropriate',
      'Resolve orphan capabilities by adding parent relationships or removing them',
      'Resolve duplicate capabilities by merging or deprecating',
      'Use simulation and dry-run before activating critical capabilities',
      'Monitor runtime status to ensure critical capabilities are running',
      'Review audit log for unauthorized changes'
    ]
  };
}

function writeReport() {
  const reportData = report();
  writeJson(REPORT_PATH, reportData);
  writeJson(DASHBOARD_PATH, reportData.dashboard);
  return {
    success: true,
    reportPath: REPORT_PATH,
    dashboardPath: DASHBOARD_PATH,
    registryPath: REGISTRY_PATH,
    report: reportData
  };
}

// ─── SEED ───

function seedCapabilities() {
  const seeds = [
    {
      name: 'cv-generation',
      title: 'CV Generation',
      description: 'AI-powered CV generation with multiple templates and formats.',
      category: 'product',
      status: 'active',
      runtimeStatus: 'running',
      tags: ['cv', 'career', 'document'],
      channels: ['whatsapp', 'telegram', 'web'],
      partnerReady: true,
      whiteLabelReady: true,
      certified: true,
      certifiedBy: 'tai-os',
      explanation: 'Generates professional CVs from user input with multiple templates.',
      reasoning: 'Core product for job seekers and professionals.'
    },
    {
      name: 'ledger',
      title: 'Ledger & Bookkeeping',
      description: 'Complete bookkeeping, sales, expenses, and reporting.',
      category: 'product',
      status: 'active',
      runtimeStatus: 'running',
      tags: ['ledger', 'finance', 'bookkeeping'],
      channels: ['whatsapp', 'telegram', 'web'],
      partnerReady: true,
      whiteLabelReady: true,
      certified: true,
      certifiedBy: 'tai-os',
      explanation: 'Complete bookkeeping system for merchants and small businesses.',
      reasoning: 'Core product for business management.'
    },
    {
      name: 'qr-analytics',
      title: 'QR Analytics',
      description: 'QR code tracking, analytics, and campaign management.',
      category: 'product',
      status: 'active',
      runtimeStatus: 'running',
      tags: ['qr', 'analytics', 'marketing'],
      channels: ['whatsapp', 'web'],
      partnerReady: true,
      whiteLabelReady: true,
      explanation: 'Track QR code scans, locations, devices, and campaigns.',
      reasoning: 'Marketing intelligence for QR campaigns.'
    },
    {
      name: 'receipt-generation',
      title: 'Receipt Generation',
      description: 'Professional receipt generation for businesses.',
      category: 'product',
      status: 'active',
      runtimeStatus: 'running',
      tags: ['receipt', 'finance', 'document'],
      channels: ['whatsapp', 'telegram', 'web'],
      partnerReady: true,
      whiteLabelReady: true,
      explanation: 'Generate professional receipts from transaction data.',
      reasoning: 'Essential for merchants and service providers.'
    },
    {
      name: 'invoice-generation',
      title: 'Invoice Generation',
      description: 'Professional invoice generation with payment links.',
      category: 'product',
      status: 'active',
      runtimeStatus: 'running',
      tags: ['invoice', 'finance', 'document'],
      channels: ['whatsapp', 'telegram', 'web'],
      partnerReady: true,
      whiteLabelReady: true,
      explanation: 'Generate professional invoices with payment integration.',
      reasoning: 'Essential for businesses and freelancers.'
    },
    {
      name: 'identity-resolution',
      title: 'Identity Resolution',
      description: 'Resolve user identities across channels and sessions.',
      category: 'core',
      status: 'active',
      runtimeStatus: 'running',
      tags: ['identity', 'core', 'security'],
      channels: ['whatsapp', 'telegram', 'web', 'api'],
      partnerReady: true,
      whiteLabelReady: true,
      explanation: 'Unify user identity across all channels.',
      reasoning: 'Foundational for multi-channel user experiences.'
    },
    {
      name: 'reasoning',
      title: 'Reasoning Engine',
      description: 'LLM-powered reasoning for complex business logic.',
      category: 'intelligence',
      status: 'active',
      runtimeStatus: 'running',
      tags: ['reasoning', 'ai', 'logic'],
      channels: ['api'],
      partnerReady: true,
      whiteLabelReady: true,
      explanation: 'AI reasoning for complex decisions and business logic.',
      reasoning: 'Core intelligence layer for AI-powered products.'
    },
    {
      name: 'workflow-orchestration',
      title: 'Workflow Orchestration',
      description: 'Orchestrate multi-step workflows across capabilities.',
      category: 'workflow',
      status: 'active',
      runtimeStatus: 'running',
      tags: ['workflow', 'automation'],
      channels: ['api'],
      partnerReady: true,
      whiteLabelReady: true,
      explanation: 'Orchestrate complex workflows across multiple capabilities.',
      reasoning: 'Core orchestration layer for AI products.'
    }
  ];

  const results = [];
  for (const seed of seeds) {
    try {
      const result = registerCapability(seed, 'seed_initializer');
      results.push({ seed: seed.name, success: true, result });
    } catch (err) {
      results.push({ seed: seed.name, success: false, error: err.message });
    }
  }

  return results;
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
  createCapability,
  registerCapability,
  updateCapability,
  removeCapability,
  getCapability,
  listCapabilities,
  capabilityExists,

  // Search (Index-based)
  findByCategory,
  findByTag,
  findByChannel,
  findByProvider,
  findByCountry,
  findByCompliance,
  findByPackage,
  findByStatus,
  findByDependency,

  // Dependency Graph
  buildDependencyGraph,
  getDependencies,
  getDependents,
  detectCircularDependencies,
  resolveExecutionOrder,
  findBrokenDependencies,
  findOrphanCapabilities,
  findDuplicateCapabilities,

  // Registry Manifest / Marketplace
  getRegistryManifest,
  syncMarketplace,
  importMarketplacePackages,

  // Discovery API
  discoverCapabilities,
  discoverByCapability,
  discoverByPackage,
  discoverByChannel,
  discoverByCountry,
  discoverByProvider,
  discoverByCompliance,

  // Registry Management
  exportRegistry,
  importRegistry,
  backupRegistry,
  restoreRegistry,

  // Simulation (Delegated to W23)
  simulateCapability,
  dryRunCapability,
  impactAssessmentCapability,

  // Dashboard & Reporting
  dashboard,
  report,
  writeReport,

  // Statistics
  statistics,
  summary,
  health,

  // Validation
  validateCapability,

  // Audit
  appendAuditLog,

  // Seeding
  seedCapabilities
};
NODE

echo "=== WRITING TEST FILE ==="

cat > "$TEST_FILE" << 'NODE'
'use strict';

const assert = require('assert');
const registry = require('../src/services/taiCore/secretIntelligenceCapabilityRegistryEngine');

(async () => {
  console.log('🧪 Testing W27 Capability Registry Engine...');

  assert.strictEqual(registry.engine, 'secretIntelligenceCapabilityRegistryEngine');
  assert.strictEqual(registry.initialized, true);
  assert.strictEqual(typeof registry.registerCapability, 'function');
  assert.strictEqual(typeof registry.getCapability, 'function');
  assert.strictEqual(typeof registry.listCapabilities, 'function');
  assert.strictEqual(typeof registry.buildDependencyGraph, 'function');
  assert.strictEqual(typeof registry.dashboard, 'function');
  assert.strictEqual(typeof registry.report, 'function');
  assert.strictEqual(typeof registry.health, 'function');

  const testCap = registry.registerCapability({
    name: 'test-capability',
    title: 'Test Capability',
    description: 'A test capability for W27 validation',
    category: 'core',
    status: 'draft',
    runtimeStatus: 'running',
    tags: ['test', 'validation']
  }, 'test_runner');

  assert.strictEqual(testCap.success, true);
  assert.ok(testCap.capability.id);

  const retrieved = registry.getCapability(testCap.capability.id);
  assert.strictEqual(retrieved.name, 'test-capability');

  const updated = registry.updateCapability(testCap.capability.id, {
    status: 'active',
    runtimeStatus: 'running'
  }, 'test_runner');

  assert.strictEqual(updated.success, true);
  assert.strictEqual(updated.capability.status, 'active');

  assert.ok(registry.listCapabilities().length > 0);
  assert.ok(registry.findByTag('test').length >= 1);
  assert.ok(registry.buildDependencyGraph()[testCap.capability.id]);
  assert.ok(Array.isArray(registry.resolveExecutionOrder()));

  const dashboard = registry.dashboard();
  assert.strictEqual(dashboard.engine, 'secretIntelligenceCapabilityRegistryEngine');

  assert.ok(['healthy', 'warning'].includes(registry.health().status));
  assert.ok(registry.statistics().totalCapabilities >= 1);
  assert.ok(registry.summary().total >= 1);
  assert.strictEqual(registry.getRegistryManifest().engine, 'secretIntelligenceCapabilityRegistryEngine');

  const exported = registry.exportRegistry();
  assert.strictEqual(exported.success, true);
  assert.ok(Array.isArray(exported.data.capabilities));

  registry.removeCapability(testCap.capability.id, true, 'test_cleanup');
  assert.strictEqual(registry.getCapability(testCap.capability.id), null);

  console.log('✅ All W27 tests passed');
})().catch((err) => {
  console.error('❌ Test failed:', err.message);
  console.error(err.stack);
  process.exit(1);
});
NODE

echo "✅ Test file written"
echo

echo "=== SEEDING CAPABILITIES ==="
node - << 'NODE'
const registry = require('./src/services/taiCore/secretIntelligenceCapabilityRegistryEngine');

console.log('Seeding capabilities...');
const result = registry.seedCapabilities();
console.log(`Seeded ${result.filter(r => r.success).length} capabilities`);
const manifest = registry.getRegistryManifest();
console.log(`Total capabilities: ${manifest.totalCapabilities}`);
NODE

echo "✅ Capabilities seeded"
echo

echo "=== WRITING REPORTS ==="
node - << 'NODE'
const registry = require('./src/services/taiCore/secretIntelligenceCapabilityRegistryEngine');

console.log('Writing reports...');
const result = registry.writeReport();
console.log(`Report written: ${result.reportPath}`);
console.log(`Dashboard written: ${result.dashboardPath}`);
console.log(`Registry: ${result.registryPath}`);
NODE

echo "✅ Reports written"
echo

echo "=== PATCHING taiCore INDEX ==="
node - << 'NODE'
const fs = require('fs');

const file = 'src/services/taiCore/index.js';
let src = fs.readFileSync(file, 'utf8');

const requireLine = "const secretCapabilityRegistry = require('./secretIntelligenceCapabilityRegistryEngine');";

if (!src.includes(requireLine)) {
  const lines = src.split('\n');
  let insertAt = 0;

  for (let i = 0; i < lines.length; i++) {
    if (lines[i].startsWith('const ') && lines[i].includes("require('./secret")) {
      insertAt = i + 1;
    }
  }

  lines.splice(insertAt, 0, requireLine);
  src = lines.join('\n');
}

const exportRegex = /module\.exports\s*=\s*{([\s\S]*?)\n};/;

if (!/module\.exports\s*=\s*{[\s\S]*secretCapabilityRegistry/.test(src)) {
  src = src.replace(/module\.exports\s*=\s*{/, 'module.exports = {\n  secretCapabilityRegistry,');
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

test -d "$ENGINE_DIR" && echo "✅ Engine directory exists" || { echo "❌ Engine directory missing"; exit 1; }
test -f "$DOC_DIR/capability-report.json" && echo "✅ Report exists" || { echo "❌ Report missing"; exit 1; }
test -f "$DOC_DIR/capability-dashboard.json" && echo "✅ Dashboard exists" || { echo "❌ Dashboard missing"; exit 1; }
test -f "$DOC_DIR/capability-registry.json" && echo "✅ Registry exists" || { echo "❌ Registry missing"; exit 1; }

if grep -q "secretCapabilityRegistry" "$CORE_INDEX"; then
  echo "✅ W27 export present in taiCore/index.js"
else
  echo "❌ W27 export missing"
  exit 1
fi

echo
echo "=== STATUS ==="
git status --short

echo
echo "========== W27 INSTALL COMPLETE =========="
echo "Review files, then commit only W27 files:"
echo
echo "git add \\"
echo "  $ENGINE_DIR \\"
echo "  $DOC_DIR \\"
echo "  $TEST_FILE \\"
echo "  $CORE_INDEX \\"
echo "  $INSTALLER_FILE"
echo
echo "git commit -m \"feat(tai-core): add secret intelligence capability registry engine\""
echo "git tag -f secret-intelligence-w27-capability-registry-engine-v1"
echo
echo "Rollback backup directory:"
echo "$BACKUP_DIR"
echo
echo "✅ W27 installation complete."
