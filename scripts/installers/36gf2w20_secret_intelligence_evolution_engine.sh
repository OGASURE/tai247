#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-W20 : Secret Intelligence Evolution & Continuous Improvement Engine =="

mkdir -p src/services/taiCore/secretIntelligenceEvolutionEngine
mkdir -p docs/secret-intelligence/evolution

cat > src/services/taiCore/secretIntelligenceEvolutionEngine/index.js <<'JS'
'use strict';

const fs = require('fs');
const path = require('path');

const registry = require('../secretIntelligenceRegistryManifestEngine');
const certification = require('../secretIntelligenceCertificationEngine');
const healing = require('../secretIntelligenceSelfHealingEngine');
const observability = require('../secretIntelligenceObservabilityEngine');

const ROOT = path.resolve(__dirname, '../../../..');
const EVOLUTION_DOCS = path.join(ROOT, 'docs/secret-intelligence/evolution');

const EVOLUTION_DOMAINS = [
  'architecture',
  'performance',
  'reliability',
  'security',
  'observability',
  'documentation',
  'certification',
  'automation',
  'developer_experience',
  'operational_readiness'
];

const PRIORITY_LEVELS = [
  'low',
  'medium',
  'high',
  'critical'
];

const evolutionHistory = [];
const MAX_HISTORY = 500;

function now() {
  return new Date().toISOString();
}

