#!/usr/bin/env bash
set -euo pipefail

cd ~/tai247
export PAGER=cat
unset LESS
unset MANPAGER

ENGINE_DIR="src/services/taiCore/secretIntelligenceMarketplaceEngine"
INSTALLER="scripts/installers/36gf2w26_secret_intelligence_marketplace_package_engine.sh"
CORE_INDEX="src/services/taiCore/index.js"
DOC_DIR="docs/secret-intelligence/w26-marketplace"
TEST_FILE="tests/secret-intelligence-marketplace-engine.test.js"

echo "========== W26 SECRET INTELLIGENCE MARKETPLACE / PACKAGE MANAGEMENT ENGINE INSTALLER =========="
echo

echo "=== SAFETY CHECKS ==="
test ! -d "$ENGINE_DIR" || { echo "ERROR: $ENGINE_DIR already exists"; exit 1; }
grep -q "secretMarketplace" "$CORE_INDEX" && { echo "ERROR: secretMarketplace already registered"; exit 1; }
grep -q "secretPackageManager" "$CORE_INDEX" && { echo "ERROR: secretPackageManager already registered"; exit 1; }

echo "OK: W26 target clean"
echo

mkdir -p "$ENGINE_DIR" "$DOC_DIR" tests

cat > "$ENGINE_DIR/index.js" <<'NODE'
'use strict';

const fs = require('fs');
const path = require('path');

const ENGINE = 'secretIntelligenceMarketplaceEngine';
const VERSION = '1.0.0';

const MARKETPLACE_ROOT = path.resolve(
  process.cwd(),
  'docs/secret-intelligence/w26-marketplace'
);

const REPORT_PATH = path.join(MARKETPLACE_ROOT, 'marketplace-report.json');
const DASHBOARD_PATH = path.join(MARKETPLACE_ROOT, 'marketplace-dashboard.json');
const PACKAGE_REGISTRY_PATH = path.join(MARKETPLACE_ROOT, 'package-registry.json');

const PACKAGE_TYPES = Object.freeze([
  'engine',
  'tool',
  'agent',
  'prompt',
  'workflow',
  'connector',
  'template',
  'channel_adapter',
  'policy',
  'model',
  'capability',
  'product',
  'business_blueprint'
]);

const PACKAGE_STATUSES = Object.freeze([
  'draft',
  'review',
  'certified',
  'active',
  'disabled',
  'deprecated',
  'blocked'
]);

function ensureDir() {
  fs.mkdirSync(MARKETPLACE_ROOT, { recursive: true });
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
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
  return filePath;
}

function normalizeCapabilities(capabilities) {
  if (!Array.isArray(capabilities)) return [];
  return [...new Set(
    capabilities
      .map(item => safeSlug(item))
      .filter(Boolean)
  )].sort();
}

function normalizeChannels(channels) {
  const defaults = [
    'whatsapp',
    'telegram',
    'web',
    'browser_extension',
    'mobile_app',
    'rest_api',
    'future_voice_ai'
  ];

  if (!Array.isArray(channels) || channels.length === 0) return defaults;

  return [...new Set(
    channels
      .map(item => safeSlug(item))
      .filter(Boolean)
  )].sort();
}

function normalizeDependencies(dependencies) {
  if (!Array.isArray(dependencies)) return [];
  return [...new Set(
    dependencies
      .map(item => safeSlug(item))
      .filter(Boolean)
  )].sort();
}

function packageId(input = {}) {
  const type = safeSlug(input.type || 'capability');
  const name = safeSlug(input.name || input.package || input.id || 'unnamed-package');
  return `${type}:${name}`;
}

