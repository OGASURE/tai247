#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-W11 : Secret Intelligence Executive Command Center Engine =="

mkdir -p src/services/taiCore/secretIntelligenceExecutiveCommandEngine

cat > src/services/taiCore/secretIntelligenceExecutiveCommandEngine/index.js <<'JS'
'use strict';

const secretScheduler = require('../secretIntelligenceSchedulerEngine');
const secretMonitoring = require('../secretIntelligenceMonitoringEngine');
const secretAutonomous = require('../secretIntelligenceAutonomousEngine');
const secretPlanning = require('../secretIntelligencePlanningEngine');
const secretOptimization = require('../secretIntelligenceOptimizationEngine');
const secretPrediction = require('../secretIntelligencePredictionEngine');
const secretPolicy = require('../secretIntelligencePolicyEngine');
const secretReasoning = require('../secretIntelligenceReasoningEngine');
const secretDashboard = require('../secretOperationsDashboardEngine');
const secretGovernance = require('../secretGovernanceEngine');
const secretCompliance = require('../secretComplianceEngine');
const secretRisk = require('../secretRiskIntelligenceEngine');
const secretIncidents = require('../secretIncidentEngine');
const secretMemory = require('../secretIntelligenceMemoryEngine');
const audit = require('../auditEngine');
const notifications = require('../notificationEngine');

const DELIVERY_CHANNELS = [
  'dashboard',
  'api',
  'whatsapp',
  'telegram',
  'email',
  'sms',
  'in_app'
];

const COMMAND_LEVELS = [
  'snapshot',
  'brief',
  'executive',
  'critical',
  'board'
];

function now() {
  return new Date().toISOString();
}

function id(prefix = 'exec_cmd') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function normalize(value = '') {
  return String(value || '').trim().toLowerCase();
}

function withTimeout(promise, label = 'operation', ms = 8000) {
  return Promise.race([
    promise,
    new Promise(resolve => {
      setTimeout(() => resolve({ error: `${label}_timeout`, timedOut: true }), ms);
    })
  ]);
}

function scoreHealth(input = {}) {
  const readiness =
    input.ops?.scorecard?.ready === true ||
    input.governance?.operationalReadiness?.ready === true;

  const complianceScore =
    input.ops?.scorecard?.complianceScore ??
    input.compliance?.score ??
    100;

  const predictionRisk =
    input.prediction?.overallRisk ??
    input.prediction?.forecast?.overallRisk ??
    0;

  const criticalEvents =
    input.monitoring?.summary?.byLevel?.critical || 0;

  let score = 100;
  if (!readiness) score -= 30;
  score -= Math.max(0, 100 - Number(complianceScore || 100)) * 0.4;
  score -= Number(predictionRisk || 0) * 0.3;
  score -= criticalEvents * 10;

  return Math.max(0, Math.min(100, Math.round(score)));
}

function healthLabel(score = 0) {
  if (score >= 85) return 'healthy';
  if (score >= 65) return 'watch';
  if (score >= 40) return 'degraded';
  return 'critical';
}

async function collectExecutiveSignals(input = {}) {
  const [
    scheduler,
    monitoring,
    autonomous,
    planning,
    optimization,
    prediction,
    policy,
    reasoning,
    ops,
    governance,
    compliance,
    risk,
    incidents
  ] = await Promise.all([
    withTimeout(secretScheduler.schedulerDashboard(input), 'scheduler_dashboard'),
    withTimeout(Promise.resolve(secretMonitoring.monitoringDashboard(input)), 'monitoring_dashboard'),
    withTimeout(secretAutonomous.autonomousBrief(input), 'autonomous_brief'),
    withTimeout(secretPlanning.executionBrief(input), 'planning_brief'),
    withTimeout(secretOptimization.optimizationReport(input), 'optimization_report'),
    withTimeout(secretPrediction.executiveForecast(input), 'prediction_forecast'),
    withTimeout(secretPolicy.policyReport(input), 'policy_report'),
    withTimeout(secretReasoning.executiveReasoning(input), 'reasoning_report'),
    withTimeout(secretDashboard.dashboardSummary(input), 'ops_dashboard'),
    withTimeout(secretGovernance.lifecycleReport(input), 'governance_lifecycle'),
    withTimeout(secretCompliance.complianceReport(input), 'compliance_report'),
    withTimeout(secretRisk.riskReport(input), 'risk_report'),
    withTimeout(secretIncidents.incidentReport(input), 'incident_report')
  ]);

  const memory = secretMemory.memorySummary(input);
  const learning = secretMemory.learningPatterns({ limit: input.learningLimit || 10 });

  return {
    generatedAt: now(),
    scheduler,
    monitoring,
    autonomous,
    planning,
    optimization,
    prediction,
    policy,
    reasoning,
    ops,
    governance,
    compliance,
    risk,
    incidents,
    memory,
    learning
  };
}

