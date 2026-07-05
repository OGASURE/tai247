#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-W19 : Secret Intelligence Observability & Telemetry Engine =="

mkdir -p src/services/taiCore/secretIntelligenceObservabilityEngine
mkdir -p docs/secret-intelligence/observability

cat > src/services/taiCore/secretIntelligenceObservabilityEngine/index.js <<'JS'
'use strict';

const fs = require('fs');
const path = require('path');

const registry = require('../secretIntelligenceRegistryManifestEngine');
const certification = require('../secretIntelligenceCertificationEngine');
const healing = require('../secretIntelligenceSelfHealingEngine');

const ROOT = path.resolve(__dirname, '../../../..');
const OBS_DOCS = path.join(ROOT, 'docs/secret-intelligence/observability');

const TELEMETRY_TYPES = [
  'metric',
  'event',
  'trace',
  'span',
  'health',
  'benchmark',
  'anomaly'
];

const SEVERITY_LEVELS = [
  'debug',
  'info',
  'notice',
  'warning',
  'error',
  'critical'
];

const telemetryStore = [];
const traceStore = [];
const MAX_TELEMETRY = 1000;
const MAX_TRACES = 500;

function now() {
  return new Date().toISOString();
}

function id(prefix = 'telemetry') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function numeric(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function clamp(value, min = 0, max = 100) {
  return Math.max(min, Math.min(max, numeric(value)));
}

function recordTelemetry(input = {}) {
  const row = {
    id: input.id || id('telemetry'),
    type: input.type || 'event',
    name: input.name || input.event || 'secret.telemetry.event',
    severity: input.severity || 'info',
    value: input.value ?? null,
    unit: input.unit || null,
    moduleId: input.moduleId || input.module_id || null,
    workflowId: input.workflowId || input.workflow_id || null,
    traceId: input.traceId || input.trace_id || null,
    metadata: input.metadata || {},
    createdAt: now()
  };

  telemetryStore.push(row);
  while (telemetryStore.length > MAX_TELEMETRY) telemetryStore.shift();

  return row;
}

function listTelemetry(input = {}) {
  const limit = numeric(input.limit, 100);
  let rows = telemetryStore.slice();

  if (input.type) rows = rows.filter(r => r.type === input.type);
  if (input.severity) rows = rows.filter(r => r.severity === input.severity);
  if (input.moduleId || input.module_id) {
    const moduleId = input.moduleId || input.module_id;
    rows = rows.filter(r => r.moduleId === moduleId);
  }
  if (input.name) rows = rows.filter(r => r.name === input.name);

  return rows.slice(-limit).reverse();
}

function startTrace(input = {}) {
  const trace = {
    id: input.traceId || input.trace_id || id('trace'),
    name: input.name || 'secret.trace',
    moduleId: input.moduleId || input.module_id || null,
    workflowId: input.workflowId || input.workflow_id || null,
    startedAt: now(),
    finishedAt: null,
    durationMs: null,
    status: 'running',
    spans: [],
    metadata: input.metadata || {}
  };

  traceStore.push(trace);
  while (traceStore.length > MAX_TRACES) traceStore.shift();

  recordTelemetry({
    type: 'trace',
    name: `${trace.name}.started`,
    severity: 'debug',
    traceId: trace.id,
    moduleId: trace.moduleId,
    workflowId: trace.workflowId,
    metadata: trace.metadata
  });

  return trace;
}

function addSpan(traceId, input = {}) {
  const trace = traceStore.find(t => t.id === traceId);
  const span = {
    id: input.spanId || input.span_id || id('span'),
    name: input.name || 'secret.span',
    startedAt: input.startedAt || input.started_at || now(),
    finishedAt: input.finishedAt || input.finished_at || now(),
    durationMs: numeric(input.durationMs || input.duration_ms, 0),
    status: input.status || 'completed',
    metadata: input.metadata || {}
  };

  if (trace) trace.spans.push(span);

  recordTelemetry({
    type: 'span',
    name: span.name,
    severity: span.status === 'failed' ? 'error' : 'debug',
    traceId,
    value: span.durationMs,
    unit: 'ms',
    metadata: span.metadata
  });

  return span;
}

function finishTrace(traceId, input = {}) {
  const trace = traceStore.find(t => t.id === traceId);
  if (!trace) {
    return { success: false, error: 'trace_not_found', traceId };
  }

  trace.finishedAt = now();
  trace.status = input.status || 'completed';
  trace.durationMs = Date.parse(trace.finishedAt) - Date.parse(trace.startedAt);
  trace.metadata = { ...trace.metadata, ...(input.metadata || {}) };

  recordTelemetry({
    type: 'trace',
    name: `${trace.name}.${trace.status}`,
    severity: trace.status === 'failed' ? 'error' : 'debug',
    traceId,
    value: trace.durationMs,
    unit: 'ms',
    moduleId: trace.moduleId,
    workflowId: trace.workflowId,
    metadata: trace.metadata
  });

  return { success: true, trace };
}

function listTraces(input = {}) {
  const limit = numeric(input.limit, 50);
  let rows = traceStore.slice();

  if (input.status) rows = rows.filter(r => r.status === input.status);
  if (input.moduleId || input.module_id) {
    const moduleId = input.moduleId || input.module_id;
    rows = rows.filter(r => r.moduleId === moduleId);
  }

  return rows.slice(-limit).reverse();
}

function benchmark(input = {}) {
  const started = Date.now();
  const name = input.name || 'secret.benchmark';
  const fn = typeof input.fn === 'function' ? input.fn : null;

  let result = null;
  let status = 'completed';
  let error = null;

  try {
    result = fn ? fn() : null;
  } catch (err) {
    status = 'failed';
    error = err.message;
  }

  const durationMs = Date.now() - started;

  const row = recordTelemetry({
    type: 'benchmark',
    name,
    severity: status === 'failed' ? 'error' : 'info',
    value: durationMs,
    unit: 'ms',
    moduleId: input.moduleId || input.module_id || null,
    metadata: {
      status,
      error,
      resultPreview:
        result === null || result === undefined
          ? null
          : typeof result === 'object'
            ? Object.keys(result).slice(0, 10)
            : String(result).slice(0, 100)
    }
  });

  return {
    status,
    durationMs,
    error,
    result,
    telemetry: row
  };
}

function collectSystemSignals(input = {}) {
  const manifest = registry.buildManifest();
  const cert = certification.certifyPlatform({ level: input.level || 'production' });
  const heal = healing.diagnoseSystem(input);

  return {
    generatedAt: now(),
    manifest: {
      valid: manifest.valid,
      modules: manifest.moduleCount,
      issues: manifest.validation.issueCount
    },
    certification: {
      status: cert.status,
      score: cert.score,
      productionReady: cert.productionReady,
      checks: cert.summary.checks,
      failed: cert.summary.failed,
      warnings: cert.summary.warnings
    },
    healing: {
      healthy: heal.healthy,
      manifestValid: heal.manifest.valid,
      certificationReady: heal.certification.productionReady
    },
    telemetry: telemetrySummary(),
    traces: {
      total: traceStore.length,
      running: traceStore.filter(t => t.status === 'running').length,
      failed: traceStore.filter(t => t.status === 'failed').length
    }
  };
}

function telemetrySummary(input = {}) {
  const rows = listTelemetry({ limit: input.limit || MAX_TELEMETRY });
  const byType = {};
  const bySeverity = {};
  const byModule = {};

  for (const row of rows) {
    byType[row.type] = (byType[row.type] || 0) + 1;
    bySeverity[row.severity] = (bySeverity[row.severity] || 0) + 1;
    if (row.moduleId) byModule[row.moduleId] = (byModule[row.moduleId] || 0) + 1;
  }

  return {
    generatedAt: now(),
    total: rows.length,
    byType,
    bySeverity,
    byModule
  };
}

function computeHealthScore(signals = {}) {
  let score = 100;

  if (signals.manifest?.valid === false) score -= 25;
  if (signals.certification?.productionReady === false) score -= 25;
  if (signals.healing?.healthy === false) score -= 20;

  score -= clamp(signals.certification?.failed || 0, 0, 20);
  score -= Math.min(15, (signals.traces?.failed || 0) * 3);

  return clamp(score);
}

function healthLabel(score) {
  if (score >= 95) return 'excellent';
  if (score >= 80) return 'healthy';
  if (score >= 60) return 'degraded';
  if (score >= 40) return 'at_risk';
  return 'critical';
}

function detectAnomalies(input = {}) {
  const signals = input.signals || collectSystemSignals(input);
  const anomalies = [];

  if (!signals.manifest.valid) {
    anomalies.push({
      type: 'manifest_invalid',
      severity: 'critical',
      message: 'Registry manifest validation failed.'
    });
  }

  if (!signals.certification.productionReady) {
    anomalies.push({
      type: 'certification_not_ready',
      severity: 'critical',
      message: 'Certification is not production-ready.'
    });
  }

  if (!signals.healing.healthy) {
    anomalies.push({
      type: 'self_healing_unhealthy',
      severity: 'warning',
      message: 'Self-healing diagnosis reports unhealthy state.'
    });
  }

  const errorCount = signals.telemetry.bySeverity?.error || 0;
  const criticalCount = signals.telemetry.bySeverity?.critical || 0;

  if (criticalCount > 0) {
    anomalies.push({
      type: 'critical_telemetry',
      severity: 'critical',
      message: `${criticalCount} critical telemetry event(s) detected.`
    });
  }

  if (errorCount > 3) {
    anomalies.push({
      type: 'error_spike',
      severity: 'error',
      message: `${errorCount} error telemetry event(s) detected.`
    });
  }

  for (const item of anomalies) {
    recordTelemetry({
      type: 'anomaly',
      name: item.type,
      severity: item.severity,
      metadata: item
    });
  }

  return {
    generatedAt: now(),
    count: anomalies.length,
    anomalies
  };
}

function observabilityDashboard(input = {}) {
  const signals = collectSystemSignals(input);
  const healthScore = computeHealthScore(signals);
  const anomalies = detectAnomalies({ ...input, signals });

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Observability Dashboard',
    healthScore,
    health: healthLabel(healthScore),
    anomalies: anomalies.count,
    signals,
    telemetry: telemetrySummary(input),
    latestTelemetry: listTelemetry({ limit: input.limit || 20 }),
    latestTraces: listTraces({ limit: input.limit || 20 })
  };
}