function id(prefix = 'evolution') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function clamp(value, min = 0, max = 100) {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function recordEvolution(row = {}) {
  const record = {
    id: row.id || id('evolution_record'),
    createdAt: now(),
    ...row
  };

  evolutionHistory.push(record);
  while (evolutionHistory.length > MAX_HISTORY) evolutionHistory.shift();

  return record;
}

function listEvolutionHistory(input = {}) {
  const limit = Number(input.limit || 50);
  let rows = evolutionHistory.slice();

  if (input.priority) rows = rows.filter(r => r.priority === input.priority);
  if (input.domain) rows = rows.filter(r => r.domain === input.domain);

  return rows.slice(-limit).reverse();
}

function collectEvolutionSignals(input = {}) {
  const manifest = registry.buildManifest();
  const registryValidation = registry.validateManifest();
  const cert = certification.certifyPlatform({ level: input.level || 'production' });
  const heal = healing.diagnoseSystem(input);
  const obs = observability.observabilityDashboard(input);

  return {
    generatedAt: now(),
    manifest: {
      valid: manifest.valid,
      modules: manifest.moduleCount,
      issues: manifest.validation.issueCount,
      duplicates: manifest.duplicates,
      graph: manifest.graph
    },
    registry: {
      valid: registryValidation.valid,
      errors: registryValidation.errors,
      warnings: registryValidation.warnings,
      issues: registryValidation.issueCount
    },
    certification: {
      status: cert.status,
      score: cert.score,
      productionReady: cert.productionReady,
      modules: cert.summary.modules,
      checks: cert.summary.checks,
      failed: cert.summary.failed,
      warnings: cert.summary.warnings
    },
    healing: {
      healthy: heal.healthy,
      manifestValid: heal.manifest.valid,
      certificationReady: heal.certification.productionReady
    },
    observability: {
      health: obs.health,
      healthScore: obs.healthScore,
      anomalies: obs.anomalies,
      telemetryTotal: obs.telemetry.total
    }
  };
}

function maturityScore(signals = {}) {
  let score = 100;

  if (!signals.manifest?.valid) score -= 20;
  if (!signals.registry?.valid) score -= 20;
  if (!signals.certification?.productionReady) score -= 25;
  if (!signals.healing?.healthy) score -= 15;

  score -= Math.min(15, Number(signals.observability?.anomalies || 0) * 3);
  score -= Math.min(10, Number(signals.certification?.warnings || 0));

  return clamp(score);
}

function maturityLabel(score) {
  if (score >= 95) return 'world_class';
  if (score >= 85) return 'production_ready';
  if (score >= 70) return 'stable';
  if (score >= 50) return 'needs_improvement';
  return 'critical';
}

function technicalDebtScore(signals = {}) {
  let debt = 0;

  debt += Math.min(25, Number(signals.registry?.issues || 0) * 2);
  debt += Math.min(25, Number(signals.certification?.warnings || 0));
  debt += Math.min(25, Number(signals.certification?.failed || 0) * 5);
  debt += Math.min(25, Number(signals.observability?.anomalies || 0) * 5);

  return clamp(debt);
}

function detectCapabilityGaps(signals = {}) {
  const modules = registry.listModules();
  const exportKeys = new Set(modules.map(m => m.exportKey));

  const desired = [
    { key: 'secretState', domain: 'architecture', reason: 'Central runtime state and context memory.' },
    { key: 'secretKnowledgeGraph', domain: 'architecture', reason: 'Graph relationships across modules, workflows, secrets, products, partners and incidents.' },
    { key: 'secretSimulationLab', domain: 'performance', reason: 'Safe sandbox for testing future workflows before production.' },
    { key: 'secretExplainability', domain: 'developer_experience', reason: 'Human-readable explanation for decisions, failures, repairs and recommendations.' },
    { key: 'secretPluginManager', domain: 'architecture', reason: 'Extensible plugin loading and capability discovery layer.' }
  ];

  return desired
    .filter(item => !exportKeys.has(item.key))
    .map(item => ({
      type: 'missing_capability',
      capability: item.key,
      domain: item.domain,
      priority: item.key === 'secretState' ? 'high' : 'medium',
      reason: item.reason
    }));
}

function detectTechnicalDebt(signals = {}) {
  const debts = [];

  if (signals.registry?.valid === false) {
    debts.push({
      type: 'registry_invalid',
      domain: 'architecture',
      priority: 'critical',
      reason: 'Registry manifest is invalid.'
    });
  }

  if (signals.certification?.productionReady === false) {
    debts.push({
      type: 'certification_not_ready',
      domain: 'certification',
      priority: 'critical',
      reason: 'Certification engine does not consider the platform production-ready.'
    });
  }

  if (signals.observability?.healthScore < 95) {
    debts.push({
      type: 'observability_score_below_world_class',
      domain: 'observability',
      priority: signals.observability.healthScore < 70 ? 'high' : 'medium',
      reason: `Observability health score is ${signals.observability.healthScore}.`
    });
  }

  if (signals.healing?.healthy === false) {
    debts.push({
      type: 'self_healing_unhealthy',
      domain: 'reliability',
      priority: 'high',
      reason: 'Self-healing diagnosis reports unhealthy state.'
    });
  }

  const modules = registry.listModules();
  for (const module of modules) {
    if (!module.exports || module.exports.length < 5) {
      debts.push({
        type: 'low_public_api_surface',
        domain: 'developer_experience',
        priority: 'low',
        moduleId: module.id,
        reason: `${module.id} has a small export surface; verify this is intentional.`
      });
    }
  }

  return debts;
}

function priorityWeight(priority = 'low') {
  return {
    low: 10,
    medium: 40,
    high: 70,
    critical: 100
  }[priority] || 10;
}

function generateImprovementBacklog(input = {}) {
  const signals = input.signals || collectEvolutionSignals(input);
  const gaps = detectCapabilityGaps(signals);
  const debts = detectTechnicalDebt(signals);

  const items = [...gaps, ...debts].map((item, index) => ({
    id: id('improvement'),
    order: index + 1,
    ...item,
    score: priorityWeight(item.priority),
    effort:
      item.priority === 'critical'
        ? 'medium'
        : item.priority === 'high'
          ? 'medium'
          : 'low',
    status: 'proposed'
  }));

  return items.sort((a, b) => b.score - a.score);
}

function evolutionRoadmap(input = {}) {
  const signals = input.signals || collectEvolutionSignals(input);
  const backlog = generateImprovementBacklog({ ...input, signals });

  const immediate = backlog.filter(i => ['critical', 'high'].includes(i.priority)).slice(0, 5);
  const next = backlog.filter(i => i.priority === 'medium').slice(0, 8);
  const later = backlog.filter(i => i.priority === 'low').slice(0, 10);

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Evolution Roadmap',
    maturity: {
      score: maturityScore(signals),
      label: maturityLabel(maturityScore(signals)),
      technicalDebt: technicalDebtScore(signals)
    },
    phases: {
      immediate,
      next,
      later
    },
    backlog
  };
}

function recommendNextModules(input = {}) {
  const signals = input.signals || collectEvolutionSignals(input);
  const gaps = detectCapabilityGaps(signals);

  const recommendations = [];

  for (const gap of gaps) {
    if (gap.capability === 'secretState') {
      recommendations.push({
        module: '36G-F2-W21 — Secret Intelligence State & Runtime Context Engine',
        exportKey: 'secretState',
        priority: 'high',
        reason: gap.reason
      });
    }

    if (gap.capability === 'secretKnowledgeGraph') {
      recommendations.push({
        module: '36G-F2-W22 — Secret Intelligence Knowledge Graph Engine',
        exportKey: 'secretKnowledgeGraph',
        priority: 'medium',
        reason: gap.reason
      });
    }

    if (gap.capability === 'secretSimulationLab') {
      recommendations.push({
        module: '36G-F2-W23 — Secret Intelligence Simulation Lab Engine',
        exportKey: 'secretSimulationLab',
        priority: 'medium',
        reason: gap.reason
      });
    }

    if (gap.capability === 'secretExplainability') {
      recommendations.push({
        module: '36G-F2-W24 — Secret Intelligence Explainability Engine',
        exportKey: 'secretExplainability',
        priority: 'medium',
        reason: gap.reason
      });
    }

    if (gap.capability === 'secretPluginManager') {
      recommendations.push({
        module: '36G-F2-W25 — Secret Intelligence Plugin & Extension Engine',
        exportKey: 'secretPluginManager',
        priority: 'medium',
        reason: gap.reason
      });
    }
  }

  return recommendations;
}

