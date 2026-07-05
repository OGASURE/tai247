#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-W15 : Secret Intelligence Workflow Orchestrator Engine =="

mkdir -p src/services/taiCore/secretIntelligenceWorkflowOrchestratorEngine

cat > src/services/taiCore/secretIntelligenceWorkflowOrchestratorEngine/index.js <<'JS'
'use strict';

const secretCopilot = require('../secretIntelligenceCopilotEngine');
const secretMemory = require('../secretIntelligenceMemoryEngine');
const secretReasoning = require('../secretIntelligenceReasoningEngine');
const secretPolicy = require('../secretIntelligencePolicyEngine');
const secretPrediction = require('../secretIntelligencePredictionEngine');
const secretOptimization = require('../secretIntelligenceOptimizationEngine');
const secretPlanning = require('../secretIntelligencePlanningEngine');
const secretAutonomous = require('../secretIntelligenceAutonomousEngine');
const secretMonitoring = require('../secretIntelligenceMonitoringEngine');
const secretScheduler = require('../secretIntelligenceSchedulerEngine');
const secretExecutive = require('../secretIntelligenceExecutiveCommandEngine');
const secretDelivery = require('../secretIntelligenceDeliveryRouterEngine');
const secretChannels = require('../secretIntelligenceChannelAdapterEngine');
const secretActions = require('../secretIntelligenceActionOrchestrationEngine');
const audit = require('../auditEngine');

const WORKFLOW_MODES = [
  'inspect',
  'advise',
  'forecast',
  'optimize',
  'plan',
  'simulate',
  'execute',
  'recover',
  'deliver',
  'full'
];

const WORKFLOW_STATUS = [
  'created',
  'running',
  'completed',
  'blocked',
  'approval_required',
  'failed'
];

const workflowHistory = [];
const MAX_HISTORY = 500;

function now() {
  return new Date().toISOString();
}

function id(prefix = 'workflow') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function normalize(value = '') {
  return String(value || '').trim().toLowerCase();
}

function withTimeout(promise, label = 'operation', ms = 15000) {
  return Promise.race([
    promise,
    new Promise(resolve => {
      setTimeout(() => resolve({ error: `${label}_timeout`, timedOut: true }), ms);
    })
  ]);
}

function recordWorkflow(row = {}) {
  const record = {
    id: row.id || id('workflow_record'),
    createdAt: now(),
    ...row
  };

  workflowHistory.push(record);
  while (workflowHistory.length > MAX_HISTORY) workflowHistory.shift();

  return record;
}

function listWorkflowHistory(input = {}) {
  const limit = Number(input.limit || 50);
  let rows = workflowHistory.slice();

  if (input.status) rows = rows.filter(r => r.status === normalize(input.status));
  if (input.mode) rows = rows.filter(r => r.mode === normalize(input.mode));
  if (input.workflowId || input.workflow_id) {
    const workflowId = input.workflowId || input.workflow_id;
    rows = rows.filter(r => r.workflowId === workflowId || r.id === workflowId);
  }

  return rows.slice(-limit).reverse();
}

function resolveWorkflowMode(input = {}) {
  const mode = normalize(input.mode || input.workflowMode || input.workflow_mode);

  if (WORKFLOW_MODES.includes(mode)) return mode;

  const query = normalize(input.query || input.message || input.intent || '');

  if (query.includes('recover') || query.includes('repair') || query.includes('fix')) return 'recover';
  if (query.includes('execute') || query.includes('run action')) return 'execute';
  if (query.includes('deliver') || query.includes('send')) return 'deliver';
  if (query.includes('plan')) return 'plan';
  if (query.includes('simulate') || query.includes('dry run')) return 'simulate';
  if (query.includes('forecast') || query.includes('predict')) return 'forecast';
  if (query.includes('optimize')) return 'optimize';
  if (query.includes('inspect') || query.includes('status') || query.includes('health')) return 'inspect';

  return 'full';
}

