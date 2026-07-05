#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-W7 : Secret Intelligence Planning & Execution Engine =="

mkdir -p src/services/taiCore/secretIntelligencePlanningEngine

cat > src/services/taiCore/secretIntelligencePlanningEngine/index.js <<'JS'
'use strict';

const secretOptimization = require('../secretIntelligenceOptimizationEngine');
const secretPolicy = require('../secretIntelligencePolicyEngine');
const secretPrediction = require('../secretIntelligencePredictionEngine');
const secretReasoning = require('../secretIntelligenceReasoningEngine');
const secretMemory = require('../secretIntelligenceMemoryEngine');
const secretCopilot = require('../secretIntelligenceCopilotEngine');
const secretAutomation = require('../secretAutomationWorkflowEngine');
const secretDependencies = require('../secretDependencyGraphEngine');
const aiProviders = require('../aiProviderNeutralityEngine');
const audit = require('../auditEngine');
const notifications = require('../notificationEngine');

function now() {
  return new Date().toISOString();
}

function id(prefix = 'plan') {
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

function step(idSuffix, title, action, options = {}) {
  return {
    id: idSuffix,
    title,
    action,
    status: 'pending',
    required: options.required !== false,
    approvalGate: Boolean(options.approvalGate),
    checkpoint: Boolean(options.checkpoint),
    rollbackStep: options.rollbackStep || null,
    estimatedSeconds: Number(options.estimatedSeconds || 30),
    dependsOn: options.dependsOn || [],
    metadata: options.metadata || {}
  };
}

async function collectPlanningContext(input = {}) {
  const optimizationContext = input.optimizationContext || input.context || await withTimeout(
    secretOptimization.collectOptimizationContext(input),
    'optimization_context',
    8000
  );

  const optimized = input.optimized || await withTimeout(
    secretOptimization.optimize({ ...input, context: optimizationContext }),
    'optimization',
    8000
  );

  const policy = input.policy || await withTimeout(
    secretPolicy.policyReport(input),
    'policy_report',
    7000
  );

  const prediction = input.prediction || optimizationContext.prediction || await withTimeout(
    secretPrediction.predict(input),
    'prediction',
    7000
  );

  const reasoning = input.reasoning || optimizationContext.reasoning || await withTimeout(
    secretReasoning.recommendStrategy(input),
    'reasoning',
    7000
  );

  const memory = secretMemory.memorySummary(input);

  return {
    generatedAt: now(),
    optimizationContext,
    optimized,
    policy,
    prediction,
    reasoning,
    memory,
    providers: aiProviders.providersList()
  };
}

function buildStepCatalog(selected = {}, context = {}, input = {}) {
  const action = normalize(selected.action || selected.id || 'monitor');

  const common = [
    step('preflight', 'Run preflight verification', 'preflight_check', {
      checkpoint: true,
      estimatedSeconds: 45
    }),
    step('snapshot', 'Snapshot current secret and provider state', 'snapshot_secret_state', {
      checkpoint: true,
      estimatedSeconds: 60,
      dependsOn: ['preflight']
    })
  ];

  const approval = selected.approvalRequired || context.policy?.approvalRequired
    ? [
        step('approval', 'Request operator approval', 'request_approval', {
          approvalGate: true,
          checkpoint: true,
          estimatedSeconds: 120,
          dependsOn: ['snapshot']
        })
      ]
    : [];

  if (action.includes('rotation')) {
    return [
      ...common,
      ...approval,
      step('rotate', 'Rotate targeted secrets', 'secret_rotation_workflow', {
        estimatedSeconds: 180,
        dependsOn: approval.length ? ['approval'] : ['snapshot'],
        rollbackStep: 'restore_previous_secret_version'
      }),
      step('verify_health', 'Verify credential health', 'credential_health_check', {
        checkpoint: true,
        estimatedSeconds: 60,
        dependsOn: ['rotate']
      }),
      step('verify_compliance', 'Verify compliance after rotation', 'compliance_verification', {
        checkpoint: true,
        estimatedSeconds: 60,
        dependsOn: ['verify_health']
      }),
      step('notify', 'Notify operators of rotation result', 'notify_operators', {
        estimatedSeconds: 15,
        dependsOn: ['verify_compliance']
      })
    ];
  }

  if (action.includes('provision') || action.includes('missing_credentials')) {
    return [
      ...common,
      ...approval,
      step('identify_missing', 'Identify missing credentials', 'identify_missing_credentials', {
        estimatedSeconds: 60,
        dependsOn: approval.length ? ['approval'] : ['snapshot']
      }),
      step('provision', 'Provision missing credentials', 'provision_missing_credentials', {
        estimatedSeconds: 180,
        dependsOn: ['identify_missing'],
        rollbackStep: 'revoke_newly_provisioned_credentials'
      }),
      step('verify_health', 'Verify credential health', 'credential_health_check', {
        checkpoint: true,
        estimatedSeconds: 60,
        dependsOn: ['provision']
      }),
      step('notify', 'Notify operators of provisioning result', 'notify_operators', {
        estimatedSeconds: 15,
        dependsOn: ['verify_health']
      })
    ];
  }

  if (action.includes('failover') || action.includes('provider')) {
    return [
      ...common,
      ...approval,
      step('rank_providers', 'Rank available AI providers', 'rank_ai_providers', {
        estimatedSeconds: 30,
        dependsOn: approval.length ? ['approval'] : ['snapshot']
      }),
      step('prepare_failover', 'Prepare provider failover route', 'provider_failover_preparation', {
        estimatedSeconds: 90,
        dependsOn: ['rank_providers'],
        rollbackStep: 'restore_previous_provider_route'
      }),
      step('verify_route', 'Verify provider route health', 'provider_route_health_check', {
        checkpoint: true,
        estimatedSeconds: 45,
        dependsOn: ['prepare_failover']
      }),
      step('notify', 'Notify operators of provider failover readiness', 'notify_operators', {
        estimatedSeconds: 15,
        dependsOn: ['verify_route']
      })
    ];
  }

  return [
    step('observe', 'Continue monitoring platform signals', 'monitor_secret_platform', {
      checkpoint: true,
      estimatedSeconds: 30
    }),
    step('report', 'Generate monitoring report', 'generate_monitoring_report', {
      estimatedSeconds: 30,
      dependsOn: ['observe']
    })
  ];
}

function buildRollbackPlan(steps = []) {
  return steps
    .filter(s => s.rollbackStep)
    .map(s => ({
      id: `rollback_${s.id}`,
      title: `Rollback: ${s.title}`,
      action: s.rollbackStep,
      trigger: `failure_after_${s.id}`,
      estimatedSeconds: Math.max(30, Math.round(s.estimatedSeconds / 2)),
      dependsOn: []
    }))
    .reverse();
}

function estimateDuration(steps = [], rollback = []) {
  return {
    forwardSeconds: steps.reduce((sum, s) => sum + Number(s.estimatedSeconds || 0), 0),
    rollbackSeconds: rollback.reduce((sum, s) => sum + Number(s.estimatedSeconds || 0), 0),
    totalWorstCaseSeconds:
      steps.reduce((sum, s) => sum + Number(s.estimatedSeconds || 0), 0) +
      rollback.reduce((sum, s) => sum + Number(s.estimatedSeconds || 0), 0)
  };
}

function executionGraph(steps = []) {
  return {
    nodes: steps.map(s => ({
      id: s.id,
      label: s.title,
      action: s.action,
      approvalGate: s.approvalGate,
      checkpoint: s.checkpoint
    })),
    edges: steps.flatMap(s =>
      (s.dependsOn || []).map(dep => ({
        from: dep,
        to: s.id
      }))
    )
  };
}

function executionChecklist(plan = {}) {
  return [
    {
      item: 'Confirm selected strategy',
      complete: Boolean(plan.selected)
    },
    {
      item: 'Confirm policy status',
      complete: Boolean(plan.policy)
    },
    {
      item: 'Confirm approval gates',
      complete: !plan.approvalRequired || plan.steps.some(s => s.approvalGate)
    },
    {
      item: 'Confirm rollback plan',
      complete: Array.isArray(plan.rollbackPlan)
    },
    {
      item: 'Confirm checkpoints',
      complete: plan.steps.some(s => s.checkpoint)
    }
  ];
}

async function estimateBlastRadius(input = {}) {
  if (!input.secretKey && !input.secret_key) {
    return {
      available: false,
      reason: 'No secret key supplied.'
    };
  }

  return withTimeout(
    secretDependencies.blastRadius(input.secretKey || input.secret_key, input),
    'blast_radius',
    5000
  );
}

async function buildExecutionPlan(input = {}) {
  const context = input.planningContext || await collectPlanningContext(input);
  const selected = input.selected || context.optimized?.selected || {};
  const steps = buildStepCatalog(selected, context, input);
  const rollback = buildRollbackPlan(steps);
  const duration = estimateDuration(steps, rollback);
  const blastRadius = await estimateBlastRadius(input);

  const plan = {
    id: input.planId || input.plan_id || id('exec_plan'),
    generatedAt: now(),
    objective: input.objective || context.optimized?.objective || 'secret_execution_plan',
    selected,
    executable: Boolean(context.optimized?.executable && !context.optimized?.blocked),
    approvalRequired: Boolean(context.optimized?.approvalRequired || context.policy?.approvalRequired),
    blocked: Boolean(context.optimized?.blocked || context.policy?.blocked),
    policy: context.policy,
    prediction: context.prediction,
    reasoning: context.reasoning,
    optimization: context.optimized,
    steps,
    rollbackPlan: rollback,
    graph: executionGraph(steps),
    duration,
    blastRadius,
    provider: aiProviders.resolveProvider({ capability: input.capability || 'reasoning' }),
    status: 'planned'
  };

  plan.checklist = executionChecklist(plan);

  audit.recordSecurityEvent({
    entityType: 'secret_execution_plan',
    entityId: plan.id,
    action: 'secret.plan.created',
    summary: `Secret execution plan created: ${selected.title || selected.action || 'unknown action'}.`,
    organizationId: input.organizationId || input.organization_id || null,
    metadata: {
      planId: plan.id,
      executable: plan.executable,
      approvalRequired: plan.approvalRequired,
      blocked: plan.blocked,
      stepCount: steps.length
    }
  }).catch(() => null);

  secretMemory.remember({
    ...input,
    type: 'execution_plan',
    importance: plan.blocked ? 65 : 80,
    topic: 'secret_planning',
    content: `Execution plan created: ${selected.title || selected.action || 'unknown action'}`,
    metadata: {
      planId: plan.id,
      selected,
      stepCount: steps.length,
      executable: plan.executable,
      approvalRequired: plan.approvalRequired,
      blocked: plan.blocked
    }
  });

  return plan;
}

async function validateExecutionPlan(input = {}) {
  const plan = input.plan || await buildExecutionPlan(input);

  const errors = [];
  const warnings = [];

  if (!plan.steps.length) errors.push('plan_has_no_steps');
  if (plan.blocked) errors.push('policy_or_optimization_blocks_execution');
  if (plan.approvalRequired && !plan.steps.some(s => s.approvalGate)) {
    errors.push('approval_required_but_no_approval_gate');
  }
  if (!plan.rollbackPlan.length && plan.steps.some(s => s.rollbackStep)) {
    warnings.push('rollback_steps_expected_but_missing');
  }

  return {
    generatedAt: now(),
    valid: errors.length === 0,
    errors,
    warnings,
    planId: plan.id,
    executable: plan.executable
  };
}

async function dryRun(input = {}) {
  const plan = input.plan || await buildExecutionPlan(input);
  const validation = await validateExecutionPlan({ ...input, plan });

  const simulation = await withTimeout(
    secretCopilot.simulateOperationalPlan({
      ...input,
      query: plan.selected?.action || 'monitor'
    }),
    'planning_dry_run',
    5000
  );

  return {
    generatedAt: now(),
    planId: plan.id,
    valid: validation.valid,
    safe: validation.valid && simulation.safeToExecute === true && !plan.blocked,
    approvalRequired: plan.approvalRequired || simulation.approvalRequired === true,
    validation,
    simulation,
    plan
  };
}

async function executionBrief(input = {}) {
  const plan = input.plan || await buildExecutionPlan(input);
  const validation = await validateExecutionPlan({ ...input, plan });

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Planning & Execution Brief',
    planId: plan.id,
    objective: plan.objective,
    selectedAction: plan.selected?.action || null,
    executable: plan.executable && validation.valid,
    approvalRequired: plan.approvalRequired,
    blocked: plan.blocked,
    stepCount: plan.steps.length,
    rollbackSteps: plan.rollbackPlan.length,
    estimatedSeconds: plan.duration.totalWorstCaseSeconds,
    validation,
    checklist: plan.checklist
  };
}