function simulateImprovement(input = {}) {
  const signals = input.signals || collectEvolutionSignals(input);
  const currentMaturity = maturityScore(signals);
  const currentDebt = technicalDebtScore(signals);

  const roadmap = evolutionRoadmap({ ...input, signals });
  const selected = input.item || roadmap.backlog[0] || null;

  const impact = selected
    ? priorityWeight(selected.priority) / 5
    : 0;

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Improvement Simulation',
    selected,
    before: {
      maturity: currentMaturity,
      debt: currentDebt
    },
    after: {
      maturity: clamp(currentMaturity + impact),
      debt: clamp(currentDebt - impact)
    },
    impact
  };
}

function evolutionDashboard(input = {}) {
  const signals = collectEvolutionSignals(input);
  const roadmap = evolutionRoadmap({ ...input, signals });
  const recommendations = recommendNextModules({ ...input, signals });

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Evolution Dashboard',
    maturity: roadmap.maturity,
    backlogCount: roadmap.backlog.length,
    immediateCount: roadmap.phases.immediate.length,
    recommendations: recommendations.slice(0, 5),
    topBacklog: roadmap.backlog.slice(0, Number(input.limit || 10))
  };
}

function evolutionReport(input = {}) {
  const signals = collectEvolutionSignals(input);
  const dashboard = evolutionDashboard({ ...input, signals });
  const roadmap = evolutionRoadmap({ ...input, signals });
  const simulation = simulateImprovement({ ...input, signals });
  const recommendations = recommendNextModules({ ...input, signals });

  const report = {
    generatedAt: now(),
    title: 'Secret Intelligence Evolution & Continuous Improvement Report',
    dashboard,
    signals,
    roadmap,
    simulation,
    recommendations
  };

  recordEvolution({
    domain: 'architecture',
    priority: roadmap.phases.immediate.length ? 'high' : 'low',
    maturity: roadmap.maturity,
    recommendationCount: recommendations.length
  });

  return report;
}

function writeEvolutionReport(input = {}) {
  fs.mkdirSync(EVOLUTION_DOCS, { recursive: true });

  const report = evolutionReport(input);
  const jsonPath = path.join(EVOLUTION_DOCS, 'evolution-report.json');
  const dashboardPath = path.join(EVOLUTION_DOCS, 'evolution-dashboard.json');
  const roadmapPath = path.join(EVOLUTION_DOCS, 'evolution-roadmap.json');

  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2));
  fs.writeFileSync(dashboardPath, JSON.stringify(report.dashboard, null, 2));
  fs.writeFileSync(roadmapPath, JSON.stringify(report.roadmap, null, 2));

  return {
    generatedAt: now(),
    outputDir: EVOLUTION_DOCS,
    files: {
      report: jsonPath,
      dashboard: dashboardPath,
      roadmap: roadmapPath
    },
    maturity: report.dashboard.maturity
  };
}

module.exports = {
  engine: 'secretIntelligenceEvolutionEngine',
  version: '1.0.0',
  initialized: true,

  EVOLUTION_DOMAINS,
  PRIORITY_LEVELS,

  collectEvolutionSignals,
  maturityScore,
  maturityLabel,
  technicalDebtScore,

  detectCapabilityGaps,
  detectTechnicalDebt,
  generateImprovementBacklog,
  evolutionRoadmap,
  recommendNextModules,
  simulateImprovement,

  recordEvolution,
  listEvolutionHistory,

  evolutionDashboard,
  evolutionReport,
  writeEvolutionReport
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()

if "secretEvolution:" not in s:
    s = s.replace(
        "  secretObservability: require('./secretIntelligenceObservabilityEngine')",
        "  secretObservability: require('./secretIntelligenceObservabilityEngine'),\n  secretEvolution: require('./secretIntelligenceEvolutionEngine')"
    )

p.write_text(s)
PY

node -c src/services/taiCore/secretIntelligenceEvolutionEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-W20 installed successfully."