async function collectWorkflowContext(input = {}) {
  const [
    monitoring,
    executive,
    memory,
    channelDashboard
  ] = await Promise.all([
    withTimeout(secretMonitoring.monitoringReport({ ...input, skipSnapshot: true }), 'monitoring_report', 8000),
    withTimeout(secretExecutive.executiveCommandCenter(input), 'executive_command', 12000),
    withTimeout(Promise.resolve(secretMemory.memorySummary(input)), 'memory_summary', 3000),
    withTimeout(Promise.resolve(secretChannels.channelAdapterDashboard()), 'channel_dashboard', 3000)
  ]);

  return {
    generatedAt: now(),
    mode: resolveWorkflowMode(input),
    monitoring,
    executive,
    memory,
    channels: channelDashboard
  };
}

function step(name, status, output = null, error = null) {
  return {
    name,
    status,
    completedAt: now(),
    output,
    error
  };
}

async function runStep(steps, name, fn) {
  try {
    const output = await fn();
    steps.push(step(name, output?.error ? 'failed' : 'completed', output, output?.error || null));
    return output;
  } catch (error) {
    const output = { error: error.message };
    steps.push(step(name, 'failed', output, error.message));
    return output;
  }
}

async function runWorkflow(input = {}) {
  const workflowId = input.workflowId || input.workflow_id || id('secret_workflow');
  const mode = resolveWorkflowMode(input);
  const startedAt = now();
  const steps = [];

  let status = 'running';
  let final = null;

  secretMonitoring.publishEvent({
    type: 'secret.workflow.started',
    category: 'system',
    level: 'notice',
    message: `Secret workflow started: ${mode}.`,
    metadata: { workflowId, mode }
  });

  const context = input.context || await runStep(steps, 'collect_context', () =>
    collectWorkflowContext(input)
  );

  if (mode === 'inspect') {
    final = await runStep(steps, 'executive_dashboard', () =>
      secretExecutive.executiveDashboard({ ...input, context })
    );
  }

  if (mode === 'advise') {
    final = await runStep(steps, 'copilot_answer', () =>
      secretCopilot.answer({
        ...input,
        query: input.query || 'advise on secret intelligence status'
      })
    );
  }

  if (mode === 'forecast') {
    final = await runStep(steps, 'prediction_forecast', () =>
      secretPrediction.executiveForecast(input)
    );
  }

  if (mode === 'optimize') {
    final = await runStep(steps, 'optimization_report', () =>
      secretOptimization.optimizationReport(input)
    );
  }

  if (mode === 'plan') {
    final = await runStep(steps, 'planning_brief', () =>
      secretPlanning.executionBrief(input)
    );
  }

  if (mode === 'simulate') {
    final = await runStep(steps, 'action_simulation', () =>
      secretActions.simulateAction(input)
    );
  }

  if (mode === 'execute') {
    final = await runStep(steps, 'execute_action', () =>
      secretActions.executeAction({
        ...input,
        approved: input.approved === true
      })
    );
  }

  if (mode === 'recover') {
    final = await runStep(steps, 'run_recovery', () =>
      secretActions.runRecovery({
        ...input,
        approved: input.approved === true
      })
    );
  }

  if (mode === 'deliver') {
    final = await runStep(steps, 'route_command', () =>
      secretDelivery.routeCommand({
        ...input,
        channels: input.channels || input.deliveryChannels || ['dashboard', 'api']
      })
    );
  }

  if (mode === 'full') {
    const forecast = await runStep(steps, 'forecast', () =>
      secretPrediction.executiveForecast(input)
    );

    const optimization = await runStep(steps, 'optimize', () =>
      secretOptimization.optimizationReport({ ...input, forecast })
    );

    const planning = await runStep(steps, 'plan', () =>
      secretPlanning.executionBrief({ ...input, optimization })
    );

    const simulation = await runStep(steps, 'simulate_action', () =>
      secretActions.simulateAction({ ...input, planning, optimization })
    );

    const executive = await runStep(steps, 'executive_command', () =>
      secretExecutive.executiveCommandCenter({ ...input })
    );

    const delivery = input.deliver === true
      ? await runStep(steps, 'deliver', () =>
          secretDelivery.routeCommand({
            ...input,
            command: executive,
            channels: input.channels || input.deliveryChannels || ['dashboard', 'api']
          })
        )
      : { skipped: true, reason: 'delivery_not_requested' };

    final = {
      forecast,
      optimization,
      planning,
      simulation,
      executive,
      delivery
    };
  }

  const failed = steps.some(s => s.status === 'failed');
  const approvalRequired =
    final?.approvalRequired === true ||
    final?.status === 'approval_required' ||
    steps.some(s => s.output?.approvalRequired === true || s.output?.status === 'approval_required');

  status = failed
    ? 'failed'
    : approvalRequired
      ? 'approval_required'
      : 'completed';

  const record = recordWorkflow({
    workflowId,
    mode,
    status,
    startedAt,
    finishedAt: now(),
    stepCount: steps.length,
    steps: steps.map(s => ({
      name: s.name,
      status: s.status,
      error: s.error || null
    }))
  });

  audit.recordSecurityEvent({
    entityType: 'secret_workflow_orchestrator',
    entityId: workflowId,
    action: `secret.workflow.${status}`,
    summary: `Secret workflow ${status}: ${mode}.`,
    metadata: {
      workflowId,
      mode,
      status,
      stepCount: steps.length
    }
  }).catch(() => null);

  secretMonitoring.publishEvent({
    type: `secret.workflow.${status}`,
    category: 'system',
    level: status === 'completed' ? 'notice' : status === 'approval_required' ? 'warning' : 'error',
    message: `Secret workflow ${status}: ${mode}.`,
    metadata: { workflowId, mode, status }
  });

  return {
    id: workflowId,
    generatedAt: now(),
    mode,
    status,
    startedAt,
    finishedAt: now(),
    steps,
    final,
    record
  };
}