function createPackageManifest(input = {}) {
  const id = input.id ? safeSlug(input.id) : packageId(input);
  const type = safeSlug(input.type || 'capability');

  if (!PACKAGE_TYPES.includes(type)) {
    throw new Error(`Unsupported marketplace package type: ${type}`);
  }

  const status = safeSlug(input.status || 'draft');

  if (!PACKAGE_STATUSES.includes(status)) {
    throw new Error(`Unsupported marketplace package status: ${status}`);
  }

  const createdAt = input.createdAt || now();

  return {
    id,
    name: String(input.name || id).trim(),
    type,
    version: String(input.version || '1.0.0').trim(),
    status,
    description: String(input.description || '').trim(),
    owner: String(input.owner || 'tai-os').trim(),
    scope: String(input.scope || 'global').trim(),
    countryAware: input.countryAware !== false,
    complianceAware: input.complianceAware !== false,
    partnerReady: input.partnerReady !== false,
    whiteLabelReady: input.whiteLabelReady !== false,
    providerNeutral: input.providerNeutral !== false,
    channelAgnostic: input.channelAgnostic !== false,
    eventDriven: input.eventDriven !== false,
    identityFirst: input.identityFirst !== false,
    observable: input.observable !== false,
    explainable: input.explainable !== false,
    evolvable: input.evolvable !== false,
    installable: input.installable !== false,
    removable: input.removable !== false,
    capabilities: normalizeCapabilities(input.capabilities),
    channels: normalizeChannels(input.channels),
    dependencies: normalizeDependencies(input.dependencies),
    entrypoints: input.entrypoints && typeof input.entrypoints === 'object'
      ? input.entrypoints
      : {},
    policy: input.policy && typeof input.policy === 'object'
      ? input.policy
      : {},
    pricing: input.pricing && typeof input.pricing === 'object'
      ? input.pricing
      : {},
    metadata: input.metadata && typeof input.metadata === 'object'
      ? input.metadata
      : {},
    createdAt,
    updatedAt: now()
  };
}

function readRegistry() {
  const registry = readJson(PACKAGE_REGISTRY_PATH, null);

  if (registry && Array.isArray(registry.packages)) {
    return registry;
  }

  return {
    engine: ENGINE,
    version: VERSION,
    initialized: true,
    packages: [],
    createdAt: now(),
    updatedAt: now()
  };
}

function writeRegistry(registry) {
  const normalized = {
    engine: ENGINE,
    version: VERSION,
    initialized: true,
    packages: Array.isArray(registry.packages) ? registry.packages : [],
    createdAt: registry.createdAt || now(),
    updatedAt: now()
  };

  writeJson(PACKAGE_REGISTRY_PATH, normalized);
  return normalized;
}

function listPackages(filter = {}) {
  const registry = readRegistry();
  let packages = registry.packages.slice();

  if (filter.type) {
    const type = safeSlug(filter.type);
    packages = packages.filter(pkg => pkg.type === type);
  }

  if (filter.status) {
    const status = safeSlug(filter.status);
    packages = packages.filter(pkg => pkg.status === status);
  }

  if (filter.capability) {
    const capability = safeSlug(filter.capability);
    packages = packages.filter(pkg => pkg.capabilities.includes(capability));
  }

  if (filter.channel) {
    const channel = safeSlug(filter.channel);
    packages = packages.filter(pkg => pkg.channels.includes(channel));
  }

  return packages.sort((a, b) => a.id.localeCompare(b.id));
}

function getPackage(id) {
  const normalizedId = safeSlug(id);
  return readRegistry().packages.find(pkg => pkg.id === normalizedId) || null;
}

function registerPackage(input = {}) {
  const manifest = createPackageManifest(input);
  const registry = readRegistry();

  const existingIndex = registry.packages.findIndex(pkg => pkg.id === manifest.id);

  if (existingIndex >= 0) {
    const existing = registry.packages[existingIndex];

    registry.packages[existingIndex] = {
      ...existing,
      ...manifest,
      createdAt: existing.createdAt || manifest.createdAt,
      updatedAt: now()
    };
  } else {
    registry.packages.push(manifest);
  }

  writeRegistry(registry);

  return {
    success: true,
    action: existingIndex >= 0 ? 'updated' : 'registered',
    package: getPackage(manifest.id)
  };
}

function certifyPackage(id, details = {}) {
  return setPackageStatus(id, 'certified', {
    certification: {
      certifiedAt: now(),
      certifiedBy: details.certifiedBy || 'tai-os',
      notes: details.notes || null,
      checks: Array.isArray(details.checks) ? details.checks : []
    }
  });
}

