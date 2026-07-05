#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-W17 : Secret Intelligence Certification & Validation Engine =="

mkdir -p src/services/taiCore/secretIntelligenceCertificationEngine
mkdir -p docs/secret-intelligence/certification

cat > src/services/taiCore/secretIntelligenceCertificationEngine/index.js <<'JS'
'use strict';

const fs = require('fs');
const path = require('path');

const registry = require('../secretIntelligenceRegistryManifestEngine');

const ROOT = path.resolve(__dirname, '../../../..');
const TAI_CORE_DIR = path.join(ROOT, 'src/services/taiCore');
const INSTALLER_DIR = path.join(ROOT, 'scripts/installers');
const DOCS_DIR = path.join(ROOT, 'docs/secret-intelligence/certification');

const CERT_LEVELS = [
  'draft',
  'development',
  'staging',
  'production',
  'release'
];

const CHECK_STATUS = [
  'pass',
  'warn',
  'fail',
  'skip'
];

function now() {
  return new Date().toISOString();
}

function id(prefix = 'cert') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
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

function scoreFromChecks(checks = []) {
  if (!checks.length) return 0;

  const total = checks.length;
  const pass = checks.filter(c => c.status === 'pass').length;
  const warn = checks.filter(c => c.status === 'warn').length;

  return Math.round(((pass + warn * 0.5) / total) * 100);
}

function overallStatus(checks = []) {
  if (checks.some(c => c.status === 'fail')) return 'failed';
  if (checks.some(c => c.status === 'warn')) return 'warning';
  return 'passed';
}

function check(name, status, details = {}) {
  return {
    name,
    status,
    checkedAt: now(),
    details
  };
}

function certifyModule(module = {}) {
  const checks = [];

  const engineIndex = path.join(TAI_CORE_DIR, module.engineDir, 'index.js');
  const installerPath = path.join(INSTALLER_DIR, module.installer);
  const source = read(engineIndex);

  checks.push(check('engine_directory_exists', module.exists?.engine ? 'pass' : 'fail', {
    engineDir: module.engineDir
  }));

  checks.push(check('engine_index_exists', module.exists?.index ? 'pass' : 'fail', {
    file: engineIndex
  }));

  checks.push(check('installer_exists', module.exists?.installer ? 'pass' : 'fail', {
    installer: module.installer
  }));

  checks.push(check('core_export_exists', module.exists?.coreExport ? 'pass' : 'fail', {
    exportKey: module.exportKey
  }));

  checks.push(check('module_exports_detected', module.exports?.length ? 'pass' : 'warn', {
    exportCount: module.exports?.length || 0
  }));

  checks.push(check('engine_identity_declared', source.includes("engine:") ? 'pass' : 'warn', {
    expectedExport: module.exportKey
  }));

  checks.push(check('version_declared', source.includes("version:") ? 'pass' : 'warn', {
    expectedVersion: module.version || '1.0.0'
  }));

  checks.push(check('initialized_declared', source.includes("initialized:") ? 'pass' : 'warn', {
    expected: true
  }));

  checks.push(check('dependencies_declared', Array.isArray(module.dependencies) ? 'pass' : 'fail', {
    dependencies: module.dependencies || []
  }));

  checks.push(check('production_ready_flag', module.productionReady === true ? 'pass' : 'warn', {
    productionReady: module.productionReady
  }));

  const status = overallStatus(checks);
  const score = scoreFromChecks(checks);

  return {
    moduleId: module.id,
    slot: module.slot,
    exportKey: module.exportKey,
    engineDir: module.engineDir,
    installer: module.installer,
    gitTag: module.gitTag,
    category: module.category,
    status,
    score,
    checks
  };
}

