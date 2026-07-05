#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-W16 : Secret Intelligence Registry & Manifest Engine =="

mkdir -p src/services/taiCore/secretIntelligenceRegistryManifestEngine

cat > src/services/taiCore/secretIntelligenceRegistryManifestEngine/index.js <<'JS'
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../../../..');
const TAI_CORE_DIR = path.join(ROOT, 'src/services/taiCore');
const INSTALLER_DIR = path.join(ROOT, 'scripts/installers');
const CORE_INDEX = path.join(TAI_CORE_DIR, 'index.js');

const MODULES = [
  {
    id: 'w0-ai-provider-neutrality',
    slot: 'W0',
    exportKey: 'aiProviders',
    engineDir: 'aiProviderNeutralityEngine',
    installer: '36gf2w0_ai_provider_neutrality_layer.sh',
    gitTag: 'tai-ai-provider-neutrality-v1',
    category: 'provider',
    dependencies: []
  },
  {
    id: 'w0-copilot-kernel',
    slot: 'W0',
    exportKey: 'copilotKernel',
    engineDir: 'copilotKernelEngine',
    installer: '36gf2w0_copilot_kernel.sh',
    gitTag: 'tai-copilot-kernel-v1',
    category: 'kernel',
    dependencies: ['aiProviders']
  },
  {
    id: 'w1-secret-copilot',
    slot: 'W1',
    exportKey: 'secretCopilot',
    engineDir: 'secretIntelligenceCopilotEngine',
    installer: '36gf2w1_secret_intelligence_copilot_engine.sh',
    gitTag: 'tai-secret-intelligence-copilot-v1',
    category: 'copilot',
    dependencies: ['copilotKernel', 'aiProviders']
  },
  {
    id: 'w2-memory',
    slot: 'W2',
    exportKey: 'secretMemory',
    engineDir: 'secretIntelligenceMemoryEngine',
    installer: '36gf2w2_secret_intelligence_memory_learning_engine.sh',
    gitTag: 'tai-secret-intelligence-memory-v1',
    category: 'memory',
    dependencies: ['secretCopilot']
  },
  {
    id: 'w3-reasoning',
    slot: 'W3',
    exportKey: 'secretReasoning',
    engineDir: 'secretIntelligenceReasoningEngine',
    installer: '36gf2w3_secret_intelligence_reasoning_strategy_engine.sh',
    gitTag: 'tai-secret-intelligence-reasoning-v1',
    category: 'reasoning',
    dependencies: ['secretMemory', 'secretCopilot', 'aiProviders']
  },
  {
    id: 'w4-policy',
    slot: 'W4',
    exportKey: 'secretPolicy',
    engineDir: 'secretIntelligencePolicyEngine',
    installer: '36gf2w4_secret_intelligence_policy_constraint_engine.sh',
    gitTag: 'tai-secret-intelligence-policy-v1',
    category: 'policy',
    dependencies: ['secretReasoning']
  },
  {
    id: 'w5-prediction',
    slot: 'W5',
    exportKey: 'secretPrediction',
    engineDir: 'secretIntelligencePredictionEngine',
    installer: '36gf2w5_secret_intelligence_prediction_forecast_engine.sh',
    gitTag: 'tai-secret-intelligence-prediction-v1',
    category: 'prediction',
    dependencies: ['secretPolicy', 'secretMemory']
  },
  {
    id: 'w6-optimization',
    slot: 'W6',
    exportKey: 'secretOptimization',
    engineDir: 'secretIntelligenceOptimizationEngine',
    installer: '36gf2w6_secret_intelligence_optimization_engine.sh',
    gitTag: 'tai-secret-intelligence-optimization-v1',
    category: 'optimization',
    dependencies: ['secretPrediction', 'secretPolicy']
  },
  {
    id: 'w7-planning',
    slot: 'W7',
    exportKey: 'secretPlanning',
    engineDir: 'secretIntelligencePlanningEngine',
    installer: '36gf2w7_secret_intelligence_planning_execution_engine.sh',
    gitTag: 'tai-secret-intelligence-planning-v1',
    category: 'planning',
    dependencies: ['secretOptimization', 'secretPolicy']
  },
  {
    id: 'w8-autonomous',
    slot: 'W8',
    exportKey: 'secretAutonomous',
    engineDir: 'secretIntelligenceAutonomousEngine',
    installer: '36gf2w8_secret_intelligence_autonomous_orchestration_engine.sh',
    gitTag: 'tai-secret-intelligence-autonomous-v1',
    category: 'autonomous',
    dependencies: ['secretPlanning']
  },
  {
    id: 'w9-monitoring',
    slot: 'W9',
    exportKey: 'secretMonitoring',
    engineDir: 'secretIntelligenceMonitoringEngine',
    installer: '36gf2w9_secret_intelligence_monitoring_event_engine.sh',
    gitTag: 'tai-secret-intelligence-monitoring-v1',
    category: 'monitoring',
    dependencies: ['secretAutonomous']
  },
  {
    id: 'w10-scheduler',
    slot: 'W10',
    exportKey: 'secretScheduler',
    engineDir: 'secretIntelligenceSchedulerEngine',
    installer: '36gf2w10_secret_intelligence_scheduler_continuous_ops_engine.sh',
    gitTag: 'tai-secret-intelligence-scheduler-v1',
    category: 'scheduler',
    dependencies: ['secretMonitoring']
  },
  {
    id: 'w11-executive-command',
    slot: 'W11',
    exportKey: 'secretExecutive',
    engineDir: 'secretIntelligenceExecutiveCommandEngine',
    installer: '36gf2w11_secret_intelligence_executive_command_center_engine.sh',
    gitTag: 'tai-secret-intelligence-executive-command-v1',
    category: 'executive',
    dependencies: ['secretScheduler', 'secretMonitoring']
  },
  {
    id: 'w12-delivery-router',
    slot: 'W12',
    exportKey: 'secretDelivery',
    engineDir: 'secretIntelligenceDeliveryRouterEngine',
    installer: '36gf2w12_secret_intelligence_delivery_router_engine.sh',
    gitTag: 'tai-secret-intelligence-delivery-router-v1',
    category: 'delivery',
    dependencies: ['secretExecutive']
  },
  {
    id: 'w13-channel-adapter',
    slot: 'W13',
    exportKey: 'secretChannels',
    engineDir: 'secretIntelligenceChannelAdapterEngine',
    installer: '36gf2w13_secret_intelligence_channel_adapter_engine.sh',
    gitTag: 'tai-secret-intelligence-channel-adapter-v1',
    category: 'channel',
    dependencies: ['secretDelivery']
  },
  {
    id: 'w14-action-orchestration',
    slot: 'W14',
    exportKey: 'secretActions',
    engineDir: 'secretIntelligenceActionOrchestrationEngine',
    installer: '36gf2w14_secret_intelligence_action_orchestration_engine.sh',
    gitTag: 'tai-secret-intelligence-action-orchestration-v1',
    category: 'action',
    dependencies: ['secretWorkflow', 'secretChannels', 'secretDelivery']
  },
  {
    id: 'w15-workflow-orchestrator',
    slot: 'W15',
    exportKey: 'secretWorkflow',
    engineDir: 'secretIntelligenceWorkflowOrchestratorEngine',
    installer: '36gf2w15_secret_intelligence_workflow_orchestrator_engine.sh',
    gitTag: 'tai-secret-intelligence-workflow-orchestrator-v1',
    category: 'workflow',
    dependencies: ['secretActions', 'secretExecutive', 'secretPrediction', 'secretOptimization', 'secretPlanning']
  }
];

