#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-W9 : Secret Intelligence Monitoring & Event Engine =="

mkdir -p src/services/taiCore/secretIntelligenceMonitoringEngine

cat > src/services/taiCore/secretIntelligenceMonitoringEngine/index.js <<'JS'
'use strict';

const secretAutonomous = require('../secretIntelligenceAutonomousEngine');
const secretPlanning = require('../secretIntelligencePlanningEngine');
const secretOptimization = require('../secretIntelligenceOptimizationEngine');
const secretPrediction = require('../secretIntelligencePredictionEngine');
const secretMemory = require('../secretIntelligenceMemoryEngine');
const credentialHealth = require('../credentialHealthEngine');
const secretDashboard = require('../secretOperationsDashboardEngine');
const secretGovernance = require('../secretGovernanceEngine');
const secretCompliance = require('../secretComplianceEngine');
const secretRisk = require('../secretRiskIntelligenceEngine');
const secretIncidents = require('../secretIncidentEngine');
const aiProviders = require('../aiProviderNeutralityEngine');
const secretFailover = require('../secretFailoverEngine');
const copilotKernel = require('../copilotKernelEngine');
const audit = require('../auditEngine');
const notifications = require('../notificationEngine');

const EVENT_LEVELS = [
  'trace',
  'debug',
  'info',
  'notice',
  'warning',
  'error',
  'critical',
  'emergency'
];

const EVENT_CATEGORIES = [
  'credential',
  'provider',
  'prediction',
  'optimization',
  'planning',
  'autonomous',
  'policy',
  'memory',
  'learning',
  'incident',
  'governance',
  'compliance',
  'rotation',
  'vault',
  'audit',
  'notification',
  'copilot',
  'system'
];

const eventHistory = [];
const subscribers = new Map();
const MAX_HISTORY = 1000;

function now() {
  return new Date().toISOString();
}

function id(prefix = 'evt') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function normalize(value = '') {
  return String(value || '').trim().toLowerCase();
}

function withTimeout(promise, label = 'operation', ms = 7000) {
  return Promise.race([
    promise,
    new Promise(resolve => {
      setTimeout(() => resolve({ error: `${label}_timeout`, timedOut: true }), ms);
    })
  ]);
}

function publishEvent(input = {}) {
  const event = {
    id: input.id || id('secret_evt'),
    timestamp: input.timestamp || now(),
    type: input.type || input.eventType || 'secret.event',
    category: EVENT_CATEGORIES.includes(normalize(input.category)) ? normalize(input.category) : 'system',
    level: EVENT_LEVELS.includes(normalize(input.level)) ? normalize(input.level) : 'info',
    source: input.source || 'secretIntelligenceMonitoringEngine',
    message: input.message || input.summary || input.type || 'Secret intelligence event',
    organizationId: input.organizationId || input.organization_id || null,
    metadata: input.metadata || {}
  };

  eventHistory.push(event);
  while (eventHistory.length > MAX_HISTORY) eventHistory.shift();

  for (const [subscriberId, sub] of subscribers.entries()) {
    const categoryOk = !sub.categories?.length || sub.categories.includes(event.category);
    const levelOk = !sub.levels?.length || sub.levels.includes(event.level);
    const typeOk = !sub.types?.length || sub.types.includes(event.type);

    if (categoryOk && levelOk && typeOk) {
      Promise.resolve()
        .then(() => sub.handler(event))
        .catch(() => null);
    }
  }

  copilotKernel.emitEvent('secret.monitoring.event', event);

  return event;
}

function subscribe(input = {}) {
  const subscriberId = input.id || id('sub');

  subscribers.set(subscriberId, {
    id: subscriberId,
    categories: Array.isArray(input.categories) ? input.categories.map(normalize) : [],
    levels: Array.isArray(input.levels) ? input.levels.map(normalize) : [],
    types: Array.isArray(input.types) ? input.types : [],
    handler: typeof input.handler === 'function' ? input.handler : () => null,
    createdAt: now()
  });

  return {
    subscribed: true,
    subscriberId
  };
}

function unsubscribe(subscriberId) {
  return {
    unsubscribed: subscribers.delete(subscriberId),
    subscriberId
  };
}

function listEvents(input = {}) {
  const limit = Number(input.limit || 50);
  let rows = eventHistory.slice();

  if (input.category) rows = rows.filter(e => e.category === normalize(input.category));
  if (input.level) rows = rows.filter(e => e.level === normalize(input.level));
  if (input.type) rows = rows.filter(e => e.type === input.type);

  return rows.slice(-limit).reverse();
}

