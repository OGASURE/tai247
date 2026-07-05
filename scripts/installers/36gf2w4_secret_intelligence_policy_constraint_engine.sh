#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-W4 : Secret Intelligence Policy & Constraint Engine =="

mkdir -p src/services/taiCore/secretIntelligencePolicyEngine

cat > src/services/taiCore/secretIntelligencePolicyEngine/index.js <<'JS'
'use strict';

const authorization = require('../authorizationEngine');
const approvals = require('../approvalEngine');
const secretReasoning = require('../secretIntelligenceReasoningEngine');
const secretCompliance = require('../secretComplianceEngine');
const secretGovernance = require('../secretGovernanceEngine');
const aiProviders = require('../aiProviderNeutralityEngine');
const audit = require('../auditEngine');
const notifications = require('../notificationEngine');

const POLICY_MODES = [
  'enforce',
  'warn',
  'audit_only',
  'disabled'
];

const DEFAULT_POLICY = {
  mode: 'enforce',
  requireApprovalForHighRisk: true,
  requireApprovalForProduction: true,
  blockCriticalRiskWithoutIncident: true,
  allowEmergencyOverride: true,
  allowedEnvironments: ['development', 'staging', 'production'],
  blockedProviderModes: ['disabled', 'maintenance'],
  maintenanceWindows: [],
  blackoutWindows: [],
  maxStrategyRisk: 'high',
  maxCostTier: 'enterprise',
  requiredPermissions: {
    rotate: 'secret.rotate',
    revoke: 'secret.revoke',
    execute: 'secret.execute',
    approve: 'secret.approve',
    provider: 'ai.provider.manage'
  }
};

function now() {
  return new Date().toISOString();
}

function normalize(value = '') {
  return String(value || '').trim().toLowerCase();
}

function riskRank(level = 'low') {
  const l = normalize(level);
  if (l === 'critical') return 4;
  if (l === 'high') return 3;
  if (l === 'medium') return 2;
  return 1;
}

function inWindow(date = new Date(), windows = []) {
  if (!Array.isArray(windows) || !windows.length) return false;
  const hour = date.getUTCHours();
  const day = date.getUTCDay();

  return windows.some(w => {
    const days = Array.isArray(w.days) ? w.days : [day];
    const start = Number(w.startHour ?? w.start_hour ?? 0);
    const end = Number(w.endHour ?? w.end_hour ?? 24);
    return days.includes(day) && hour >= start && hour < end;
  });
}

function mergePolicy(input = {}) {
  return {
    ...DEFAULT_POLICY,
    ...(input.policy || {}),
    requiredPermissions: {
      ...DEFAULT_POLICY.requiredPermissions,
      ...((input.policy || {}).requiredPermissions || {})
    }
  };
}

function classifyAction(action = '') {
  const a = normalize(action);
  if (a.includes('rotate')) return 'rotate';
  if (a.includes('revoke') || a.includes('lockdown')) return 'revoke';
  if (a.includes('provider')) return 'provider';
  if (a.includes('execute') || a.includes('workflow') || a.includes('maintenance')) return 'execute';
  return 'execute';
}

function evaluatePermission(input = {}, policy = DEFAULT_POLICY) {
  const ctx = input.authContext || input.ctx || {};
  const actionType = classifyAction(input.action || input.strategy?.action || '');
  const permission = policy.requiredPermissions[actionType] || policy.requiredPermissions.execute;

  if (!permission) return { allowed: true, permission: null };

  const allowed = authorization.can(ctx, permission);

  return {
    allowed,
    permission,
    reason: allowed ? null : `Missing permission: ${permission}`
  };
}

function evaluateProviderPolicy(input = {}, policy = DEFAULT_POLICY) {
  const providerId = input.provider || input.providerId || input.provider_id;
  if (!providerId) return { allowed: true };

  const provider = aiProviders.providersList().find(p => p.id === normalize(providerId));

  if (!provider) {
    return {
      allowed: false,
      reason: 'Provider not registered.'
    };
  }

  if (policy.blockedProviderModes.includes(provider.mode)) {
    return {
      allowed: false,
      reason: `Provider mode blocked by policy: ${provider.mode}`,
      provider
    };
  }

  if (provider.enabled === false) {
    return {
      allowed: false,
      reason: 'Provider is disabled.',
      provider
    };
  }

  return { allowed: true, provider };
}