function now() {
  return new Date().toISOString();
}

function exists(filePath) {
  return fs.existsSync(filePath);
}

function read(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch (_) {
    return '';
  }
}

function coreIndexText() {
  return read(CORE_INDEX);
}

function parseCoreExports() {
  const text = coreIndexText();
  const matches = [...text.matchAll(/^\s*([A-Za-z0-9_]+)\s*:\s*require\(['"]\.\/([^'"]+)['"]\)/gm)];

  return matches.map(m => ({
    exportKey: m[1],
    requirePath: m[2]
  }));
}

function parseModuleExports(engineDir) {
  const file = path.join(TAI_CORE_DIR, engineDir, 'index.js');
  const text = read(file);
  const block = text.match(/module\.exports\s*=\s*\{([\s\S]*?)\};/);
  if (!block) return [];

  return block[1]
    .split('\n')
    .map(line => line.trim().replace(/,$/, ''))
    .filter(Boolean)
    .filter(line => !line.startsWith('//'))
    .map(line => line.split(':')[0].trim())
    .filter(Boolean);
}

function listInstallerFiles() {
  if (!exists(INSTALLER_DIR)) return [];
  return fs.readdirSync(INSTALLER_DIR).filter(f => f.endsWith('.sh')).sort();
}

function scanTags() {
  return [];
}

