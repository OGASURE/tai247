#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-W18 : Secret Intelligence Self-Healing & Auto-Repair Engine =="

mkdir -p src/services/taiCore/secretIntelligenceSelfHealingEngine
mkdir -p docs/secret-intelligence/self-healing

cat > src/services/taiCore/secretIntelligenceSelfHealingEngine/index.js <<'JS'
'use strict';

const fs = require('fs');
const path = require('path');

const registry = require('../secretIntelligenceRegistryManifestEngine');
const certification = require('../secretIntelligenceCertificationEngine');

const ROOT = path.resolve(__dirname, '../../../..');
const DOCS_ROOT = path.join(ROOT, 'docs/secret-intelligence');
const HEALING_DOCS = path.join(DOCS_ROOT, 'self-healing');

const HEALING_MODES = [
  'diagnose',
  'simulate',
  'safe_repair',
  'supervised_repair',
  'full_repair'
];

const REPAIR_STATUS = [
  'detected',
  'planned',
  'simulated',
  'repaired',
  'skipped',
  'failed'
];

const REPAIR_TYPES = [
  'regenerate_registry_manifest',
  'regenerate_certification_files',
  'create_docs_directories',
  'refresh_registry_report',
  'refresh_certification_report',
  'report_manual_repair_required'
];

const repairHistory = [];
const MAX_HISTORY = 500;

function now() {
  return new Date().toISOString();
}

function id(prefix = 'heal') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function exists(p) {
  return fs.existsSync(p);
}

function recordRepair(row = {}) {
  const record = {
    id: row.id || id('repair_record'),
    createdAt: now(),
    ...row
  };

  repairHistory.push(record);
  while (repairHistory.length > MAX_HISTORY) repairHistory.shift();

  return record;
}

function listRepairHistory(input = {}) {
  const limit = Number(input.limit || 50);
  let rows = repairHistory.slice();

  if (input.status) rows = rows.filter(r => r.status === input.status);
  if (input.type) rows = rows.filter(r => r.type === input.type);

  return rows.slice(-limit).reverse();
}

function diagnoseSystem(input = {}) {
  const manifestValidation = registry.validateManifest();
  const registryReport = registry.registryReport();
  const certReport = certification.certifyPlatform({ level: input.level || 'production' });

  const docs = {
    registryJson: path.join(DOCS_ROOT, 'registry-manifest.json'),
    registryMd: path.join(DOCS_ROOT, 'registry-manifest.md'),
    certJson: path.join(DOCS_ROOT, 'certification/certification-report.json'),
    certMd: path.join(DOCS_ROOT, 'certification/certification-report.md'),
    certDashboard: path.join(DOCS_ROOT, 'certification/certification-dashboard.json')
  };

  const docStatus = Object.fromEntries(
    Object.entries(docs).map(([key, value]) => [key, exists(value)])
  );

  const healthy =
    manifestValidation.valid === true &&
    certReport.productionReady === true &&
    Object.values(docStatus).every(Boolean);

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Self-Healing Diagnosis',
    healthy,
    manifest: {
      valid: manifestValidation.valid,
      errors: manifestValidation.errors,
      warnings: manifestValidation.warnings,
      issues: manifestValidation.issueCount
    },
    certification: {
      status: certReport.status,
      productionReady: certReport.productionReady,
      score: certReport.score,
      failed: certReport.summary.failed,
      warnings: certReport.summary.warnings
    },
    docs: docStatus,
    registryReport: {
      title: registryReport.title,
      valid: registryReport.validation.valid
    }
  };
}