async function requestExecutionApproval(input = {}) {
  const plan = input.plan || await buildExecutionPlan(input);

  return secretPolicy.requestPolicyApproval({
    ...input,
    force: true,
    title: input.title || 'Secret execution plan approval',
    description: input.description || `Approval requested for execution plan ${plan.id}.`,
    evaluation: {
      approvalRequired: true,
      plan
    },
    entityId: plan.id
  });
}

async function executePlannedWorkflow(input = {}) {
  const plan = input.plan || await buildExecutionPlan(input);
  const validation = await validateExecutionPlan({ ...input, plan });

  if (!validation.valid || plan.blocked || plan.approvalRequired) {
    return {
      success: false,
      executed: false,
      reason: plan.blocked
        ? 'plan_blocked'
        : plan.approvalRequired
          ? 'approval_required'
          : 'plan_invalid',
      validation,
      plan
    };
  }

  const workflow = await withTimeout(
    secretAutomation.runWorkflow({
      ...input,
      workflow: 'secret_planned_execution',
      actions: plan.steps.map(s => ({
        action: s.action,
        title: s.title,
        metadata: s
      }))
    }),
    'execute_planned_workflow',
    10000
  );

  return {
    generatedAt: now(),
    success: workflow.success !== false && !workflow.error,
    executed: true,
    workflow,
    plan
  };
}