function enrichModule(module) {
  const enginePath = path.join(TAI_CORE_DIR, module.engineDir);
  const installerPath = path.join(INSTALLER_DIR, module.installer);
  const coreExports = parseCoreExports();
  const exportRow = coreExports.find(e => e.exportKey === module.exportKey);

  return {
    ...module,
    version: '1.0.0',
    status: 'registered',
    productionReady: true,
    paths: {
      engine: enginePath,
      installer: installerPath
    },
    exists: {
      engine: exists(enginePath),
      index: exists(path.join(enginePath, 'index.js')),
      installer: exists(installerPath),
      coreExport: Boolean(exportRow)
    },
    exports: parseModuleExports(module.engineDir),
    coreExport: exportRow || null,
    registeredAt: now()
  };
}

function listModules(input = {}) {
  let rows = MODULES.map(enrichModule);

  if (input.category) rows = rows.filter(m => m.category === input.category);
  if (input.slot) rows = rows.filter(m => m.slot === input.slot);
  if (input.productionReady !== undefined) {
    rows = rows.filter(m => m.productionReady === Boolean(input.productionReady));
  }

  return rows;
}

function getModule(idOrExportKey) {
  const key = String(idOrExportKey || '').trim();
  return listModules().find(m => m.id === key || m.exportKey === key || m.engineDir === key) || null;
}

function findByCapability(query = '') {
  const q = String(query || '').toLowerCase();
  return listModules().filter(m =>
    m.category.includes(q) ||
    m.id.includes(q) ||
    m.exportKey.toLowerCase().includes(q) ||
    m.exports.some(e => e.toLowerCase().includes(q))
  );
}

function dependencyGraph() {
  const modules = listModules();
  const byExport = new Map(modules.map(m => [m.exportKey, m]));

  return modules.map(m => ({
    id: m.id,
    slot: m.slot,
    exportKey: m.exportKey,
    dependencies: m.dependencies,
    missingDependencies: m.dependencies.filter(dep => !byExport.has(dep)),
    dependents: modules
      .filter(other => other.dependencies.includes(m.exportKey))
      .map(other => other.exportKey)
  }));
}

function detectDuplicates() {
  const modules = listModules();
  const installers = listInstallerFiles();

  function dupes(values) {
    const seen = new Map();
    const out = [];
    for (const value of values) {
      seen.set(value, (seen.get(value) || 0) + 1);
    }
    for (const [value, count] of seen.entries()) {
      if (count > 1) out.push({ value, count });
    }
    return out;
  }

  return {
    ids: dupes(modules.map(m => m.id)),
    exportKeys: dupes(modules.map(m => m.exportKey)),
    engineDirs: dupes(modules.map(m => m.engineDir)),
    installers: dupes(modules.map(m => m.installer)),
    gitTags: dupes(modules.map(m => m.gitTag)),
    wInstallers: installers.filter(f => /^36gf2w\d+/i.test(f))
  };
}

function validateManifest() {
  const modules = listModules();
  const graph = dependencyGraph();
  const duplicateReport = detectDuplicates();
  const issues = [];

  for (const m of modules) {
    if (!m.exists.engine) issues.push({ module: m.id, severity: 'error', code: 'engine_dir_missing' });
    if (!m.exists.index) issues.push({ module: m.id, severity: 'error', code: 'index_js_missing' });
    if (!m.exists.installer) issues.push({ module: m.id, severity: 'warning', code: 'installer_missing' });
    if (!m.exists.coreExport) issues.push({ module: m.id, severity: 'error', code: 'core_export_missing' });
    if (!m.exports.length) issues.push({ module: m.id, severity: 'warning', code: 'no_module_exports_detected' });
  }

  for (const g of graph) {
    for (const dep of g.missingDependencies) {
      issues.push({ module: g.id, severity: 'error', code: 'missing_dependency', dependency: dep });
    }
  }

  for (const [kind, rows] of Object.entries(duplicateReport)) {
    if (kind === 'wInstallers') continue;
    for (const row of rows) {
      issues.push({ severity: 'error', code: `duplicate_${kind}`, value: row.value, count: row.count });
    }
  }

  return {
    generatedAt: now(),
    valid: !issues.some(i => i.severity === 'error'),
    moduleCount: modules.length,
    issueCount: issues.length,
    errors: issues.filter(i => i.severity === 'error').length,
    warnings: issues.filter(i => i.severity === 'warning').length,
    issues
  };
}