function executiveSummary(signals = {}) {
  const score = scoreHealth(signals);

  return {
    generatedAt: now(),
    healthScore: score,
    health: healthLabel(score),
    readiness:
      signals.ops?.scorecard?.ready === true ||
      signals.governance?.operationalReadiness?.ready === true,
    complianceScore:
      signals.ops?.scorecard?.complianceScore ??
      signals.compliance?.score ??
      null,
    predictionRisk:
      signals.prediction?.overallRisk ??
      signals.prediction?.forecast?.overallRisk ??
      null,
    autonomousReady: signals.autonomous?.ready === true,
    scheduler: {
      schedules: signals.scheduler?.scheduleCount || 0,
      due: signals.scheduler?.dueCount || 0,
      failures: signals.scheduler?.failureCount || 0
    },
    monitoring: {
      events: signals.monitoring?.summary?.total || 0,
      critical: signals.monitoring?.summary?.byLevel?.critical || 0,
      emergency: signals.monitoring?.summary?.byLevel?.emergency || 0
    },
    action: {
      optimized: signals.optimization?.selected?.action || null,
      planned: signals.planning?.selectedAction || null,
      approvalRequired:
        signals.optimization?.approvalRequired === true ||
        signals.planning?.approvalRequired === true ||
        signals.autonomous?.approvalRequired === true
    }
  };
}

function executivePriorities(signals = {}) {
  const priorities = [];

  if (signals.monitoring?.summary?.byLevel?.critical || signals.monitoring?.summary?.byLevel?.emergency) {
    priorities.push({
      priority: 100,
      title: 'Review critical monitoring events',
      action: 'review_critical_events',
      reason: 'Critical or emergency events exist in the monitoring stream.'
    });
  }

  if (signals.scheduler?.dueCount > 0) {
    priorities.push({
      priority: 85,
      title: 'Run due continuous operations schedules',
      action: 'run_due_schedules',
      reason: `${signals.scheduler.dueCount} schedule(s) are due.`
    });
  }

  if (signals.prediction?.overallRisk >= 50) {
    priorities.push({
      priority: 80,
      title: 'Review elevated forecast risk',
      action: 'review_prediction_forecast',
      reason: `Prediction risk is ${signals.prediction.overallRisk}.`
    });
  }

  if (signals.optimization?.selected) {
    priorities.push({
      priority: 70,
      title: 'Review optimized action',
      action: signals.optimization.selected.action,
      reason: signals.optimization.explanation || 'Optimization engine selected a recommended action.'
    });
  }

  if (signals.autonomous?.ready === true) {
    priorities.push({
      priority: 65,
      title: 'Review autonomous readiness',
      action: 'review_autonomous_readiness',
      reason: 'Autonomous engine reports ready state.'
    });
  }

  if (!priorities.length) {
    priorities.push({
      priority: 30,
      title: 'Continue monitoring',
      action: 'monitor',
      reason: 'No urgent executive action detected.'
    });
  }

  return priorities.sort((a, b) => b.priority - a.priority);
}

async function executiveCommandCenter(input = {}) {
  const signals = input.signals || await collectExecutiveSignals(input);
  const summary = executiveSummary(signals);
  const priorities = executivePriorities(signals);

  const command = {
    id: input.commandId || input.command_id || id(),
    generatedAt: now(),
    level: input.level || 'executive',
    title: 'Secret Intelligence Executive Command Center',
    summary,
    priorities,
    signals,
    channels: DELIVERY_CHANNELS,
    apiPayload: null
  };

  command.apiPayload = {
    id: command.id,
    generatedAt: command.generatedAt,
    title: command.title,
    health: summary.health,
    healthScore: summary.healthScore,
    readiness: summary.readiness,
    predictionRisk: summary.predictionRisk,
    approvalRequired: summary.action.approvalRequired,
    topPriority: priorities[0] || null,
    priorities: priorities.slice(0, Number(input.priorityLimit || 5))
  };

  audit.recordSecurityEvent({
    entityType: 'secret_executive_command_center',
    entityId: command.id,
    action: 'secret.executive.command.generated',
    summary: `Executive command generated: ${summary.health} (${summary.healthScore}).`,
    organizationId: input.organizationId || input.organization_id || null,
    metadata: command.apiPayload
  }).catch(() => null);

  secretMemory.remember({
    ...input,
    type: 'executive_command',
    topic: 'secret_executive_command',
    importance: summary.healthScore < 50 ? 90 : 65,
    content: `Executive command center generated. Health=${summary.health}; score=${summary.healthScore}.`,
    metadata: command.apiPayload
  });

  return command;
}