function evaluateTimePolicy(input = {}, policy = DEFAULT_POLICY) {
  const date = input.now ? new Date(input.now) : new Date();

  if (inWindow(date, policy.blackoutWindows)) {
    return {
      allowed: false,
      reason: 'Current time is inside a blackout window.'
    };
  }

  if (policy.maintenanceWindows.length && !inWindow(date, policy.maintenanceWindows)) {
    return {
      allowed: false,
      soft: true,
      reason: 'Current time is outside approved maintenance windows.'
    };
  }

  return { allowed: true };
}

function evaluateEnvironmentPolicy(input = {}, policy = DEFAULT_POLICY) {
  const env = input.environment || input.env || process.env.NODE_ENV || 'production';

  if (!policy.allowedEnvironments.includes(env)) {
    return {
      allowed: false,
      reason: `Environment not allowed by policy: ${env}`
    };
  }

  return { allowed: true, environment: env };
}

async function evaluateCompliancePolicy(input = {}, policy = DEFAULT_POLICY) {
  const compliance = await secretCompliance.complianceReport(input).catch(error => ({ error: error.message }));

  if ((compliance.vault?.nonCompliant || 0) > 0 && policy.mode === 'enforce') {
    return {
      allowed: false,
      reason: 'Compliance violations block execution.',
      compliance
    };
  }

  return { allowed: true, compliance };
}

async function evaluateGovernancePolicy(input = {}, policy = DEFAULT_POLICY) {
  const governance = await secretGovernance.lifecycleReport(input).catch(error => ({ error: error.message }));

  if (governance.operationalReadiness?.ready === false && policy.mode === 'enforce') {
    return {
      allowed: false,
      soft: true,
      reason: 'Operational readiness is blocked.',
      governance
    };
  }

  return { allowed: true, governance };
}

function evaluateStrategyPolicy(strategy = {}, input = {}, policy = DEFAULT_POLICY) {
  const maxRank = riskRank(policy.maxStrategyRisk);
  const strategyRank = riskRank(strategy.riskLevel || 'low');

  if (strategyRank > maxRank) {
    return {
      allowed: false,
      reason: `Strategy risk exceeds policy maximum: ${strategy.riskLevel}`
    };
  }

  if (policy.requireApprovalForHighRisk && strategyRank >= riskRank('high')) {
    return {
      allowed: true,
      approvalRequired: true,
      reason: 'High-risk strategy requires approval.'
    };
  }

  return { allowed: true, approvalRequired: false };
}

async function evaluatePolicy(input = {}) {
  const policy = mergePolicy(input);
  const strategy = input.strategy || input.recommendation || {};
  const checks = [];

  checks.push({ name: 'permission', ...(evaluatePermission(input, policy)) });
  checks.push({ name: 'provider', ...(evaluateProviderPolicy(input, policy)) });
  checks.push({ name: 'time', ...(evaluateTimePolicy(input, policy)) });
  checks.push({ name: 'environment', ...(evaluateEnvironmentPolicy(input, policy)) });
  checks.push({ name: 'strategy', ...(evaluateStrategyPolicy(strategy, input, policy)) });
  checks.push({ name: 'compliance', ...(await evaluateCompliancePolicy(input, policy)) });
  checks.push({ name: 'governance', ...(await evaluateGovernancePolicy(input, policy)) });

  const hardBlocks = checks.filter(c => c.allowed === false && !c.soft);
  const softBlocks = checks.filter(c => c.allowed === false && c.soft);
  const approvalRequired = checks.some(c => c.approvalRequired);

  const decision = {
    generatedAt: now(),
    mode: policy.mode,
    allowed: policy.mode === 'disabled' || policy.mode === 'audit_only' ? true : hardBlocks.length === 0,
    approvalRequired,
    hardBlocks,
    softBlocks,
    warnings: checks.filter(c => c.allowed === false).map(c => c.reason),
    checks
  };

  await audit.recordSecurityEvent({
    entityType: 'secret_policy_constraint',
    action: decision.allowed ? 'secret.policy.allowed' : 'secret.policy.blocked',
    summary: decision.allowed ? 'Secret policy evaluation allowed action.' : 'Secret policy evaluation blocked action.',
    organizationId: input.organizationId || input.organization_id || null,
    metadata: decision
  }).catch(() => null);

  return decision;
}