function buildManifest(input = {}) {
  const modules = listModules(input);
  const validation = validateManifest();

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Registry Manifest',
    version: '1.0.0',
    moduleCount: modules.length,
    valid: validation.valid,
    modules,
    graph: dependencyGraph(),
    duplicates: detectDuplicates(),
    validation
  };
}

function registryDashboard(input = {}) {
  const manifest = buildManifest(input);

  const byCategory = {};
  for (const m of manifest.modules) {
    byCategory[m.category] = (byCategory[m.category] || 0) + 1;
  }

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Registry Dashboard',
    moduleCount: manifest.moduleCount,
    valid: manifest.valid,
    byCategory,
    issues: {
      total: manifest.validation.issueCount,
      errors: manifest.validation.errors,
      warnings: manifest.validation.warnings
    },
    installers: detectDuplicates().wInstallers.length,
    modules: manifest.modules.map(m => ({
      slot: m.slot,
      id: m.id,
      exportKey: m.exportKey,
      category: m.category,
      engine: m.exists.engine,
      installer: m.exists.installer,
      coreExport: m.exists.coreExport,
      exportCount: m.exports.length
    }))
  };
}

function manifestMarkdown(input = {}) {
  const manifest = buildManifest(input);

  const lines = [
    '# Secret Intelligence Registry Manifest',
    '',
    `Generated: ${manifest.generatedAt}`,
    `Version: ${manifest.version}`,
    `Valid: ${manifest.valid}`,
    `Modules: ${manifest.moduleCount}`,
    '',
    '## Modules',
    ''
  ];

  for (const m of manifest.modules) {
    lines.push(`### ${m.slot} — ${m.id}`);
    lines.push('');
    lines.push(`- Export: \`${m.exportKey}\``);
    lines.push(`- Engine: \`${m.engineDir}\``);
    lines.push(`- Installer: \`${m.installer}\``);
    lines.push(`- Tag: \`${m.gitTag}\``);
    lines.push(`- Category: \`${m.category}\``);
    lines.push(`- Dependencies: ${m.dependencies.map(d => `\`${d}\``).join(', ') || 'none'}`);
    lines.push(`- Exports: ${m.exports.length}`);
    lines.push('');
  }

  return lines.join('\n');
}

function writeManifestFiles(input = {}) {
  const outputDir = input.outputDir || input.output_dir || path.join(ROOT, 'docs/secret-intelligence');
  fs.mkdirSync(outputDir, { recursive: true });

  const manifest = buildManifest(input);
  const jsonPath = path.join(outputDir, 'registry-manifest.json');
  const mdPath = path.join(outputDir, 'registry-manifest.md');

  fs.writeFileSync(jsonPath, JSON.stringify(manifest, null, 2));
  fs.writeFileSync(mdPath, manifestMarkdown(input));

  return {
    generatedAt: now(),
    outputDir,
    files: {
      json: jsonPath,
      markdown: mdPath
    }
  };
}

function registryReport(input = {}) {
  const manifest = buildManifest(input);
  const dashboard = registryDashboard(input);

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Registry & Manifest Report',
    dashboard,
    validation: manifest.validation,
    dependencyGraph: manifest.graph
  };
}

module.exports = {
  engine: 'secretIntelligenceRegistryManifestEngine',
  version: '1.0.0',
  initialized: true,

  MODULES,

  parseCoreExports,
  parseModuleExports,
  listInstallerFiles,
  listModules,
  getModule,
  findByCapability,

  dependencyGraph,
  detectDuplicates,
  validateManifest,
  buildManifest,
  manifestMarkdown,
  writeManifestFiles,

  registryDashboard,
  registryReport
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()

if "secretRegistry:" not in s:
    s = s.replace(
        "  secretWorkflow: require('./secretIntelligenceWorkflowOrchestratorEngine')",
        "  secretWorkflow: require('./secretIntelligenceWorkflowOrchestratorEngine'),\n  secretRegistry: require('./secretIntelligenceRegistryManifestEngine')"
    )

p.write_text(s)
PY

node -c src/services/taiCore/secretIntelligenceRegistryManifestEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-W16 installed successfully."