function formatForChannel(command = {}, channel = 'dashboard') {
  const c = normalize(channel);
  const summary = command.summary || {};
  const top = command.priorities?.[0];

  const text =
`Secret Intelligence Command Center
Health: ${summary.health || 'unknown'} (${summary.healthScore ?? 'n/a'})
Ready: ${summary.readiness === true ? 'yes' : 'no'}
Prediction Risk: ${summary.predictionRisk ?? 'n/a'}
Top Action: ${top?.title || 'None'}
Reason: ${top?.reason || 'No reason supplied.'}`;

  if (c === 'api' || c === 'dashboard') {
    return {
      channel: c,
      format: 'json',
      payload: c === 'api' ? command.apiPayload : command
    };
  }

  if (['whatsapp', 'telegram', 'sms'].includes(c)) {
    return {
      channel: c,
      format: 'text',
      payload: text
    };
  }

  if (c === 'email') {
    return {
      channel: c,
      format: 'email',
      payload: {
        subject: `Secret Intelligence: ${summary.health || 'status'} (${summary.healthScore ?? 'n/a'})`,
        body: text,
        metadata: command.apiPayload
      }
    };
  }

  return {
    channel: c || 'in_app',
    format: 'notification',
    payload: {
      title: 'Secret Intelligence Command Center',
      body: text,
      metadata: command.apiPayload
    }
  };
}

async function deliverCommand(input = {}) {
  const command = input.command || await executiveCommandCenter(input);
  const channels = input.channels || input.deliveryChannels || ['dashboard'];
  const deliveries = [];

  for (const channel of channels) {
    const formatted = formatForChannel(command, channel);

    if (channel === 'in_app' || channel === 'dashboard') {
      if (input.targetMemberId || input.target_member_id) {
        await notifications.dispatch({
          targetMemberId: input.targetMemberId || input.target_member_id,
          title: 'Secret Executive Command',
          body: formatted.format === 'text' ? formatted.payload : command.apiPayload?.topPriority?.title || command.title,
          notificationType: 'secret_executive_command',
          metadata: formatted.payload
        }).catch(() => null);
      }
    }

    deliveries.push({
      channel,
      format: formatted.format,
      delivered: ['dashboard', 'api'].includes(channel) ? true : Boolean(input.targetMemberId || input.target_member_id),
      output: formatted
    });
  }

  return {
    generatedAt: now(),
    commandId: command.id,
    deliveries
  };
}

async function executiveApi(input = {}) {
  const command = await executiveCommandCenter({
    ...input,
    level: 'api'
  });

  return command.apiPayload;
}

async function executiveBrief(input = {}) {
  const command = await executiveCommandCenter({
    ...input,
    level: 'brief'
  });

  return {
    generatedAt: now(),
    title: command.title,
    summary: command.summary,
    topPriorities: command.priorities.slice(0, Number(input.limit || 5))
  };
}

async function executiveDashboard(input = {}) {
  const command = await executiveCommandCenter({
    ...input,
    level: 'dashboard'
  });

  return {
    generatedAt: now(),
    title: command.title,
    health: command.summary,
    priorities: command.priorities,
    scheduler: command.signals.scheduler,
    monitoring: command.signals.monitoring,
    autonomous: command.signals.autonomous,
    planning: command.signals.planning,
    optimization: command.signals.optimization,
    prediction: command.signals.prediction
  };
}

module.exports = {
  engine: 'secretIntelligenceExecutiveCommandEngine',
  version: '1.0.0',
  initialized: true,

  DELIVERY_CHANNELS,
  COMMAND_LEVELS,

  collectExecutiveSignals,
  scoreHealth,
  healthLabel,
  executiveSummary,
  executivePriorities,

  executiveCommandCenter,
  formatForChannel,
  deliverCommand,
  executiveApi,
  executiveBrief,
  executiveDashboard
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()

if "secretExecutive:" not in s:
    s = s.replace(
        "  secretScheduler: require('./secretIntelligenceSchedulerEngine')",
        "  secretScheduler: require('./secretIntelligenceSchedulerEngine'),\n  secretExecutive: require('./secretIntelligenceExecutiveCommandEngine')"
    )

p.write_text(s)
PY

node -c src/services/taiCore/secretIntelligenceExecutiveCommandEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-W11 installed successfully."
