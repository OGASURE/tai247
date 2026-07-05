#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-W14 : Secret Intelligence Action Orchestration Engine =="

mkdir -p src/services/taiCore/secretIntelligenceActionOrchestrationEngine

cat > src/services/taiCore/secretIntelligenceActionOrchestrationEngine/index.js <<'JS'
'use strict';

const secretExecutive = require('../secretIntelligenceExecutiveCommandEngine');
const secretPlanning = require('../secretIntelligencePlanningEngine');
const secretOptimization = require('../secretIntelligenceOptimizationEngine');
const secretPolicy = require('../secretIntelligencePolicyEngine');
const secretMonitoring = require('../secretIntelligenceMonitoringEngine');
const secretScheduler = require('../secretIntelligenceSchedulerEngine');
const secretDelivery = require('../secretIntelligenceDeliveryRouterEngine');
const secretChannels = require('../secretIntelligenceChannelAdapterEngine');
const secretAutomation = require('../secretAutomationWorkflowEngine');
const secretFailover = require('../secretFailoverEngine');
const credentialHealth = require('../credentialHealthEngine');
const aiProviders = require('../aiProviderNeutralityEngine');
const approvals = require('../approvalEngine');
const audit = require('../auditEngine');
const secretMemory = require('../secretIntelligenceMemoryEngine');

const ACTION_TYPES = [
  'monitor',
  'run_health_scan',
  'run_due_schedules',
  'notify_critical_events',
  'repair_provider_chain',
  'prepare_provider_failover',
  'verify_credentials',
  'provision_missing_credentials',
  'rotate_secret',
  'run_maintenance',
  'reinitialize_channels',
  'route_executive_command',
  'pause_schedule',
  'resume_schedule',
  'disable_schedule'
];

const ACTION_STATUS = [
  'planned',
  'blocked',
  'approval_required',
  'executing',
  'completed',
  'failed',
  'rolled_back',
  'cancelled'
];

const actionHistoryStore = [];
const MAX_HISTORY = 500;

function now() {
  return new Date().toISOString();
}

function id(prefix = 'action') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function normalize(value = '') {
  return String(value || '').trim().toLowerCase();
}

function withTimeout(promise, label = 'operation', ms = 12000) {
  return Promise.race([
    promise,
    new Promise(resolve => {
      setTimeout(() => resolve({ error: `${label}_timeout`, timedOut: true }), ms);
    })
  ]);
}

function recordAction(row = {}) {
  const record = {
    id: row.id || id('action_record'),
    createdAt: now(),
    ...row
  };

  actionHistoryStore.push(record);
  while (actionHistoryStore.length > MAX_HISTORY) actionHistoryStore.shift();

  return record;
}

function listActionHistory(input = {}) {
  const limit = Number(input.limit || 50);
  let rows = actionHistoryStore.slice();

  if (input.status) rows = rows.filter(r => r.status === normalize(input.status));
  if (input.type) rows = rows.filter(r => r.type === normalize(input.type));
  if (input.actionId || input.action_id) {
    const actionId = input.actionId || input.action_id;
    rows = rows.filter(r => r.actionId === actionId || r.id === actionId);
  }

  return rows.slice(-limit).reverse();
}

async function collectActionContext(input = {}) {
  const [
    executive,
    planning,
    optimization,
    monitoring,
    channelDashboard,
    credentialReport,
    schedulerDashboard
  ] = await Promise.all([
    withTimeout(secretExecutive.executiveCommandCenter(input), 'executive_command', 10000),
    withTimeout(secretPlanning.executionBrief(input), 'planning_brief', 10000),
    withTimeout(secretOptimization.optimizationReport(input), 'optimization_report', 10000),
    withTimeout(secretMonitoring.monitoringReport({ ...input, skipSnapshot: true }), 'monitoring_report', 7000),
    withTimeout(Promise.resolve(secretChannels.channelAdapterDashboard()), 'channel_dashboard', 5000),
    withTimeout(credentialHealth.checkAllCredentials(input), 'credential_health', 10000),
    withTimeout(Promise.resolve(secretScheduler.schedulerDashboard(input)), 'scheduler_dashboard', 5000)
  ]);

  return {
    generatedAt: now(),
    executive,
    planning,
    optimization,
    monitoring,
    channels: channelDashboard,
    credentials: credentialReport,
    scheduler: schedulerDashboard
  };
}