function activatePackage(id, details = {}) {
  return setPackageStatus(id, 'active', {
    activation: {
      activatedAt: now(),
      activatedBy: details.activatedBy || 'tai-os',
      scope: details.scope || 'global'
    }
  });
}

function disablePackage(id, reason = 'disabled_by_policy') {
  return setPackageStatus(id, 'disabled', {
    disabled: {
      disabledAt: now(),
      reason
    }
  });
}

function deprecatePackage(id, reason = 'deprecated') {
  return setPackageStatus(id, 'deprecated', {
    deprecated: {
      deprecatedAt: now(),
      reason
    }
  });
}

function blockPackage(id, reason = 'blocked_by_policy') {
  return setPackageStatus(id, 'blocked', {
    blocked: {
      blockedAt: now(),
      reason
    }
  });
}

function setPackageStatus(id, status, patch = {}) {
  const normalizedId = safeSlug(id);
  const normalizedStatus = safeSlug(status);

  if (!PACKAGE_STATUSES.includes(normalizedStatus)) {
    throw new Error(`Unsupported package status: ${normalizedStatus}`);
  }

  const registry = readRegistry();
  const index = registry.packages.findIndex(pkg => pkg.id === normalizedId);

  if (index < 0) {
    return {
      success: false,
      reason: 'PACKAGE_NOT_FOUND',
      id: normalizedId
    };
  }

  registry.packages[index] = {
    ...registry.packages[index],
    ...patch,
    status: normalizedStatus,
    updatedAt: now()
  };

  writeRegistry(registry);

  return {
    success: true,
    package: registry.packages[index]
  };
}

function resolvePackagePlan(input = {}) {
  const pkg = typeof input === 'string'
    ? getPackage(input)
    : (input.id ? getPackage(input.id) : createPackageManifest(input));

  if (!pkg) {
    return {
      executable: false,
      reason: 'PACKAGE_NOT_FOUND',
      steps: []
    };
  }

  const hardBlocks = [];

  if (pkg.status === 'blocked') hardBlocks.push('PACKAGE_BLOCKED');
  if (pkg.status === 'disabled') hardBlocks.push('PACKAGE_DISABLED');
  if (pkg.status === 'deprecated') hardBlocks.push('PACKAGE_DEPRECATED');
  if (!pkg.providerNeutral) hardBlocks.push('PROVIDER_NEUTRALITY_REQUIRED');
  if (!pkg.channelAgnostic) hardBlocks.push('CHANNEL_AGNOSTIC_REQUIRED');
  if (!pkg.eventDriven) hardBlocks.push('EVENT_DRIVEN_REQUIRED');
  if (!pkg.identityFirst) hardBlocks.push('IDENTITY_FIRST_REQUIRED');
  if (!pkg.observable) hardBlocks.push('OBSERVABILITY_REQUIRED');
  if (!pkg.explainable) hardBlocks.push('EXPLAINABILITY_REQUIRED');

  const approvalRequired = pkg.status !== 'active';

  return {
    package: pkg,
    executable: hardBlocks.length === 0 && pkg.status === 'active',
    approvalRequired,
    hardBlocks,
    steps: [
      'validate_manifest',
      'check_policy',
      'check_dependencies',
      'check_certification',
      'prepare_installation',
      'register_capability',
      'publish_events',
      'refresh_dashboard'
    ],
    generatedAt: now()
  };
}

function installPackage(input = {}) {
  const id = typeof input === 'string' ? input : input.id;
  const plan = resolvePackagePlan(id || input);

  if (!plan.executable) {
    return {
      success: false,
      reason: 'PACKAGE_NOT_EXECUTABLE',
      plan
    };
  }

  return {
    success: true,
    action: 'install_simulated',
    package: plan.package,
    events: [
      {
        type: 'marketplace.package.install.requested',
        packageId: plan.package.id,
        at: now()
      },
      {
        type: 'marketplace.package.install.completed',
        packageId: plan.package.id,
        at: now()
      }
    ]
  };
}

