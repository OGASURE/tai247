#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-W6 : Secret Intelligence Optimization Engine =="

mkdir -p src/services/taiCore/secretIntelligenceOptimizationEngine

cat > src/services/taiCore/secretIntelligenceOptimizationEngine/index.js <<'JS'
'use strict';

const secretPrediction = require('../secretIntelligencePredictionEngine');
const secretPolicy = require('../secretIntelligencePolicyEngine');
const secretReasoning = require('../secretIntelligenceReasoningEngine');
const secretMemory = require('../secretIntelligenceMemoryEngine');
const secretCopilot = require('../secretIntelligenceCopilotEngine');
const secretAutomation = require('../secretAutomationWorkflowEngine');
const aiProviders = require('../aiProviderNeutralityEngine');
const audit = require('../auditEngine');
const notifications = require('../notificationEngine');

function now() {
  return new Date().toISOString();
}

function clamp(value, min = 0, max = 100) {
  return Math.max(min, Math.min(max, Number(value || 0)));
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

function costWeight(level = 'medium') {
  const l = normalize(level);
  if (l === 'free' || l === 'none') return 0;
  if (l === 'low') return 15;
  if (l === 'medium') return 35;
  if (l === 'high') return 65;
  if (l === 'enterprise') return 85;
  return 35;
}

function riskWeight(level = 'low') {
  const l = normalize(level);
  if (l === 'critical') return 100;
  if (l === 'high') return 75;
  if (l === 'medium') return 45;
  return 15;
}

function optimizeScore(option = {}) {
  const riskReduction = Number(option.riskReduction || 0);
  const confidence = Number(option.confidence || 50);
  const policyPenalty = option.policyBlocked ? 100 : option.approvalRequired ? 20 : 0;
  const costPenalty = costWeight(option.costTier || 'medium');
  const downtimePenalty = Number(option.downtimeMinutes || 0) > 0 ? Math.min(40, option.downtimeMinutes) : 0;
  const memoryPenalty = Number(option.memoryPenalty || 0);
  const providerPenalty = Number(option.providerPenalty || 0);

  return clamp(Math.round(
    riskReduction * 0.35 +
    confidence * 0.3 +
    Number(option.availabilityScore || 80) * 0.15 +
    Number(option.complianceScore || 80) * 0.15 -
    policyPenalty -
    costPenalty * 0.15 -
    downtimePenalty -
    memoryPenalty -
    providerPenalty
  ));
}

async function collectOptimizationContext(input = {}) {
  const signals = input.signals || await withTimeout(
    secretPrediction.collectForecastSignals(input),
    'forecast_signals',
    8000
  );

  const [
    prediction,
    reasoning,
    policy,
    adaptive,
    executive,
    providerAdvice
  ] = await Promise.all([
    withTimeout(secretPrediction.predict({ ...input, signals }), 'prediction'),
    withTimeout(secretReasoning.recommendStrategy(input), 'reasoning'),
    withTimeout(secretPolicy.policyReport(input), 'policy'),
    withTimeout(secretMemory.adaptiveRecommendation(input), 'adaptive_memory'),
    withTimeout(secretCopilot.executiveBrief(input), 'executive_brief'),
    withTimeout(secretCopilot.providerAdvisory({ ...input, capability: input.capability || 'reasoning' }), 'provider_advisory')
  ]);

  return {
    generatedAt: now(),
    signals,
    prediction,
    reasoning,
    policy,
    adaptive,
    executive,
    providerAdvice,
    providers: aiProviders.providersList()
  };
}

function generateOptimizationOptions(context = {}, input = {}) {
  const currentRisk = context.prediction?.forecast?.overallRisk || 50;
  const complianceScore =
    context.signals?.compliance?.score ??
    context.signals?.dashboard?.scorecard?.complianceScore ??
    80;

  const memoryRejected =
    (context.adaptive?.memorySignals?.warnings || []).some(w =>
      normalize(w).includes('rejected')
    );

  const providerCandidates =
    context.providerAdvice?.candidates ||
    context.providerAdvice?.resolvedProvider ? [context.providerAdvice.resolvedProvider] : [];

  const baseOptions = [
    {
      id: 'do_nothing_monitor',
      title: 'Monitor only',
      action: 'monitor',
      riskReduction: 5,
      confidence: 65,
      costTier: 'none',
      downtimeMinutes: 0,
      availabilityScore: 95,
      complianceScore,
      approvalRequired: false,
      policyBlocked: false,
      memoryPenalty: 0,
      providerPenalty: 0,
      rationale: 'Lowest disruption, but limited risk reduction.'
    },
    {
      id: 'resolve_missing_credentials',
      title: 'Resolve missing credentials first',
      action: 'provision_missing_credentials',
      riskReduction: currentRisk >= 50 ? 35 : 20,
      confidence: 82,
      costTier: 'low',
      downtimeMinutes: 0,
      availabilityScore: 90,
      complianceScore,
      approvalRequired: false,
      policyBlocked: false,
      memoryPenalty: 0,
      providerPenalty: 0,
      rationale: 'Improves readiness before deeper automation.'
    },
    {
      id: 'scheduled_secret_maintenance',
      title: 'Run scheduled secret maintenance',
      action: 'secret_scheduled_maintenance',
      riskReduction: 45,
      confidence: 78,
      costTier: 'medium',
      downtimeMinutes: 0,
      availabilityScore: 85,
      complianceScore,
      approvalRequired: true,
      policyBlocked: false,
      memoryPenalty: memoryRejected ? 10 : 0,
      providerPenalty: 0,
      rationale: 'Broad remediation with approval control.'
    },
    {
      id: 'targeted_rotation',
      title: 'Targeted rotation of due/high-risk secrets',
      action: 'secret_rotation_workflow',
      riskReduction: 55,
      confidence: 76,
      costTier: 'medium',
      downtimeMinutes: 0,
      availabilityScore: 82,
      complianceScore,
      approvalRequired: true,
      policyBlocked: false,
      memoryPenalty: memoryRejected ? 12 : 0,
      providerPenalty: 0,
      rationale: 'Higher risk reduction, but requires careful approval.'
    },
    {
      id: 'provider_failover_preparation',
      title: 'Prepare AI provider failover',
      action: 'provider_failover_preparation',
      riskReduction: 30,
      confidence: providerCandidates.length ? 80 : 60,
      costTier: 'low',
      downtimeMinutes: 0,
      availabilityScore: 92,
      complianceScore,
      approvalRequired: false,
      policyBlocked: false,
      memoryPenalty: 0,
      providerPenalty: providerCandidates.length ? 0 : 10,
      rationale: 'Improves resilience against provider degradation.'
    }
  ];

  if (context.policy?.blocked) {
    return baseOptions.map(o => ({
      ...o,
      policyBlocked: o.action !== 'monitor',
      approvalRequired: o.action !== 'monitor' ? true : o.approvalRequired
    }));
  }

  return baseOptions;
}

async function evaluateOptionPolicy(option = {}, input = {}) {
  const result = await withTimeout(
    secretPolicy.evaluatePolicy({
      ...input,
      action: option.action,
      strategy: {
        action: option.action,
        riskLevel: option.riskReduction >= 50 ? 'high' : option.riskReduction >= 30 ? 'medium' : 'low'
      }
    }),
    `policy_${option.id}`,
    5000
  );

  return {
    ...option,
    policy,
    policyBlocked: result.allowed === false || option.policyBlocked === true,
    approvalRequired: result.approvalRequired === true || option.approvalRequired === true,
    policyWarnings: result.warnings || []
  };
}

async function optimize(input = {}) {
  const context = await collectOptimizationContext(input);
  const options = generateOptimizationOptions(context, input);

  const evaluated = [];
  for (const option of options) {
    const checked = await evaluateOptionPolicy(option, input);
    evaluated.push({
      ...checked,
      score: optimizeScore(checked)
    });
  }

  const ranked = evaluated.sort((a, b) => b.score - a.score);
  const selected = ranked.find(o => !o.policyBlocked) || ranked[0] || null;

  const result = {
    generatedAt: now(),
    objective: input.objective || 'minimize_risk_without_breaking_policy',
    context,
    options: ranked,
    selected,
    score: selected?.score || 0,
    executable: Boolean(selected && !selected.policyBlocked && !selected.approvalRequired),
    approvalRequired: Boolean(selected?.approvalRequired),
    blocked: Boolean(selected?.policyBlocked),
    explanation: selected
      ? `Optimized strategy selected: ${selected.title} with score ${selected.score}.`
      : 'No optimization option could be selected.'
  };

  await audit.recordSecurityEvent({
    entityType: 'secret_intelligence_optimization',
    action: 'secret.optimization.completed',
    summary: result.explanation,
    organizationId: input.organizationId || input.organization_id || null,
    metadata: {
      selected: selected ? {
        id: selected.id,
        action: selected.action,
        score: selected.score,
        approvalRequired: selected.approvalRequired,
        policyBlocked: selected.policyBlocked
      } : null,
      optionCount: ranked.length
    }
  }).catch(() => null);

  secretMemory.remember({
    ...input,
    type: 'optimization_result',
    importance: selected?.score >= 70 ? 80 : 60,
    topic: 'secret_optimization',
    content: result.explanation,
    metadata: {
      selected,
      score: result.score,
      executable: result.executable,
      approvalRequired: result.approvalRequired,
      blocked: result.blocked
    }
  });

  return result;
}

async function optimizeProviderSelection(input = {}) {
  const capability = input.capability || 'reasoning';
  const providers = aiProviders.providersByCapability(capability);

  const ranked = providers
    .map(p => {
      const modePenalty = ['maintenance', 'disabled'].includes(p.mode) ? 100 : 0;
      const priorityScore = Math.max(0, 150 - Number(p.priority || 100));
      const enabledScore = p.enabled ? 40 : -100;

      return {
        id: p.id,
        mode: p.mode,
        enabled: p.enabled,
        priority: p.priority,
        capabilities: p.capabilities,
        score: clamp(priorityScore + enabledScore - modePenalty)
      };
    })
    .sort((a, b) => b.score - a.score);

  return {
    generatedAt: now(),
    capability,
    selected: ranked[0] || null,
    ranked
  };
}

async function optimizeRotationPlan(input = {}) {
  const base = await optimize({
    ...input,
    objective: 'optimize_secret_rotation_plan'
  });

  const rotationOption =
    base.options.find(o => o.id === 'targeted_rotation') ||
    base.options.find(o => o.action.includes('rotation'));

  return {
    generatedAt: now(),
    objective: 'rotation_plan',
    selected: rotationOption || base.selected,
    base,
    recommendedSequence: [
      'confirm_policy',
      'confirm_approval_if_required',
      'snapshot_current_secret_state',
      'rotate_targeted_secrets',
      'verify_credential_health',
      'monitor_failover_and_usage'
    ]
  };
}

async function optimizeReadinessPlan(input = {}) {
  const base = await optimize({
    ...input,
    objective: 'maximize_operational_readiness'
  });

  return {
    generatedAt: now(),
    objective: 'readiness_plan',
    selected: base.selected,
    readinessActions: base.options
      .filter(o => ['resolve_missing_credentials', 'provider_failover_preparation', 'scheduled_secret_maintenance'].includes(o.id))
      .slice(0, 3),
    base
  };
}

async function simulateOptimizedPlan(input = {}) {
  const optimized = input.optimized || await optimize(input);

  if (!optimized.selected) {
    return {
      success: false,
      safe: false,
      message: 'No optimized plan selected.'
    };
  }

  const simulation = await withTimeout(
    secretCopilot.simulateOperationalPlan({
      ...input,
      query: optimized.selected.action
    }),
    'simulate_optimized_plan',
    5000
  );

  return {
    generatedAt: now(),
    optimized,
    simulation,
    safe: simulation.safeToExecute === true && !optimized.blocked,
    approvalRequired: optimized.approvalRequired || simulation.approvalRequired === true
  };
}

async function optimizationReport(input = {}) {
  const optimized = await optimize(input);
  const provider = await optimizeProviderSelection(input);
  const readiness = await optimizeReadinessPlan(input);

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Optimization Report',
    selected: optimized.selected,
    score: optimized.score,
    executable: optimized.executable,
    approvalRequired: optimized.approvalRequired,
    blocked: optimized.blocked,
    explanation: optimized.explanation,
    providerSelection: provider.selected,
    readinessPlan: readiness.readinessActions,
    alternatives: optimized.options.slice(1, 4)
  };
}