function eventSummary(input = {}) {
  const rows = listEvents({ limit: input.limit || MAX_HISTORY });
  const byLevel = {};
  const byCategory = {};
  const byType = {};

  for (const e of rows) {
    byLevel[e.level] = (byLevel[e.level] || 0) + 1;
    byCategory[e.category] = (byCategory[e.category] || 0) + 1;
    byType[e.type] = (byType[e.type] || 0) + 1;
  }

  return {
    generatedAt: now(),
    total: rows.length,
    subscribers: subscribers.size,
    byLevel,
    byCategory,
    byType,
    recent: rows.slice(0, 10)
  };
}

async function collectMonitoringSnapshot(input = {}) {
  const [
    health,
    dashboard,
    governance,
    compliance,
    risk,
    incidents,
    prediction,
    optimization,
    planning,
    autonomous,
    failover
  ] = await Promise.all([
    withTimeout(credentialHealth.checkAllCredentials(input), 'credential_health'),
    withTimeout(secretDashboard.dashboardSummary(input), 'dashboard_summary'),
    withTimeout(secretGovernance.lifecycleReport(input), 'governance'),
    withTimeout(secretCompliance.complianceReport(input), 'compliance'),
    withTimeout(secretRisk.riskReport(input), 'risk'),
    withTimeout(secretIncidents.incidentReport(input), 'incidents'),
    withTimeout(secretPrediction.executiveForecast(input), 'prediction'),
    withTimeout(secretOptimization.optimizationReport(input), 'optimization'),
    withTimeout(secretPlanning.executionBrief(input), 'planning'),
    withTimeout(secretAutonomous.autonomousBrief(input), 'autonomous'),
    withTimeout(secretFailover.failoverHealth(input), 'failover')
  ]);

  return {
    generatedAt: now(),
    health,
    dashboard,
    governance,
    compliance,
    risk,
    incidents,
    prediction,
    optimization,
    planning,
    autonomous,
    failover,
    providers: aiProviders.providersList(),
    memory: secretMemory.memorySummary(input),
    kernelEvents: copilotKernel.listEvents({ limit: input.kernelLimit || 20 })
  };
}

function levelFromRisk(value = 0) {
  const score = Number(value || 0);
  if (score >= 90) return 'emergency';
  if (score >= 75) return 'critical';
  if (score >= 50) return 'warning';
  return 'info';
}

function deriveEvents(snapshot = {}, input = {}) {
  const events = [];

  const missing = snapshot.health?.summary?.missing || 0;
  if (missing > 0) {
    events.push({
      type: 'secret.credential.missing',
      category: 'credential',
      level: 'critical',
      message: `${missing} credential(s) missing.`,
      metadata: { missing }
    });
  }

  const ready =
    snapshot.dashboard?.scorecard?.ready === true ||
    snapshot.governance?.operationalReadiness?.ready === true;

  if (!ready) {
    events.push({
      type: 'secret.readiness.blocked',
      category: 'governance',
      level: 'warning',
      message: 'Secret platform readiness is blocked.',
      metadata: {
        dashboardReady: snapshot.dashboard?.scorecard?.ready,
        governanceReady: snapshot.governance?.operationalReadiness?.ready
      }
    });
  }

  const nonCompliant = snapshot.compliance?.vault?.nonCompliant || 0;
  if (nonCompliant > 0) {
    events.push({
      type: 'secret.compliance.violation',
      category: 'compliance',
      level: 'critical',
      message: `${nonCompliant} non-compliant secret(s) detected.`,
      metadata: { nonCompliant }
    });
  }

  const predictionRisk = snapshot.prediction?.overallRisk || 0;
  if (predictionRisk >= Number(input.predictionThreshold || 50)) {
    events.push({
      type: 'secret.prediction.threshold',
      category: 'prediction',
      level: levelFromRisk(predictionRisk),
      message: `Prediction risk threshold crossed: ${predictionRisk}.`,
      metadata: {
        risk: predictionRisk,
        trajectory: snapshot.prediction?.trajectory
      }
    });
  }

  if (snapshot.autonomous?.ready === true) {
    events.push({
      type: 'secret.autonomous.ready',
      category: 'autonomous',
      level: 'notice',
      message: 'Autonomous engine reports ready state.',
      metadata: {
        planId: snapshot.autonomous?.planId,
        mode: snapshot.autonomous?.mode
      }
    });
  }

  const degradedProviders = (snapshot.providers || [])
    .filter(p => p.enabled === false || ['maintenance', 'disabled'].includes(p.mode));

  if (degradedProviders.length) {
    events.push({
      type: 'secret.provider.degraded',
      category: 'provider',
      level: 'warning',
      message: `${degradedProviders.length} provider(s) degraded.`,
      metadata: {
        providers: degradedProviders.map(p => ({ id: p.id, mode: p.mode, enabled: p.enabled }))
      }
    });
  }

  return events;
}