function uninstallPackage(id, reason = 'uninstall_requested') {
  const pkg = getPackage(id);

  if (!pkg) {
    return {
      success: false,
      reason: 'PACKAGE_NOT_FOUND',
      id: safeSlug(id)
    };
  }

  return disablePackage(pkg.id, reason);
}

function discoverCapabilities(filter = {}) {
  const packages = listPackages(filter);

  const capabilities = {};

  for (const pkg of packages) {
    for (const capability of pkg.capabilities) {
      if (!capabilities[capability]) {
        capabilities[capability] = {
          capability,
          packages: [],
          channels: new Set(),
          types: new Set()
        };
      }

      capabilities[capability].packages.push(pkg.id);
      pkg.channels.forEach(channel => capabilities[capability].channels.add(channel));
      capabilities[capability].types.add(pkg.type);
    }
  }

  return Object.values(capabilities)
    .map(item => ({
      capability: item.capability,
      packages: item.packages.sort(),
      channels: [...item.channels].sort(),
      types: [...item.types].sort()
    }))
    .sort((a, b) => a.capability.localeCompare(b.capability));
}

function marketplaceDashboard(filter = {}) {
  const packages = listPackages(filter);

  const byStatus = {};
  const byType = {};
  const byChannel = {};

  for (const pkg of packages) {
    byStatus[pkg.status] = (byStatus[pkg.status] || 0) + 1;
    byType[pkg.type] = (byType[pkg.type] || 0) + 1;

    for (const channel of pkg.channels) {
      byChannel[channel] = (byChannel[channel] || 0) + 1;
    }
  }

  return {
    engine: ENGINE,
    version: VERSION,
    initialized: true,
    generatedAt: now(),
    summary: {
      totalPackages: packages.length,
      activePackages: packages.filter(pkg => pkg.status === 'active').length,
      certifiedPackages: packages.filter(pkg => pkg.status === 'certified').length,
      blockedPackages: packages.filter(pkg => pkg.status === 'blocked').length,
      capabilities: discoverCapabilities(filter).length
    },
    byStatus,
    byType,
    byChannel,
    packages: packages.map(pkg => ({
      id: pkg.id,
      name: pkg.name,
      type: pkg.type,
      version: pkg.version,
      status: pkg.status,
      capabilities: pkg.capabilities,
      channels: pkg.channels,
      partnerReady: pkg.partnerReady,
      whiteLabelReady: pkg.whiteLabelReady,
      updatedAt: pkg.updatedAt
    }))
  };
}

function marketplaceReport(filter = {}) {
  const dashboard = marketplaceDashboard(filter);

  return {
    engine: ENGINE,
    version: VERSION,
    initialized: true,
    title: 'Secret Intelligence Marketplace & Package Management Report',
    generatedAt: now(),
    purpose: 'Register, discover, certify, activate, disable, and simulate installable TAI OS capabilities without creating isolated products.',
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
    dashboard,
    recommendations: [
      'Use Marketplace as the discovery layer for future tools, agents, prompts, workflows, products, and business blueprints.',
      'Do not install packages that fail provider-neutral, event-driven, identity-first, observability, or explainability checks.',
      'Use certification before activation for enterprise, partner, white-label, or automated execution packages.'
    ]
  };
}

function writeReport(filter = {}) {
  const report = marketplaceReport(filter);
  writeJson(REPORT_PATH, report);
  writeJson(DASHBOARD_PATH, report.dashboard);
  return {
    success: true,
    reportPath: REPORT_PATH,
    dashboardPath: DASHBOARD_PATH,
    registryPath: PACKAGE_REGISTRY_PATH,
    report
  };
}