async function notifyExecutionBrief(input = {}) {
  const brief = await executionBrief(input);

  if (input.targetMemberId || input.target_member_id) {
    await notifications.dispatch({
      targetMemberId: input.targetMemberId || input.target_member_id,
      title: 'Secret Execution Plan',
      body: `Plan ${brief.planId}: ${brief.stepCount} steps, executable=${brief.executable}, approval=${brief.approvalRequired}.`,
      notificationType: 'secret_execution_plan',
      metadata: brief
    }).catch(() => null);
  }

  return brief;
}

module.exports = {
  engine: 'secretIntelligencePlanningEngine',
  version: '1.0.0',
  initialized: true,

  collectPlanningContext,
  buildStepCatalog,
  buildRollbackPlan,
  estimateDuration,
  executionGraph,
  executionChecklist,
  estimateBlastRadius,

  buildExecutionPlan,
  validateExecutionPlan,
  dryRun,
  executionBrief,
  requestExecutionApproval,
  executePlannedWorkflow,
  notifyExecutionBrief
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()

if "secretPlanning:" not in s:
    s = s.replace(
        "  secretOptimization: require('./secretIntelligenceOptimizationEngine')",
        "  secretOptimization: require('./secretIntelligenceOptimizationEngine'),\n  secretPlanning: require('./secretIntelligencePlanningEngine')"
    )

p.write_text(s)
PY

node -c src/services/taiCore/secretIntelligencePlanningEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-W7 installed successfully."
