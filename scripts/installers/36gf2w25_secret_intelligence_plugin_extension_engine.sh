#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-W25 : Secret Intelligence Plugin & Extension Engine =="

mkdir -p src/services/taiCore/secretIntelligencePluginExtensionEngine
mkdir -p docs/secret-intelligence/plugin-extension

cat > src/services/taiCore/secretIntelligencePluginExtensionEngine/index.js <<'JS'
'use strict';

const fs = require('fs');
const path = require('path');

const registry = require('../secretIntelligenceRegistryManifestEngine');
const state = require('../secretIntelligenceStateEngine');
const graph = require('../secretIntelligenceKnowledgeGraphEngine');
const explainability = require('../secretIntelligenceExplainabilityEngine');

const ROOT = path.resolve(__dirname, '../../../..');
const PLUGIN_DOCS = path.join(ROOT, 'docs/secret-intelligence/plugin-extension');

const PLUGIN_TYPES = [
  'engine',
  'adapter',
  'workflow',
  'policy',
  'dashboard',
  'report',
  'integration',
  'utility'
];

const PLUGIN_STATUS = [
  'registered',
  'enabled',
  'disabled',
  'failed',
  'deprecated'
];

const pluginStore = new Map();
const extensionEvents = [];
const MAX_EVENTS = 1000;

function now() {
  return new Date().toISOString();
}

function id(prefix = 'plugin') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value ?? null));
}

function event(action, payload = {}) {
  const row = {
    id: id('plugin_event'),
    action,
    createdAt: now(),
    ...payload
  };

  extensionEvents.push(row);
  while (extensionEvents.length > MAX_EVENTS) extensionEvents.shift();

  return row;
}

function normalizeKey(key = '') {
  return String(key || '').trim();
}

function registerPlugin(input = {}) {
  const key = normalizeKey(input.key || input.name || input.exportKey || id('plugin'));

  const existing = pluginStore.get(key) || {};

  const plugin = {
    key,
    name: input.name || existing.name || key,
    type: input.type || existing.type || 'utility',
    status: input.status || existing.status || 'registered',
    version: input.version || existing.version || '1.0.0',
    exportKey: input.exportKey || existing.exportKey || null,
    capabilities: input.capabilities || existing.capabilities || [],
    dependencies: input.dependencies || existing.dependencies || [],
    entrypoint: input.entrypoint || existing.entrypoint || null,
    metadata: {
      ...(existing.metadata || {}),
      ...(input.metadata || {})
    },
    createdAt: existing.createdAt || now(),
    updatedAt: now()
  };

  pluginStore.set(key, plugin);

  state.setState({
    scope: 'system',
    key: `plugin.${key}`,
    value: plugin,
    metadata: { source: 'secretPluginManager' }
  });

  graph.upsertNode({
    type: 'system',
    key: `plugin.${key}`,
    label: plugin.name,
    metadata: plugin
  });

  event('register_plugin', { key, type: plugin.type });

  return clone(plugin);
}

function getPlugin(key) {
  const plugin = pluginStore.get(normalizeKey(key));
  return plugin ? clone(plugin) : null;
}

function listPlugins(input = {}) {
  let rows = Array.from(pluginStore.values()).map(clone);

  if (input.type) rows = rows.filter(p => p.type === input.type);
  if (input.status) rows = rows.filter(p => p.status === input.status);
  if (input.search) {
    const q = String(input.search).toLowerCase();
    rows = rows.filter(p =>
      p.key.toLowerCase().includes(q) ||
      p.name.toLowerCase().includes(q) ||
      JSON.stringify(p.capabilities || []).toLowerCase().includes(q)
    );
  }

  return rows.slice(0, Number(input.limit || 1000));
}

function enablePlugin(key) {
  const plugin = getPlugin(key);
  if (!plugin) return { success: false, error: 'plugin_not_found', key };

  plugin.status = 'enabled';
  plugin.updatedAt = now();
  pluginStore.set(plugin.key, plugin);

  event('enable_plugin', { key: plugin.key });

  return { success: true, plugin };
}

