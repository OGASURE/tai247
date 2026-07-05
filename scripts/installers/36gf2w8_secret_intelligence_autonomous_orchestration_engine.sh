#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-W8 : Secret Intelligence Autonomous Orchestration Engine =="

mkdir -p src/services/taiCore/secretIntelligenceAutonomousEngine

cat > src/services/taiCore/secretIntelligenceAutonomousEngine/index.js <<'JS'
'use strict';

const secretPlanning = require('../secretIntelligencePlanningEngine');
const secretOptimization = require('../secretIntelligenceOptimizationEngine');
const secretPolicy = require('../secretIntelligencePolicyEngine');
const secretPrediction = require('../secretIntelligencePredictionEngine');
const secretMemory = require('../secretIntelligenceMemoryEngine');
const secretAutomation = require('../secretAutomationWorkflowEngine');
const secretCopilot = require('../secretIntelligenceCopilotEngine');
const approvals = require('../approvalEngine');
const audit = require('../auditEngine');
const notifications = require('../notificationEngine');

const AUTONOMY_MODES = [
  'off',
  'recommend_only',
  'supervised',
  'guarded_auto',
  'emergency_only'
];

function now() {
  return new Date().toISOString();
}

function id(prefix = 'auto') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function withTimeout(promise, label = 'operation', ms = 10000) {
  return Promise.race([
    promise,
    new Promise(resolve => {
      setTimeout(() => resolve({ error: `${label}_timeout`, timedOut: true }), ms);
    })
  ]);
}

function autonomyConfig(input = {}) {
  return {
    mode: input.mode || input.autonomyMode || 'recommend_only',
    requireApproval: input.requireApproval !== false,
    maxRisk: input.maxRisk || 'medium',
    allowExecution: input.allowExecution === true,
    allowEmergency: input.allowEmergency === true,
    dryRunFirst: input.dryRunFirst !== false,
    stopOnWarning: input.stopOnWarning !== false,
    notify: input.notify !== false
  };
}

function canAutonomouslyExecute(plan = {}, config = {}) {
  if (config.mode === 'off') return { allowed: false, reason: 'autonomy_off' };
  if (config.mode === 'recommend_only') return { allowed: false, reason: 'recommend_only' };
  if (!config.allowExecution) return { allowed: false, reason: 'execution_not_enabled' };
  if (plan.blocked) return { allowed: false, reason: 'plan_blocked' };
  if (plan.approvalRequired && config.requireApproval) return { allowed: false, reason: 'approval_required' };
  if (!plan.executable) return { allowed: false, reason: 'plan_not_executable' };

  return { allowed: true, reason: 'allowed' };
}

async function autonomousAssessment(input = {}) {
  const config = autonomyConfig(input);

  const planningContext = await withTimeout(
    secretPlanning.collectPlanningContext(input),
    'planning_context',
    10000
  );

  const plan = await withTimeout(
    secretPlanning.buildExecutionPlan({
      ...input,
      planningContext
    }),
    'build_execution_plan',
    10000
  );

  const validation = await withTimeout(
    secretPlanning.validateExecutionPlan({ ...input, plan }),
    'validate_execution_plan',
    7000
  );

  const dryRun = config.dryRunFirst
    ? await withTimeout(secretPlanning.dryRun({ ...input, plan }), 'dry_run', 10000)
    : { skipped: true, safe: true };

  const permission = canAutonomouslyExecute(plan, config);

  return {
    generatedAt: now(),
    config,
    planningContext,
    plan,
    validation,
    dryRun,
    autonomousPermission: permission,
    ready:
      validation.valid === true &&
      dryRun.safe !== false &&
      permission.allowed === true
  };
}