function detectRepairOpportunities(input = {}) {
  const diagnosis = input.diagnosis || diagnoseSystem(input);
  const repairs = [];

  if (!diagnosis.docs.registryJson || !diagnosis.docs.registryMd || diagnosis.manifest.valid === false) {
    repairs.push({
      type: 'regenerate_registry_manifest',
      severity: diagnosis.manifest.valid ? 'medium' : 'high',
      reason: 'Registry manifest files are missing or manifest validation failed.'
    });
  }

  if (
    !diagnosis.docs.certJson ||
    !diagnosis.docs.certMd ||
    !diagnosis.docs.certDashboard ||
    diagnosis.certification.productionReady === false
  ) {
    repairs.push({
      type: 'regenerate_certification_files',
      severity: diagnosis.certification.productionReady ? 'medium' : 'high',
      reason: 'Certification files are missing or certification is not production-ready.'
    });
  }

  if (!exists(DOCS_ROOT) || !exists(HEALING_DOCS)) {
    repairs.push({
      type: 'create_docs_directories',
      severity: 'low',
      reason: 'Secret Intelligence documentation directories should exist.'
    });
  }

  if (!repairs.length) {
    repairs.push({
      type: 'refresh_registry_report',
      severity: 'low',
      reason: 'No fault detected; refresh reports as maintenance.'
    });
    repairs.push({
      type: 'refresh_certification_report',
      severity: 'low',
      reason: 'No fault detected; refresh certification as maintenance.'
    });
  }

  return {
    generatedAt: now(),
    diagnosis,
    count: repairs.length,
    repairs
  };
}

function planRepairs(input = {}) {
  const detected = input.detected || detectRepairOpportunities(input);

  const plan = detected.repairs.map((repair, index) => ({
    id: id('repair_step'),
    order: index + 1,
    type: repair.type,
    severity: repair.severity,
    reason: repair.reason,
    safe: repair.type !== 'report_manual_repair_required',
    requiresApproval: repair.severity === 'high' && input.mode !== 'safe_repair',
    rollbackAvailable: ['regenerate_registry_manifest', 'regenerate_certification_files'].includes(repair.type)
  }));

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Self-Healing Repair Plan',
    mode: input.mode || 'safe_repair',
    steps: plan,
    approvalRequired: plan.some(p => p.requiresApproval),
    safe: plan.every(p => p.safe)
  };
}

function simulateRepair(input = {}) {
  const plan = input.plan || planRepairs(input);

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Self-Healing Simulation',
    executable: plan.safe && (!plan.approvalRequired || input.approved === true),
    approvalRequired: plan.approvalRequired,
    steps: plan.steps.map(step => ({
      ...step,
      status: 'simulated',
      expectedOutcome:
        step.type === 'regenerate_registry_manifest'
          ? 'Registry manifest JSON and Markdown regenerated.'
          : step.type === 'regenerate_certification_files'
            ? 'Certification report, Markdown, and dashboard regenerated.'
            : step.type === 'create_docs_directories'
              ? 'Documentation directories created.'
              : 'Report refreshed.'
    }))
  };
}

function executeRepairStep(step = {}, input = {}) {
  try {
    if (step.type === 'create_docs_directories') {
      fs.mkdirSync(DOCS_ROOT, { recursive: true });
      fs.mkdirSync(HEALING_DOCS, { recursive: true });

      return { success: true, action: step.type };
    }

    if (step.type === 'regenerate_registry_manifest' || step.type === 'refresh_registry_report') {
      const written = registry.writeManifestFiles();
      return { success: true, action: step.type, written };
    }

    if (step.type === 'regenerate_certification_files' || step.type === 'refresh_certification_report') {
      const written = certification.writeCertificationFiles({
        level: input.level || 'production'
      });
      return { success: true, action: step.type, written };
    }

    return {
      success: false,
      action: step.type,
      reason: 'manual_repair_required'
    };
  } catch (error) {
    return {
      success: false,
      action: step.type,
      error: error.message
    };
  }
}