async function notifyOptimizationReport(input = {}) {
  const report = await optimizationReport(input);

  if (input.targetMemberId || input.target_member_id) {
    await notifications.dispatch({
      targetMemberId: input.targetMemberId || input.target_member_id,
      title: 'Secret Optimization Report',
      body: report.explanation,
      notificationType: 'secret_optimization_report',
      metadata: report
    }).catch(() => null);
  }

  return report;
}

module.exports = {
  engine: 'secretIntelligenceOptimizationEngine',
  version: '1.0.0',
  initialized: true,

  costWeight,
  riskWeight,
  optimizeScore,

  collectOptimizationContext,
  generateOptimizationOptions,
  evaluateOptionPolicy,

  optimize,
  optimizeProviderSelection,
  optimizeRotationPlan,
  optimizeReadinessPlan,
  simulateOptimizedPlan,
  optimizationReport,
  notifyOptimizationReport
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()

if "secretOptimization:" not in s:
    s = s.replace(
        "  secretPrediction: require('./secretIntelligencePredictionEngine')",
        "  secretPrediction: require('./secretIntelligencePredictionEngine'),\n  secretOptimization: require('./secretIntelligenceOptimizationEngine')"
    )

p.write_text(s)
PY

node -c src/services/taiCore/secretIntelligenceOptimizationEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-W6 installed successfully."