function inferAction(input = {}, context = {}) {
  const requested = normalize(input.action || input.type || input.actionType || input.action_type);

  if (ACTION_TYPES.includes(requested)) return requested;

  const topAction =
    context.executive?.priorities?.[0]?.action ||
    context.executive?.apiPayload?.topPriority?.action ||
    context.optimization?.selected?.action ||
    '';

  const action = normalize(topAction);

  if (action.includes('schedule')) return 'run_due_schedules';
  if (action.includes('critical') || action.includes('event')) return 'notify_critical_events';
  if (action.includes('failover')) return 'prepare_provider_failover';
  if (action.includes('credential') && action.includes('missing')) return 'provision_missing_credentials';
  if (action.includes('credential')) return 'verify_credentials';
  if (action.includes('rotation') || action.includes('rotate')) return 'rotate_secret';
  if (action.includes('maintenance')) return 'run_maintenance';
  if (action.includes('channel')) return 'reinitialize_channels';

  return 'monitor';
}

function requiresApproval(actionType, input = {}, context = {}) {
  if (input.forceApproval || input.force_approval) return true;
  if (input.skipApproval || input.skip_approval) return false;

  if (['rotate_secret', 'provision_missing_credentials', 'repair_provider_chain', 'prepare_provider_failover'].includes(actionType)) {
    return true;
  }

  if (context.planning?.approvalRequired || context.optimization?.approvalRequired) return true;

  return false;
}

async function validatePreconditions(input = {}) {
  const context = input.context || await collectActionContext(input);
  const actionType = inferAction(input, context);

  const hardBlocks = [];
  const warnings = [];

  if (!ACTION_TYPES.includes(actionType)) hardBlocks.push('unsupported_action_type');

  if (actionType === 'rotate_secret' && !(input.secretKey || input.secret_key)) {
    warnings.push('secret_key_not_supplied_rotation_will_use_default_workflow');
  }

  if (actionType === 'pause_schedule' || actionType === 'resume_schedule' || actionType === 'disable_schedule') {
    if (!(input.scheduleId || input.schedule_id)) hardBlocks.push('schedule_id_required');
  }

  const policy = await withTimeout(
    secretPolicy.evaluatePolicy({
      ...input,
      action: actionType,
      strategy: {
        action: actionType,
        riskLevel: ['rotate_secret', 'provision_missing_credentials', 'repair_provider_chain'].includes(actionType)
          ? 'high'
          : 'medium'
      }
    }),
    'policy_evaluation',
    8000
  );

  if (policy.allowed === false || policy.blocked === true) {
    hardBlocks.push('policy_blocked');
  }

  return {
    generatedAt: now(),
    valid: hardBlocks.length === 0,
    actionType,
    approvalRequired: requiresApproval(actionType, input, context) || policy.approvalRequired === true,
    hardBlocks,
    warnings,
    policy,
    context
  };
}

async function simulateAction(input = {}) {
  const validation = await validatePreconditions(input);

  return {
    generatedAt: now(),
    actionType: validation.actionType,
    executable: validation.valid && !validation.approvalRequired,
    approvalRequired: validation.approvalRequired,
    blocked: !validation.valid,
    hardBlocks: validation.hardBlocks,
    warnings: validation.warnings,
    estimatedImpact: {
      operationalRisk: validation.approvalRequired ? 'medium' : 'low',
      rollbackAvailable: ['rotate_secret', 'prepare_provider_failover', 'run_maintenance'].includes(validation.actionType),
      deliveryRequired: ['notify_critical_events', 'route_executive_command'].includes(validation.actionType)
    },
    validation
  };
}