function certifyRegistry(input = {}) {
  const manifest = registry.buildManifest();
  const validation = registry.validateManifest();
  const dashboard = registry.registryDashboard();

  const checks = [];

  checks.push(check('registry_manifest_valid', validation.valid ? 'pass' : 'fail', {
    errors: validation.errors,
    warnings: validation.warnings,
    issues: validation.issueCount
  }));

  checks.push(check('registry_module_count', manifest.moduleCount >= 17 ? 'pass' : 'warn', {
    moduleCount: manifest.moduleCount
  }));

  checks.push(check('duplicate_ids_absent', manifest.duplicates.ids.length === 0 ? 'pass' : 'fail', {
    duplicates: manifest.duplicates.ids
  }));

  checks.push(check('duplicate_exports_absent', manifest.duplicates.exportKeys.length === 0 ? 'pass' : 'fail', {
    duplicates: manifest.duplicates.exportKeys
  }));

  checks.push(check('duplicate_installers_absent', manifest.duplicates.installers.length === 0 ? 'pass' : 'fail', {
    duplicates: manifest.duplicates.installers
  }));

  checks.push(check('dependency_graph_complete', manifest.graph.every(g => g.missingDependencies.length === 0) ? 'pass' : 'fail', {
    missing: manifest.graph.filter(g => g.missingDependencies.length)
  }));

  checks.push(check('dashboard_available', dashboard.title ? 'pass' : 'fail', {
    title: dashboard.title
  }));

  return {
    generatedAt: now(),
    status: overallStatus(checks),
    score: scoreFromChecks(checks),
    checks,
    validation,
    manifestSummary: {
      title: manifest.title,
      version: manifest.version,
      moduleCount: manifest.moduleCount,
      valid: manifest.valid
    }
  };
}

function certifyInstallers(input = {}) {
  const modules = registry.listModules();
  const installers = registry.listInstallerFiles();

  const checks = modules.map(module => {
    const present = installers.includes(module.installer);
    return check(`installer_${module.slot}_${module.exportKey}`, present ? 'pass' : 'fail', {
      installer: module.installer
    });
  });

  const wInstallers = installers.filter(f => /^36gf2w\d+/i.test(f));

  checks.push(check('w_installer_count', wInstallers.length >= modules.length ? 'pass' : 'warn', {
    wInstallerCount: wInstallers.length,
    moduleCount: modules.length
  }));

  return {
    generatedAt: now(),
    status: overallStatus(checks),
    score: scoreFromChecks(checks),
    checks,
    installerCount: installers.length,
    wInstallerCount: wInstallers.length
  };
}

function certifyDocs(input = {}) {
  const docsRoot = path.join(ROOT, 'docs/secret-intelligence');
  const manifestJson = path.join(docsRoot, 'registry-manifest.json');
  const manifestMd = path.join(docsRoot, 'registry-manifest.md');

  const checks = [
    check('docs_directory_exists', exists(docsRoot) ? 'pass' : 'warn', { docsRoot }),
    check('registry_manifest_json_exists', exists(manifestJson) ? 'pass' : 'warn', { manifestJson }),
    check('registry_manifest_markdown_exists', exists(manifestMd) ? 'pass' : 'warn', { manifestMd })
  ];

  return {
    generatedAt: now(),
    status: overallStatus(checks),
    score: scoreFromChecks(checks),
    checks
  };
}

function certifyPlatform(input = {}) {
  const certificationId = input.certificationId || input.certification_id || id('secret_cert');

  const modules = registry.listModules();
  const moduleCertifications = modules.map(certifyModule);

  const registryCertification = certifyRegistry(input);
  const installerCertification = certifyInstallers(input);
  const docsCertification = certifyDocs(input);

  const checks = [
    ...registryCertification.checks,
    ...installerCertification.checks,
    ...docsCertification.checks,
    ...moduleCertifications.flatMap(m => m.checks.map(c => ({
      ...c,
      moduleId: m.moduleId,
      exportKey: m.exportKey
    })))
  ];

  const status = overallStatus(checks);
  const score = scoreFromChecks(checks);

  return {
    certificationId,
    generatedAt: now(),
    title: 'Secret Intelligence Certification & Validation Report',
    level: input.level || 'production',
    status,
    productionReady: status !== 'failed' && score >= 90,
    score,
    summary: {
      modules: moduleCertifications.length,
      checks: checks.length,
      passed: checks.filter(c => c.status === 'pass').length,
      warnings: checks.filter(c => c.status === 'warn').length,
      failed: checks.filter(c => c.status === 'fail').length
    },
    registry: registryCertification,
    installers: installerCertification,
    docs: docsCertification,
    modules: moduleCertifications,
    checks
  };
}