function observabilityReport(input = {}) {
  const dashboard = observabilityDashboard(input);

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Observability & Telemetry Report',
    dashboard,
    recommendations:
      dashboard.healthScore >= 95
        ? ['Continue normal monitoring.']
        : [
            'Review anomaly list.',
            'Run certification validation.',
            'Run self-healing in safe_repair mode.'
          ]
  };
}

function writeObservabilityReport(input = {}) {
  fs.mkdirSync(OBS_DOCS, { recursive: true });

  const report = observabilityReport(input);
  const jsonPath = path.join(OBS_DOCS, 'observability-report.json');
  const dashboardPath = path.join(OBS_DOCS, 'observability-dashboard.json');
  const telemetryPath = path.join(OBS_DOCS, 'telemetry-summary.json');

  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2));
  fs.writeFileSync(dashboardPath, JSON.stringify(report.dashboard, null, 2));
  fs.writeFileSync(telemetryPath, JSON.stringify(telemetrySummary(input), null, 2));

  return {
    generatedAt: now(),
    outputDir: OBS_DOCS,
    files: {
      report: jsonPath,
      dashboard: dashboardPath,
      telemetry: telemetryPath
    },
    health: report.dashboard.health,
    healthScore: report.dashboard.healthScore
  };
}

module.exports = {
  engine: 'secretIntelligenceObservabilityEngine',
  version: '1.0.0',
  initialized: true,

  TELEMETRY_TYPES,
  SEVERITY_LEVELS,

  recordTelemetry,
  listTelemetry,
  telemetrySummary,

  startTrace,
  addSpan,
  finishTrace,
  listTraces,

  benchmark,
  collectSystemSignals,
  computeHealthScore,
  healthLabel,
  detectAnomalies,

  observabilityDashboard,
  observabilityReport,
  writeObservabilityReport
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()

if "secretObservability:" not in s:
    s = s.replace(
        "  secretHealing: require('./secretIntelligenceSelfHealingEngine')",
        "  secretHealing: require('./secretIntelligenceSelfHealingEngine'),\n  secretObservability: require('./secretIntelligenceObservabilityEngine')"
    )

p.write_text(s)
PY

node -c src/services/taiCore/secretIntelligenceObservabilityEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-W19 installed successfully."