function disablePlugin(key) {
  const plugin = getPlugin(key);
  if (!plugin) return { success: false, error: 'plugin_not_found', key };

  plugin.status = 'disabled';
  plugin.updatedAt = now();
  pluginStore.set(plugin.key, plugin);

  event('disable_plugin', { key: plugin.key });

  return { success: true, plugin };
}

function unregisterPlugin(key) {
  key = normalizeKey(key);
  const existed = pluginStore.delete(key);

  state.deleteState({
    scope: 'system',
    key: `plugin.${key}`,
    force: true
  });

  graph.removeNode({
    type: 'system',
    key: `plugin.${key}`
  });

  event('unregister_plugin', { key, existed });

  return { success: true, key, removed: existed };
}

function discoverCorePlugins() {
  const modules = registry.listModules();

  const discovered = modules.map(m => registerPlugin({
    key: m.exportKey,
    name: m.id,
    type: 'engine',
    status: 'enabled',
    version: m.version || '1.0.0',
    exportKey: m.exportKey,
    capabilities: m.exports || [],
    dependencies: m.dependencies || [],
    entrypoint: `src/services/taiCore/${m.engineDir}/index.js`,
    metadata: {
      slot: m.slot,
      category: m.category,
      installer: m.installer,
      gitTag: m.gitTag
    }
  }));

  event('discover_core_plugins', { count: discovered.length });

  return {
    discoveredAt: now(),
    count: discovered.length,
    plugins: discovered
  };
}

function validatePlugin(input = {}) {
  const plugin = typeof input === 'string' ? getPlugin(input) : input;

  if (!plugin) {
    return {
      valid: false,
      errors: ['plugin_not_found'],
      warnings: []
    };
  }

  const errors = [];
  const warnings = [];

  if (!plugin.key) errors.push('key_required');
  if (!PLUGIN_TYPES.includes(plugin.type)) warnings.push('unknown_plugin_type');
  if (!PLUGIN_STATUS.includes(plugin.status)) warnings.push('unknown_plugin_status');
  if (!Array.isArray(plugin.capabilities)) errors.push('capabilities_must_be_array');
  if (!Array.isArray(plugin.dependencies)) errors.push('dependencies_must_be_array');

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    plugin
  };
}

function validatePlugins(input = {}) {
  const plugins = listPlugins({ limit: 10000 });

  const results = plugins.map(validatePlugin);
  const errors = results.flatMap(r => r.errors);
  const warnings = results.flatMap(r => r.warnings);

  return {
    generatedAt: now(),
    valid: errors.length === 0,
    pluginCount: plugins.length,
    errors,
    warnings,
    results
  };
}

function resolvePluginDependencies(key) {
  const plugin = getPlugin(key);
  if (!plugin) {
    return { success: false, error: 'plugin_not_found', key };
  }

  const dependencies = (plugin.dependencies || []).map(dep => ({
    key: dep,
    installed: Boolean(getPlugin(dep)),
    plugin: getPlugin(dep)
  }));

  return {
    success: true,
    key: plugin.key,
    dependencies,
    missing: dependencies.filter(d => !d.installed)
  };
}

function capabilityIndex(input = {}) {
  const plugins = listPlugins({ limit: 10000 });
  const index = {};

  for (const plugin of plugins) {
    for (const capability of plugin.capabilities || []) {
      index[capability] = index[capability] || [];
      index[capability].push({
        plugin: plugin.key,
        type: plugin.type,
        status: plugin.status
      });
    }
  }

  return {
    generatedAt: now(),
    capabilityCount: Object.keys(index).length,
    index
  };
}

function findPluginsByCapability(capability) {
  const q = String(capability || '').toLowerCase();

  return listPlugins({ limit: 10000 }).filter(plugin =>
    (plugin.capabilities || []).some(c =>
      String(c).toLowerCase().includes(q)
    )
  );
}