async function requestActionApproval(input = {}) {
  const simulation = input.simulation || await simulateAction(input);

  const approval = await approvals.requestApproval({
    action: `secret.action.${simulation.actionType}`,
    entityType: 'secret_action_orchestration',
    entityId: input.actionId || input.action_id || id('action_approval'),
    requestedBy: input.requestedBy || input.requested_by || null,
    reviewedBy: input.reviewedBy || input.reviewed_by || input.targetMemberId || input.target_member_id || null,
    reason: input.reason || `Approval required for ${simulation.actionType}`,
    metadata: simulation
  }).catch(error => ({ error: error.message }));

  return {
    generatedAt: now(),
    approvalRequired: true,
    actionType: simulation.actionType,
    approval,
    simulation
  };
}

async function executeLowLevelAction(actionType, input = {}, context = {}) {
  switch (actionType) {
    case 'monitor':
      return secretMonitoring.monitorOnce(input);

    case 'run_health_scan':
    case 'verify_credentials':
      return credentialHealth.checkAllCredentials(input);

    case 'run_due_schedules':
      return secretScheduler.runDueSchedules(input);

    case 'notify_critical_events':
      return secretMonitoring.notifyCriticalEvents(input);

    case 'repair_provider_chain':
    case 'prepare_provider_failover':
      return secretFailover.failoverHealth(input);

    case 'provision_missing_credentials':
      return {
        success: false,
        action: actionType,
        reason: 'manual_secret_provisioning_required',
        credentials: context.credentials?.summary || null
      };

    case 'rotate_secret':
      return secretAutomation.runRotationWorkflow(input);

    case 'run_maintenance':
      return secretAutomation.runScheduledMaintenance(input);

    case 'reinitialize_channels':
      return {
        success: true,
        action: actionType,
        adapters: secretChannels.installChannelAdapters(),
        dashboard: secretChannels.channelAdapterDashboard()
      };

    case 'route_executive_command':
      return secretDelivery.routeExecutiveBrief(input);

    case 'pause_schedule':
      return secretScheduler.pauseSchedule(input.scheduleId || input.schedule_id);

    case 'resume_schedule':
      return secretScheduler.resumeSchedule(input.scheduleId || input.schedule_id);

    case 'disable_schedule':
      return secretScheduler.disableSchedule(input.scheduleId || input.schedule_id);

    default:
      return {
        success: false,
        error: 'unsupported_action_type',
        actionType
      };
  }
}

async function executeAction(input = {}) {
  const validation = input.validation || await validatePreconditions(input);
  const actionId = input.actionId || input.action_id || id('secret_action');

  if (!validation.valid) {
    const record = recordAction({
      actionId,
      type: validation.actionType,
      status: 'blocked',
      hardBlocks: validation.hardBlocks,
      warnings: validation.warnings
    });

    return {
      success: false,
      status: 'blocked',
      reason: 'precondition_failed',
      validation,
      record
    };
  }

  if (validation.approvalRequired && !input.approved) {
    const approval = await requestActionApproval({
      ...input,
      actionId,
      simulation: {
        actionType: validation.actionType,
        approvalRequired: true,
        validation
      }
    });

    const record = recordAction({
      actionId,
      type: validation.actionType,
      status: 'approval_required',
      approval
    });

    return {
      success: false,
      status: 'approval_required',
      approval,
      validation,
      record
    };
  }

  const startedAt = now();
  const result = await withTimeout(
    executeLowLevelAction(validation.actionType, input, validation.context),
    `execute_${validation.actionType}`,
    Number(input.timeoutMs || input.timeout_ms || 15000)
  );

  const success = result?.success !== false && !result?.error && result?.timedOut !== true;
  const status = success ? 'completed' : 'failed';

  const record = recordAction({
    actionId,
    type: validation.actionType,
    status,
    startedAt,
    finishedAt: now(),
    result
  });

  secretMonitoring.publishEvent({
    type: `secret.action.${status}`,
    category: 'system',
    level: success ? 'notice' : 'error',
    message: `Secret action ${status}: ${validation.actionType}.`,
    metadata: {
      actionId,
      actionType: validation.actionType,
      status
    }
  });

  audit.recordSecurityEvent({
    entityType: 'secret_action_orchestration',
    entityId: actionId,
    action: `secret.action.${status}`,
    summary: `Secret action ${status}: ${validation.actionType}.`,
    metadata: {
      actionId,
      actionType: validation.actionType,
      status,
      result
    }
  }).catch(() => null);

  secretMemory.learnFromOutcome({
    ...input,
    action: validation.actionType,
    success,
    capability: 'secret_action_orchestration',
    notes: status,
    metadata: {
      actionId,
      result
    }
  });

  return {
    success,
    status,
    actionId,
    actionType: validation.actionType,
    validation,
    result,
    record
  };
}