async function routeIntent(input = {}) {
  const mode = resolveWorkflowMode(input);
  return runWorkflow({
    ...input,
    mode
  });
}

async function runOperationalCycle(input = {}) {
  const cycleId = input.cycleId || input.cycle_id || id('ops_cycle');

  const monitor = await runWorkflow({
    ...input,
    workflowId: `${cycleId}_monitor`,
    mode: 'inspect'
  });

  const full = await runWorkflow({
    ...input,
    workflowId: `${cycleId}_full`,
    mode: 'full',
    deliver: input.deliver === true
  });

  const dueSchedules = input.runSchedules === false
    ? { skipped: true }
    : await secretScheduler.runDueSchedules(input);

  return {
    generatedAt: now(),
    cycleId,
    monitor,
    full,
    dueSchedules
  };
}

async function workflowDashboard(input = {}) {
  const rows = listWorkflowHistory({ limit: input.limit || 50 });
  const byStatus = {};
  const byMode = {};

  for (const row of rows) {
    byStatus[row.status] = (byStatus[row.status] || 0) + 1;
    byMode[row.mode] = (byMode[row.mode] || 0) + 1;
  }

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Workflow Orchestrator Dashboard',
    total: rows.length,
    byStatus,
    byMode,
    recent: rows.slice(0, Number(input.limit || 20))
  };
}

async function workflowReport(input = {}) {
  const dashboard = await workflowDashboard(input);
  const context = input.includeContext === false
    ? null
    : await collectWorkflowContext(input);

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Workflow Orchestrator Report',
    dashboard,
    context
  };
}

module.exports = {
  engine: 'secretIntelligenceWorkflowOrchestratorEngine',
  version: '1.0.0',
  initialized: true,

  WORKFLOW_MODES,
  WORKFLOW_STATUS,

  resolveWorkflowMode,
  collectWorkflowContext,
  runWorkflow,
  routeIntent,
  runOperationalCycle,

  recordWorkflow,
  listWorkflowHistory,
  workflowDashboard,
  workflowReport
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()

if "secretWorkflow:" not in s:
    s = s.replace(
        "  secretActions: require('./secretIntelligenceActionOrchestrationEngine')",
        "  secretActions: require('./secretIntelligenceActionOrchestrationEngine'),\n  secretWorkflow: require('./secretIntelligenceWorkflowOrchestratorEngine')"
    )

p.write_text(s)
PY

node -c src/services/taiCore/secretIntelligenceWorkflowOrchestratorEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-W15 installed successfully."