function certificationDashboard(input = {}) {
  const cert = certifyPlatform(input);

  const byStatus = {};
  const byModule = {};

  for (const check of cert.checks) {
    byStatus[check.status] = (byStatus[check.status] || 0) + 1;
    if (check.moduleId) {
      byModule[check.moduleId] = byModule[check.moduleId] || { pass: 0, warn: 0, fail: 0, skip: 0 };
      byModule[check.moduleId][check.status] = (byModule[check.moduleId][check.status] || 0) + 1;
    }
  }

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Certification Dashboard',
    certificationId: cert.certificationId,
    status: cert.status,
    productionReady: cert.productionReady,
    score: cert.score,
    summary: cert.summary,
    byStatus,
    byModule
  };
}

function certificationMarkdown(cert = null) {
  const report = cert || certifyPlatform();

  const lines = [
    '# Secret Intelligence Certification Report',
    '',
    `Generated: ${report.generatedAt}`,
    `Certification ID: ${report.certificationId}`,
    `Level: ${report.level}`,
    `Status: ${report.status}`,
    `Production Ready: ${report.productionReady}`,
    `Score: ${report.score}`,
    '',
    '## Summary',
    '',
    `- Modules: ${report.summary.modules}`,
    `- Checks: ${report.summary.checks}`,
    `- Passed: ${report.summary.passed}`,
    `- Warnings: ${report.summary.warnings}`,
    `- Failed: ${report.summary.failed}`,
    '',
    '## Modules',
    ''
  ];

  for (const module of report.modules) {
    lines.push(`### ${module.slot} — ${module.moduleId}`);
    lines.push('');
    lines.push(`- Export: \`${module.exportKey}\``);
    lines.push(`- Status: \`${module.status}\``);
    lines.push(`- Score: \`${module.score}\``);
    lines.push(`- Checks: \`${module.checks.length}\``);
    lines.push('');
  }

  if (report.checks.some(c => c.status !== 'pass')) {
    lines.push('## Non-passing Checks');
    lines.push('');

    for (const item of report.checks.filter(c => c.status !== 'pass')) {
      lines.push(`- **${item.status}**: ${item.name}${item.moduleId ? ` (${item.moduleId})` : ''}`);
    }
  }

  return lines.join('\n');
}

function writeCertificationFiles(input = {}) {
  const outputDir = input.outputDir || input.output_dir || DOCS_DIR;
  fs.mkdirSync(outputDir, { recursive: true });

  const cert = certifyPlatform(input);
  const dashboard = certificationDashboard(input);

  const jsonPath = path.join(outputDir, 'certification-report.json');
  const mdPath = path.join(outputDir, 'certification-report.md');
  const dashboardPath = path.join(outputDir, 'certification-dashboard.json');

  fs.writeFileSync(jsonPath, JSON.stringify(cert, null, 2));
  fs.writeFileSync(mdPath, certificationMarkdown(cert));
  fs.writeFileSync(dashboardPath, JSON.stringify(dashboard, null, 2));

  return {
    generatedAt: now(),
    outputDir,
    files: {
      json: jsonPath,
      markdown: mdPath,
      dashboard: dashboardPath
    },
    status: cert.status,
    score: cert.score,
    productionReady: cert.productionReady
  };
}

function certificationReport(input = {}) {
  const cert = certifyPlatform(input);
  const dashboard = certificationDashboard(input);

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Certification & Validation Engine Report',
    certification: cert,
    dashboard
  };
}

module.exports = {
  engine: 'secretIntelligenceCertificationEngine',
  version: '1.0.0',
  initialized: true,

  CERT_LEVELS,
  CHECK_STATUS,

  certifyModule,
  certifyRegistry,
  certifyInstallers,
  certifyDocs,
  certifyPlatform,

  certificationDashboard,
  certificationMarkdown,
  writeCertificationFiles,
  certificationReport
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()

if "secretCertification:" not in s:
    s = s.replace(
        "  secretRegistry: require('./secretIntelligenceRegistryManifestEngine')",
        "  secretRegistry: require('./secretIntelligenceRegistryManifestEngine'),\n  secretCertification: require('./secretIntelligenceCertificationEngine')"
    )

p.write_text(s)
PY

node -c src/services/taiCore/secretIntelligenceCertificationEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-W17 installed successfully."