function seedCorePackages() {
  const seeds = [
    {
      name: 'Marketing Hub Foundation',
      type: 'product',
      status: 'draft',
      description: 'Future SEO, social, campaign, broadcast, funnel, and content automation hub.',
      capabilities: ['marketing', 'campaigns', 'funnels', 'content-generation', 'growth-intelligence'],
      dependencies: ['identity-engine', 'delivery-router', 'workflow-orchestrator']
    },
    {
      name: 'Customer Intelligence Foundation',
      type: 'capability',
      status: 'draft',
      description: 'Future lead scoring, lifecycle tracking, nurturing, retention, and customer behavior intelligence.',
      capabilities: ['crm', 'lead-scoring', 'customer-nurturing', 'retention', 'upsell'],
      dependencies: ['identity-engine', 'knowledge-graph', 'observability']
    },
    {
      name: 'AI Workforce Foundation',
      type: 'agent',
      status: 'draft',
      description: 'Foundation for configurable AI employees across industries and channels.',
      capabilities: ['ai-workforce', 'sales-ai', 'support-ai', 'operations-ai'],
      dependencies: ['policy', 'workflow-orchestrator', 'channel-adapter', 'marketplace']
    },
    {
      name: 'Product Factory Foundation',
      type: 'business_blueprint',
      status: 'draft',
      description: 'Future capability for generating websites, dashboards, bots, apps, databases, and deployment packages.',
      capabilities: ['product-factory', 'app-generator', 'bot-generator', 'deployment'],
      dependencies: ['plugin-engine', 'marketplace', 'identity-engine']
    },
    {
      name: 'Partner Operating System Foundation',
      type: 'product',
      status: 'draft',
      description: 'Future partners.tai247.com affiliate, offline affiliate, white-label, franchise, investor, and developer marketplace.',
      capabilities: ['partner-os', 'affiliate', 'white-label', 'commission-engine', 'marketplace'],
      dependencies: ['identity-engine', 'payment', 'compliance', 'marketplace']
    }
  ];

  return seeds.map(seed => registerPackage(seed));
}

ensureDir();

module.exports = {
  engine: ENGINE,
  version: VERSION,
  initialized: true,

  PACKAGE_TYPES,
  PACKAGE_STATUSES,

  createPackageManifest,
  packageId,
  readRegistry,
  writeRegistry,
  listPackages,
  getPackage,
  registerPackage,
  certifyPackage,
  activatePackage,
  disablePackage,
  deprecatePackage,
  blockPackage,
  resolvePackagePlan,
  installPackage,
  uninstallPackage,
  discoverCapabilities,
  dashboard: marketplaceDashboard,
  report: marketplaceReport,
  writeReport,
  seedCorePackages
};
NODE

cat > "$ENGINE_DIR/README.md" <<'MD'
# W26 — Secret Intelligence Marketplace / Package Management Engine

The Marketplace Engine is the discovery, package, certification, activation, and install-planning layer for future TAI OS capabilities.

It does not create isolated products.

It makes every future capability installable, discoverable, observable, explainable, partner-ready, white-label-ready, channel-agnostic, and policy-governed.

## Package Types

- engine
- tool
- agent
- prompt
- workflow
- connector
- template
- channel_adapter
- policy
- model
- capability
- product
- business_blueprint

## Core Purpose

W26 prepares the platform for:

- Marketing Hub
- Customer Intelligence
- AI Workforce
- Product Factory
- Business Factory
- Partner Operating System
- Capability Marketplace
- Tool Registry
- Agent Registry
- Prompt Registry
- Runtime Policies
- Model Registry

## Safety

This module is filesystem-backed for safe installation and testing.

It does not load the full TAI core.
It does not initialize Supabase.
It does not touch unrelated WIP.
MD

cat > "$TEST_FILE" <<'NODE'
'use strict';

const assert = require('assert');
const marketplace = require('../src/services/taiCore/secretIntelligenceMarketplaceEngine');