async function executeExecutivePriority(input = {}) {
  const context = input.context || await collectActionContext(input);
  const actionType = inferAction(input, context);

  return executeAction({
    ...input,
    context,
    action: actionType
  });
}

async function runRecovery(input = {}) {
  const context = input.context || await collectActionContext(input);
  const actions = [];

  const missing = context.credentials?.summary?.missing || 0;
  const criticalEvents = context.monitoring?.summary?.byLevel?.critical || 0;
  const dueSchedules = context.scheduler?.dueCount || 0;

  if (missing > 0) actions.push('provision_missing_credentials');
  if (criticalEvents > 0) actions.push('notify_critical_events');
  if (dueSchedules > 0) actions.push('run_due_schedules');
  if (!actions.length) actions.push('monitor');

  const results = [];
  for (const action of actions) {
    results.push(await executeAction({
      ...input,
      context,
      action,
      approved: input.approved === true
    }));
  }

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Recovery Run',
    actions,
    results
  };
}

async function rollbackAction(input = {}) {
  const actionId = input.actionId || input.action_id;
  const record = listActionHistory({ actionId, limit: 1 })[0] || null;

  if (!record) {
    return { success: false, status: 'failed', reason: 'action_record_not_found', actionId };
  }

  const rollback = record.type === 'rotate_secret'
    ? await executeLowLevelAction('verify_credentials', input, {})
    : { success: true, message: 'No destructive rollback required.' };

  const rollbackRecord = recordAction({
    actionId,
    type: record.type,
    status: 'rolled_back',
    rollback
  });

  return {
    success: rollback.success !== false,
    status: 'rolled_back',
    actionId,
    original: record,
    rollback,
    record: rollbackRecord
  };
}

function actionDashboard(input = {}) {
  const rows = listActionHistory({ limit: input.limit || 50 });
  const byStatus = {};
  const byType = {};

  for (const r of rows) {
    byStatus[r.status] = (byStatus[r.status] || 0) + 1;
    byType[r.type] = (byType[r.type] || 0) + 1;
  }

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Action Orchestration Dashboard',
    total: rows.length,
    byStatus,
    byType,
    recent: rows.slice(0, Number(input.limit || 20))
  };
}

async function actionReport(input = {}) {
  const dashboard = actionDashboard(input);
  const simulation = input.includeSimulation === false
    ? null
    : await simulateAction(input);

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Action Orchestration Report',
    dashboard,
    simulation
  };
}

module.exports = {
  engine: 'secretIntelligenceActionOrchestrationEngine',
  version: '1.0.0',
  initialized: true,

  ACTION_TYPES,
  ACTION_STATUS,

  collectActionContext,
  inferAction,
  validatePreconditions,
  simulateAction,
  requestActionApproval,

  executeAction,
  executeExecutivePriority,
  runRecovery,
  rollbackAction,

  recordAction,
  listActionHistory,
  actionDashboard,
  actionReport
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()

if "secretActions:" not in s:
    s = s.replace(
        "  secretChannels: require('./secretIntelligenceChannelAdapterEngine')",
        "  secretChannels: require('./secretIntelligenceChannelAdapterEngine'),\n  secretActions: require('./secretIntelligenceActionOrchestrationEngine')"
    )

p.write_text(s)
PY

node -c src/services/taiCore/secretIntelligenceActionOrchestrationEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-W14 installed successfully."