async function orchestrate(input = {}) {
  const assessment = await autonomousAssessment(input);

  const orchestration = {
    id: input.orchestrationId || input.orchestration_id || id('orchestration'),
    generatedAt: now(),
    mode: assessment.config.mode,
    status: 'assessed',
    ready: assessment.ready,
    planId: assessment.plan.id,
    plan: assessment.plan,
    validation: assessment.validation,
    dryRun: assessment.dryRun,
    autonomousPermission: assessment.autonomousPermission,
    execution: null
  };

  if (!assessment.ready) {
    orchestration.status = 'blocked';
    orchestration.reason = assessment.autonomousPermission.reason || 'not_ready';

    if (assessment.plan.approvalRequired) {
      orchestration.approval = await secretPlanning.requestExecutionApproval({
        ...input,
        plan: assessment.plan
      }).catch(error => ({ error: error.message }));
    }

    return orchestration;
  }

  const execution = await withTimeout(
    secretPlanning.executePlannedWorkflow({
      ...input,
      plan: assessment.plan
    }),
    'execute_planned_workflow',
    15000
  );

  orchestration.status = execution.success ? 'executed' : 'failed';
  orchestration.execution = execution;

  secretMemory.learnFromOutcome({
    ...input,
    action: assessment.plan.selected?.action || 'autonomous_orchestration',
    success: execution.success === true,
    capability: 'secret_autonomous_orchestration',
    notes: orchestration.status,
    metadata: {
      orchestrationId: orchestration.id,
      planId: assessment.plan.id
    }
  });

  audit.recordSecurityEvent({
    entityType: 'secret_autonomous_orchestration',
    entityId: orchestration.id,
    action: `secret.autonomous.${orchestration.status}`,
    summary: `Autonomous orchestration ${orchestration.status}.`,
    organizationId: input.organizationId || input.organization_id || null,
    metadata: {
      orchestrationId: orchestration.id,
      planId: assessment.plan.id,
      status: orchestration.status
    }
  }).catch(() => null);

  return orchestration;
}

async function supervisedRun(input = {}) {
  return orchestrate({
    ...input,
    mode: 'supervised',
    allowExecution: input.allowExecution === true,
    requireApproval: true
  });
}

async function guardedAutoRun(input = {}) {
  return orchestrate({
    ...input,
    mode: 'guarded_auto',
    allowExecution: input.allowExecution === true,
    requireApproval: input.requireApproval !== false
  });
}

async function emergencyRun(input = {}) {
  return orchestrate({
    ...input,
    mode: 'emergency_only',
    allowExecution: input.allowExecution === true,
    allowEmergency: true,
    requireApproval: input.requireApproval !== false
  });
}

async function autonomousBrief(input = {}) {
  const assessment = await autonomousAssessment(input);

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Autonomous Orchestration Brief',
    mode: assessment.config.mode,
    ready: assessment.ready,
    planId: assessment.plan.id,
    selectedAction: assessment.plan.selected?.action || null,
    executable: assessment.plan.executable,
    approvalRequired: assessment.plan.approvalRequired,
    blocked: assessment.plan.blocked,
    valid: assessment.validation.valid,
    safe: assessment.dryRun.safe,
    permission: assessment.autonomousPermission,
    steps: assessment.plan.steps.length
  };
}

async function notifyAutonomousBrief(input = {}) {
  const brief = await autonomousBrief(input);

  if (input.targetMemberId || input.target_member_id) {
    await notifications.dispatch({
      targetMemberId: input.targetMemberId || input.target_member_id,
      title: 'Secret Autonomous Orchestration',
      body: `Mode ${brief.mode}; ready=${brief.ready}; action=${brief.selectedAction || 'none'}.`,
      notificationType: 'secret_autonomous_orchestration',
      metadata: brief
    }).catch(() => null);
  }

  return brief;
}

module.exports = {
  engine: 'secretIntelligenceAutonomousEngine',
  version: '1.0.0',
  initialized: true,

  AUTONOMY_MODES,
  autonomyConfig,
  canAutonomouslyExecute,

  autonomousAssessment,
  orchestrate,
  supervisedRun,
  guardedAutoRun,
  emergencyRun,
  autonomousBrief,
  notifyAutonomousBrief
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()

if "secretAutonomous:" not in s:
    s = s.replace(
        "  secretPlanning: require('./secretIntelligencePlanningEngine')",
        "  secretPlanning: require('./secretIntelligencePlanningEngine'),\n  secretAutonomous: require('./secretIntelligenceAutonomousEngine')"
    )

p.write_text(s)
PY

node -c src/services/taiCore/secretIntelligenceAutonomousEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-W8 installed successfully."