async function monitorOnce(input = {}) {
  const snapshot = await collectMonitoringSnapshot(input);
  const derived = deriveEvents(snapshot, input);
  const published = derived.map(e => publishEvent({
    ...e,
    source: 'monitorOnce',
    organizationId: input.organizationId || input.organization_id || null
  }));

  audit.recordSecurityEvent({
    entityType: 'secret_monitoring',
    action: 'secret.monitoring.snapshot',
    summary: `Secret monitoring snapshot completed with ${published.length} event(s).`,
    organizationId: input.organizationId || input.organization_id || null,
    metadata: {
      eventCount: published.length,
      eventTypes: published.map(e => e.type)
    }
  }).catch(() => null);

  return {
    generatedAt: now(),
    snapshot,
    events: published,
    summary: eventSummary()
  };
}

function detectEventStorm(input = {}) {
  const windowMs = Number(input.windowMs || 60000);
  const threshold = Number(input.threshold || 20);
  const since = Date.now() - windowMs;

  const recent = eventHistory.filter(e => new Date(e.timestamp).getTime() >= since);
  const storm = recent.length >= threshold;

  return {
    generatedAt: now(),
    storm,
    count: recent.length,
    threshold,
    windowMs
  };
}

function detectRepeatedFailures(input = {}) {
  const limit = Number(input.limit || 100);
  const rows = listEvents({ limit }).filter(e =>
    ['error', 'critical', 'emergency'].includes(e.level)
  );

  const byType = {};
  for (const e of rows) byType[e.type] = (byType[e.type] || 0) + 1;

  const repeated = Object.entries(byType)
    .filter(([, count]) => count >= Number(input.threshold || 3))
    .map(([type, count]) => ({ type, count }));

  return {
    generatedAt: now(),
    repeated,
    count: repeated.length
  };
}

async function notifyCriticalEvents(input = {}) {
  const rows = listEvents({ limit: input.limit || 20 })
    .filter(e => ['critical', 'emergency'].includes(e.level));

  if ((input.targetMemberId || input.target_member_id) && rows.length) {
    await notifications.dispatch({
      targetMemberId: input.targetMemberId || input.target_member_id,
      title: 'Critical Secret Intelligence Events',
      body: `${rows.length} critical/emergency event(s) detected.`,
      notificationType: 'secret_monitoring_critical',
      metadata: { events: rows }
    }).catch(() => null);
  }

  return {
    generatedAt: now(),
    notified: rows.length > 0,
    events: rows
  };
}

async function monitoringReport(input = {}) {
  const run = input.skipSnapshot ? null : await monitorOnce(input);
  const summary = eventSummary(input);
  const storm = detectEventStorm(input);
  const repeatedFailures = detectRepeatedFailures(input);

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Monitoring & Event Report',
    snapshotGenerated: Boolean(run),
    summary,
    storm,
    repeatedFailures,
    latestEvents: listEvents({ limit: input.limit || 10 })
  };
}

function monitoringDashboard(input = {}) {
  return {
    generatedAt: now(),
    title: 'Secret Intelligence Event Dashboard',
    summary: eventSummary(input),
    storm: detectEventStorm(input),
    repeatedFailures: detectRepeatedFailures(input),
    subscribers: subscribers.size,
    latestEvents: listEvents({ limit: input.limit || 20 })
  };
}

function heartbeat(input = {}) {
  return publishEvent({
    type: 'secret.monitoring.heartbeat',
    category: 'system',
    level: 'info',
    source: 'heartbeat',
    message: 'Secret monitoring heartbeat.',
    organizationId: input.organizationId || input.organization_id || null,
    metadata: {
      subscribers: subscribers.size,
      history: eventHistory.length
    }
  });
}

module.exports = {
  engine: 'secretIntelligenceMonitoringEngine',
  version: '1.0.0',
  initialized: true,

  EVENT_LEVELS,
  EVENT_CATEGORIES,

  publishEvent,
  subscribe,
  unsubscribe,
  listEvents,
  eventSummary,
  collectMonitoringSnapshot,
  deriveEvents,
  monitorOnce,
  detectEventStorm,
  detectRepeatedFailures,
  notifyCriticalEvents,
  monitoringReport,
  monitoringDashboard,
  heartbeat
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()

if "secretMonitoring:" not in s:
    s = s.replace(
        "  secretAutonomous: require('./secretIntelligenceAutonomousEngine')",
        "  secretAutonomous: require('./secretIntelligenceAutonomousEngine'),\n  secretMonitoring: require('./secretIntelligenceMonitoringEngine')"
    )

p.write_text(s)
PY

node -c src/services/taiCore/secretIntelligenceMonitoringEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-W9 installed successfully."