function runSelfHealing(input = {}) {
  const healingId = input.healingId || input.healing_id || id('self_heal');
  const diagnosis = diagnoseSystem(input);
  const detected = detectRepairOpportunities({ ...input, diagnosis });
  const plan = planRepairs({ ...input, detected });
  const simulation = simulateRepair({ ...input, plan });

  if (simulation.approvalRequired && input.approved !== true) {
    const record = recordRepair({
      healingId,
      status: 'skipped',
      reason: 'approval_required',
      diagnosis,
      plan,
      simulation
    });

    return {
      healingId,
      generatedAt: now(),
      status: 'approval_required',
      diagnosis,
      detected,
      plan,
      simulation,
      results: [],
      record
    };
  }

  const results = [];

  for (const step of plan.steps) {
    const result = executeRepairStep(step, input);

    results.push({
      step,
      status: result.success ? 'repaired' : 'failed',
      result
    });

    recordRepair({
      healingId,
      type: step.type,
      status: result.success ? 'repaired' : 'failed',
      severity: step.severity,
      result
    });
  }

  const after = diagnoseSystem(input);
  const success = results.every(r => r.status === 'repaired');

  const record = recordRepair({
    healingId,
    status: success ? 'repaired' : 'failed',
    beforeHealthy: diagnosis.healthy,
    afterHealthy: after.healthy,
    resultCount: results.length
  });

  return {
    healingId,
    generatedAt: now(),
    status: success ? 'repaired' : 'failed',
    diagnosis,
    detected,
    plan,
    simulation,
    results,
    after,
    record
  };
}

function healingDashboard(input = {}) {
  const diagnosis = diagnoseSystem(input);
  const detected = detectRepairOpportunities({ ...input, diagnosis });
  const history = listRepairHistory({ limit: input.limit || 20 });

  const byStatus = {};
  for (const row of history) {
    byStatus[row.status] = (byStatus[row.status] || 0) + 1;
  }

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Self-Healing Dashboard',
    healthy: diagnosis.healthy,
    repairOpportunities: detected.count,
    byStatus,
    recent: history
  };
}

function healingReport(input = {}) {
  const diagnosis = diagnoseSystem(input);
  const detected = detectRepairOpportunities({ ...input, diagnosis });
  const plan = planRepairs({ ...input, detected });
  const simulation = simulateRepair({ ...input, plan });
  const dashboard = healingDashboard(input);

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Self-Healing & Auto-Repair Report',
    diagnosis,
    detected,
    plan,
    simulation,
    dashboard
  };
}

function writeHealingReport(input = {}) {
  fs.mkdirSync(HEALING_DOCS, { recursive: true });

  const report = healingReport(input);
  const jsonPath = path.join(HEALING_DOCS, 'self-healing-report.json');
  const dashboardPath = path.join(HEALING_DOCS, 'self-healing-dashboard.json');

  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2));
  fs.writeFileSync(dashboardPath, JSON.stringify(report.dashboard, null, 2));

  return {
    generatedAt: now(),
    outputDir: HEALING_DOCS,
    files: {
      report: jsonPath,
      dashboard: dashboardPath
    },
    healthy: report.diagnosis.healthy
  };
}

module.exports = {
  engine: 'secretIntelligenceSelfHealingEngine',
  version: '1.0.0',
  initialized: true,

  HEALING_MODES,
  REPAIR_STATUS,
  REPAIR_TYPES,

  diagnoseSystem,
  detectRepairOpportunities,
  planRepairs,
  simulateRepair,
  runSelfHealing,

  executeRepairStep,
  recordRepair,
  listRepairHistory,

  healingDashboard,
  healingReport,
  writeHealingReport
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()

if "secretHealing:" not in s:
    s = s.replace(
        "  secretCertification: require('./secretIntelligenceCertificationEngine')",
        "  secretCertification: require('./secretIntelligenceCertificationEngine'),\n  secretHealing: require('./secretIntelligenceSelfHealingEngine')"
    )

p.write_text(s)
PY

node -c src/services/taiCore/secretIntelligenceSelfHealingEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-W18 installed successfully."