async function evaluateReasonedStrategy(input = {}) {
  const reasoning = input.reasoning || await secretReasoning.recommendStrategy(input);
  const strategy = reasoning.recommendation || reasoning.strategy || null;

  const policy = await evaluatePolicy({
    ...input,
    strategy,
    action: strategy?.action || input.action
  });

  return {
    generatedAt: now(),
    reasoning,
    policy,
    executable: policy.allowed && !policy.approvalRequired,
    approvalRequired: policy.approvalRequired,
    blocked: !policy.allowed
  };
}

async function requestPolicyApproval(input = {}) {
  const evaluation = input.evaluation || await evaluateReasonedStrategy(input);

  if (!evaluation.approvalRequired && !input.force) {
    return {
      requested: false,
      reason: 'Approval not required.',
      evaluation
    };
  }

  const approval = await approvals.requestApproval({
    organizationId: input.organizationId || input.organization_id || null,
    requestedBy: input.requestedBy || input.requested_by || null,
    entityType: 'secret_policy_strategy',
    entityId: input.entityId || input.entity_id || null,
    approvalType: 'secret_policy_execution',
    title: input.title || 'Secret policy execution approval',
    description: input.description || 'Approval required for secret intelligence strategy execution.',
    metadata: evaluation
  });

  return {
    requested: true,
    approval,
    evaluation
  };
}

function explainPolicyDecision(decision = {}) {
  if (decision.allowed && !decision.approvalRequired) {
    return 'Policy allows this action without approval.';
  }

  if (decision.allowed && decision.approvalRequired) {
    return 'Policy allows this action only after approval.';
  }

  const reasons = (decision.hardBlocks || []).map(b => b.reason).filter(Boolean);
  return `Policy blocks this action: ${reasons.join('; ') || 'unspecified reason'}.`;
}

async function policyReport(input = {}) {
  const evaluated = await evaluateReasonedStrategy(input);

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Policy & Constraint Report',
    executable: evaluated.executable,
    approvalRequired: evaluated.approvalRequired,
    blocked: evaluated.blocked,
    explanation: explainPolicyDecision(evaluated.policy),
    reasoningRecommendation: evaluated.reasoning?.recommendation || null,
    policy: evaluated.policy
  };
}

async function notifyPolicyReport(input = {}) {
  const report = await policyReport(input);

  if (input.targetMemberId || input.target_member_id) {
    await notifications.dispatch({
      targetMemberId: input.targetMemberId || input.target_member_id,
      title: 'Secret Policy Report',
      body: report.explanation,
      notificationType: 'secret_policy_report',
      metadata: report
    }).catch(() => null);
  }

  return report;
}

module.exports = {
  engine: 'secretIntelligencePolicyEngine',
  version: '1.0.0',
  initialized: true,

  POLICY_MODES,
  DEFAULT_POLICY,

  mergePolicy,
  riskRank,
  classifyAction,

  evaluatePermission,
  evaluateProviderPolicy,
  evaluateTimePolicy,
  evaluateEnvironmentPolicy,
  evaluateStrategyPolicy,
  evaluateCompliancePolicy,
  evaluateGovernancePolicy,

  evaluatePolicy,
  evaluateReasonedStrategy,
  requestPolicyApproval,
  explainPolicyDecision,
  policyReport,
  notifyPolicyReport
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()

if "secretPolicy:" not in s:
    s = s.replace(
        "  secretReasoning: require('./secretIntelligenceReasoningEngine')",
        "  secretReasoning: require('./secretIntelligenceReasoningEngine'),\n  secretPolicy: require('./secretIntelligencePolicyEngine')"
    )

p.write_text(s)
PY

node -c src/services/taiCore/secretIntelligencePolicyEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-W4 installed successfully."
