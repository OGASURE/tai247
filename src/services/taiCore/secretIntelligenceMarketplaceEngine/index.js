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