function pluginHealth(input = {}) {
  const plugins = listPlugins({ limit: 10000 });
  const validation = validatePlugins();

  const byStatus = {};
  const byType = {};

  for (const plugin of plugins) {
    byStatus[plugin.status] = (byStatus[plugin.status] || 0) + 1;
    byType[plugin.type] = (byType[plugin.type] || 0) + 1;
  }

  return {
    generatedAt: now(),
    healthy: validation.valid,
    pluginCount: plugins.length,
    byStatus,
    byType,
    validation
  };
}

function pluginDashboard(input = {}) {
  const health = pluginHealth(input);
  const capabilities = capabilityIndex(input);

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Plugin & Extension Dashboard',
    healthy: health.healthy,
    pluginCount: health.pluginCount,
    capabilityCount: capabilities.capabilityCount,
    byStatus: health.byStatus,
    byType: health.byType,
    recentEvents: extensionEvents.slice(-Number(input.limit || 20)).reverse()
  };
}

function explainPlugin(input = {}) {
  const plugin = getPlugin(input.key || input.plugin || 'secretWorkflow');

  if (!plugin) {
    return explainability.explainFailure({
      failure: 'plugin_not_found'
    });
  }

  return explainability.explainDecision({
    decision: `use_plugin_${plugin.key}`,
    reason: `${plugin.key} is a ${plugin.type} plugin with ${plugin.capabilities.length} capability/capabilities and status ${plugin.status}.`,
    factors: ['plugin_registry','capability_index','dependency_resolution'],
    confidence: 0.84
  });
}

function pluginReport(input = {}) {
  const discovered = input.discover === false ? null : discoverCorePlugins();
  const health = pluginHealth(input);
  const dashboard = pluginDashboard(input);
  const capabilities = capabilityIndex(input);

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Plugin & Extension Report',
    discovered,
    health,
    dashboard,
    capabilities
  };
}

function writePluginReport(input = {}) {
  fs.mkdirSync(PLUGIN_DOCS, { recursive: true });

  const report = pluginReport(input);
  const reportPath = path.join(PLUGIN_DOCS, 'plugin-extension-report.json');
  const dashboardPath = path.join(PLUGIN_DOCS, 'plugin-extension-dashboard.json');
  const capabilitiesPath = path.join(PLUGIN_DOCS, 'plugin-capability-index.json');

  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  fs.writeFileSync(dashboardPath, JSON.stringify(report.dashboard, null, 2));
  fs.writeFileSync(capabilitiesPath, JSON.stringify(report.capabilities, null, 2));

  return {
    generatedAt: now(),
    outputDir: PLUGIN_DOCS,
    files: {
      report: reportPath,
      dashboard: dashboardPath,
      capabilities: capabilitiesPath
    },
    healthy: report.health.healthy,
    pluginCount: report.health.pluginCount
  };
}

module.exports = {
  engine: 'secretIntelligencePluginExtensionEngine',
  version: '1.0.0',
  initialized: true,

  PLUGIN_TYPES,
  PLUGIN_STATUS,

  registerPlugin,
  getPlugin,
  listPlugins,
  enablePlugin,
  disablePlugin,
  unregisterPlugin,

  discoverCorePlugins,
  validatePlugin,
  validatePlugins,
  resolvePluginDependencies,

  capabilityIndex,
  findPluginsByCapability,
  pluginHealth,
  pluginDashboard,
  explainPlugin,
  pluginReport,
  writePluginReport
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()

if "secretPluginManager:" not in s:
    s = s.replace(
        "  secretExplainability: require('./secretIntelligenceExplainabilityEngine')",
        "  secretExplainability: require('./secretIntelligenceExplainabilityEngine'),\n  secretPluginManager: require('./secretIntelligencePluginExtensionEngine')"
    )

p.write_text(s)
PY

node -c src/services/taiCore/secretIntelligencePluginExtensionEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-W25 installed successfully."