(async () => {
  assert.strictEqual(marketplace.engine, 'secretIntelligenceMarketplaceEngine');
  assert.strictEqual(marketplace.initialized, true);
  assert.ok(Array.isArray(marketplace.PACKAGE_TYPES));
  assert.ok(marketplace.PACKAGE_TYPES.includes('agent'));
  assert.ok(marketplace.PACKAGE_TYPES.includes('business_blueprint'));

  const manifest = marketplace.createPackageManifest({
    name: 'Sales AI Employee',
    type: 'agent',
    status: 'draft',
    capabilities: ['sales-ai', 'quotation', 'invoice'],
    channels: ['whatsapp', 'web']
  });

  assert.strictEqual(manifest.type, 'agent');
  assert.strictEqual(manifest.status, 'draft');
  assert.ok(manifest.providerNeutral);
  assert.ok(manifest.channelAgnostic);
  assert.ok(manifest.eventDriven);
  assert.ok(manifest.identityFirst);
  assert.ok(manifest.observable);
  assert.ok(manifest.explainable);

  const registered = marketplace.registerPackage(manifest);
  assert.strictEqual(registered.success, true);
  assert.ok(['registered', 'updated'].includes(registered.action));

  const cert = marketplace.certifyPackage(manifest.id, {
    certifiedBy: 'test',
    checks: ['manifest', 'policy', 'observability']
  });
  assert.strictEqual(cert.success, true);
  assert.strictEqual(cert.package.status, 'certified');

  const active = marketplace.activatePackage(manifest.id, {
    activatedBy: 'test'
  });
  assert.strictEqual(active.success, true);
  assert.strictEqual(active.package.status, 'active');

  const plan = marketplace.resolvePackagePlan(manifest.id);
  assert.strictEqual(plan.executable, true);
  assert.ok(plan.steps.includes('register_capability'));

  const install = marketplace.installPackage(manifest.id);
  assert.strictEqual(install.success, true);
  assert.strictEqual(install.action, 'install_simulated');

  const capabilities = marketplace.discoverCapabilities({
    capability: 'sales-ai'
  });
  assert.ok(capabilities.length >= 1);

  const dashboard = marketplace.dashboard();
  assert.strictEqual(dashboard.engine, marketplace.engine);
  assert.ok(dashboard.summary.totalPackages >= 1);

  const reportWrite = marketplace.writeReport();
  assert.strictEqual(reportWrite.success, true);
  assert.ok(reportWrite.report.title.includes('Marketplace'));

  console.log('W26 marketplace engine tests passed');
})().catch(err => {
  console.error(err);
  process.exit(1);
});
NODE

echo "=== PATCH taiCore INDEX SAFELY ==="
node - <<'NODE'
const fs = require('fs');

const file = 'src/services/taiCore/index.js';
let src = fs.readFileSync(file, 'utf8');

const requireLine = "const secretMarketplace = require('./secretIntelligenceMarketplaceEngine');\n";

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

if (!src.includes('secretMarketplace')) {
  src = src.replace(/module\.exports\s*=\s*{/, 'module.exports = {\n  secretMarketplace,');
} else if (/module\.exports\s*=\s*{/.test(src) && !/module\.exports\s*=\s*{[\s\S]*secretMarketplace/.test(src)) {
  src = src.replace(/module\.exports\s*=\s*{/, 'module.exports = {\n  secretMarketplace,');
}

fs.writeFileSync(file, src);
NODE

echo "=== SEED W26 REPORTS WITHOUT LOADING taiCore ==="
node - <<'NODE'
const marketplace = require('./src/services/taiCore/secretIntelligenceMarketplaceEngine');

marketplace.seedCorePackages();
const result = marketplace.writeReport();

console.log({
  engine: marketplace.engine,
  version: marketplace.version,
  initialized: marketplace.initialized,
  reportPath: result.reportPath,
  dashboardPath: result.dashboardPath,
  registryPath: result.registryPath,
  totalPackages: result.report.dashboard.summary.totalPackages
});
NODE

echo
echo "=== RUN W26 TEST WITHOUT LOADING taiCore ==="
node "$TEST_FILE"

echo
echo "=== STATIC VERIFY INDEX REGISTRATION ==="
grep -n "secretMarketplace" "$CORE_INDEX"

echo
echo "=== STATUS ==="
git status --short

echo
echo "========== W26 INSTALL COMPLETE =========="
echo "Review files, then commit only W26 files:"
echo
echo "git add \\"
echo "  $ENGINE_DIR \\"
echo "  $DOC_DIR \\"
echo "  $TEST_FILE \\"
echo "  $CORE_INDEX \\"
echo "  $INSTALLER"
echo
echo "git commit -m \"feat(tai-core): add secret intelligence marketplace package engine\""
echo "git tag -f secret-intelligence-w26-marketplace-package-engine-v1"
