#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-W3 : Secret Intelligence Reasoning & Strategy Engine =="

mkdir -p src/services/taiCore/secretIntelligenceReasoningEngine

cat > src/services/taiCore/secretIntelligenceReasoningEngine/index.js <<'JS'
'use strict';

const secretMemory = require('../secretIntelligenceMemoryEngine');
const secretCopilot = require('../secretIntelligenceCopilotEngine');
const secretAiDecision = require('../secretAiDecisionEngine');
const secretRisk = require('../secretRiskIntelligenceEngine');
const secretCompliance = require('../secretComplianceEngine');
const secretGovernance = require('../secretGovernanceEngine');
const secretDashboard = require('../secretOperationsDashboardEngine');
const secretIncidents = require('../secretIncidentEngine');
const secretAutomation = require('../secretAutomationWorkflowEngine');
const aiProviders = require('../aiProviderNeutralityEngine');
const audit = require('../auditEngine');
const notifications = require('../notificationEngine');

function now() {
  return new Date().toISOString();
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

function scoreConfidence(input = {}) {
  let score = 60;

  if (input.evidenceCount >= 5) score += 15;
  if (input.memorySignals > 0) score += 10;
  if (input.contradictions > 0) score -= 20;
  if (input.unknowns > 0) score -= Math.min(25, input.unknowns * 5);
  if (input.riskLevel === 'low') score += 10;
  if (input.riskLevel === 'high') score -= 10;
  if (input.riskLevel === 'critical') score -= 20;

  return Math.max(0, Math.min(100, score));
}

function riskWeight(level = 'low') {
  const l = normalize(level);
  if (l === 'critical') return 100;
  if (l === 'high') return 75;
  if (l === 'medium') return 45;
  return 15;
}

function strategyScore(strategy = {}) {
  const confidence = Number(strategy.confidence || 50);
  const risk = riskWeight(strategy.riskLevel || 'low');
  const compliance = Number(strategy.complianceScore ?? 80);
  const operational = Number(strategy.operationalScore ?? 80);
  const memoryPenalty = Number(strategy.memoryPenalty || 0);

  return Math.round(
    confidence * 0.35 +
    (100 - risk) * 0.25 +
    compliance * 0.2 +
    operational * 0.15 -
    memoryPenalty
  );
}

async function collectEvidence(input = {}) {
  const secretKey = input.secretKey || input.secret_key || null;

  const [
    dashboard,
    risk,
    compliance,
    governance,
    incidents,
    memory,
    providerAdvice
  ] = await Promise.all([
    withTimeout(secretDashboard.dashboardSummary(input), 'dashboard_summary'),
    withTimeout(secretRisk.riskReport(input), 'risk_report'),
    withTimeout(secretCompliance.complianceReport(input), 'compliance_report'),
    withTimeout(secretGovernance.lifecycleReport(input), 'governance_report'),
    withTimeout(secretIncidents.incidentReport(input), 'incident_report'),
    Promise.resolve(secretMemory.memorySummary(input)),
    withTimeout(secretCopilot.providerAdvisory({ ...input, capability: input.capability || 'reasoning' }), 'provider_advisory')
  ]);

  let secretAdvice = null;
  if (secretKey) {
    secretAdvice = await withTimeout(
      secretCopilot.investigateSecret(input),
      'secret_investigation'
    );
  }

  return {
    generatedAt: now(),
    secretKey,
    dashboard,
    risk,
    compliance,
    governance,
    incidents,
    memory,
    providerAdvice,
    secretAdvice
  };
}

function generateHypotheses(input = {}, evidence = {}) {
  const hypotheses = [];

  if ((evidence.dashboard?.scorecard?.health?.missing || 0) > 0) {
    hypotheses.push({
      id: 'missing_credentials_block_readiness',
      title: 'Missing credentials are blocking operational readiness',
      riskLevel: 'high',
      basis: 'dashboard.health.missing'
    });
  }

  if ((evidence.risk?.summary?.medium || 0) > 0 || (evidence.risk?.summary?.high || 0) > 0) {
    hypotheses.push({
      id: 'risk_requires_review',
      title: 'One or more secrets require risk review before automation',
      riskLevel: (evidence.risk?.summary?.high || 0) > 0 ? 'high' : 'medium',
      basis: 'risk.summary'
    });
  }

  if ((evidence.compliance?.vault?.nonCompliant || 0) > 0) {
    hypotheses.push({
      id: 'compliance_violations_need_remediation',
      title: 'Compliance violations should be remediated before execution',
      riskLevel: 'high',
      basis: 'compliance.vault.nonCompliant'
    });
  }

  if (evidence.secretAdvice?.simulation?.safe === false) {
    hypotheses.push({
      id: 'secret_action_needs_staging',
      title: 'The proposed secret action should be staged',
      riskLevel: 'medium',
      basis: 'secretAdvice.simulation'
    });
  }

  if (!hypotheses.length) {
    hypotheses.push({
      id: 'platform_stable_monitor_only',
      title: 'No critical blocker detected; monitor and continue governance',
      riskLevel: 'low',
      basis: 'default'
    });
  }

  return hypotheses;
}

function detectUnknowns(input = {}, evidence = {}) {
  const unknowns = [];

  if (evidence.dashboard?.error || evidence.dashboard?.timedOut) unknowns.push('dashboard_status_uncertain');
  if (evidence.risk?.error || evidence.risk?.timedOut) unknowns.push('risk_status_uncertain');
  if (evidence.compliance?.error || evidence.compliance?.timedOut) unknowns.push('compliance_status_uncertain');
  if (evidence.governance?.error || evidence.governance?.timedOut) unknowns.push('governance_status_uncertain');
  if (!input.query && !input.message) unknowns.push('operator_intent_not_explicit');

  return unknowns;
}

function detectContradictions(evidence = {}) {
  const contradictions = [];

  const complianceScore = evidence.compliance?.score;
  const nonCompliant = evidence.compliance?.vault?.nonCompliant || 0;

  if (complianceScore === 100 && nonCompliant > 0) {
    contradictions.push('compliance_score_conflicts_with_non_compliant_count');
  }

  return contradictions;
}

function compareStrategies(input = {}, evidence = {}, hypotheses = []) {
  const memoryPenalty =
    (evidence.memory?.byType?.feedback || 0) > 0 ? 5 : 0;

  const complianceScore =
    evidence.compliance?.score ??
    evidence.dashboard?.scorecard?.complianceScore ??
    80;

  const strategies = [
    {
      id: 'monitor_only',
      title: 'Monitor and collect more evidence',
      action: 'monitor',
      riskLevel: 'low',
      confidence: 70,
      complianceScore,
      operationalScore: 70,
      memoryPenalty,
      pros: ['Lowest operational risk', 'Requires no immediate change'],
      cons: ['Does not fix blockers immediately']
    },
    {
      id: 'scheduled_maintenance',
      title: 'Run scheduled maintenance workflow',
      action: 'secret_scheduled_maintenance',
      riskLevel: 'medium',
      confidence: 78,
      complianceScore,
      operationalScore: 82,
      memoryPenalty,
      pros: ['Addresses multiple areas safely', 'Approval-aware'],
      cons: ['May require operator approval']
    },
    {
      id: 'targeted_remediation',
      title: 'Target the highest-priority blocker first',
      action: 'targeted_remediation',
      riskLevel: hypotheses.some(h => h.riskLevel === 'high') ? 'medium' : 'low',
      confidence: 84,
      complianceScore,
      operationalScore: 88,
      memoryPenalty,
      pros: ['Focused and controlled', 'Reduces blast radius'],
      cons: ['May leave secondary issues for later']
    }
  ];

  if ((evidence.risk?.summary?.high || 0) > 0 || (evidence.risk?.summary?.critical || 0) > 0) {
    strategies.push({
      id: 'incident_review',
      title: 'Open incident review before changes',
      action: 'secret_incident_workflow',
      riskLevel: 'high',
      confidence: 82,
      complianceScore,
      operationalScore: 75,
      memoryPenalty,
      pros: ['Best for high-risk situations', 'Improves auditability'],
      cons: ['Slower than direct remediation']
    });
  }

  return strategies
    .map(s => ({ ...s, score: strategyScore(s) }))
    .sort((a, b) => b.score - a.score);
}

async function simulateStrategies(input = {}, strategies = []) {
  const simulations = [];

  for (const strategy of strategies) {
    if (strategy.action === 'secret_scheduled_maintenance') {
      const sim = await withTimeout(
        secretCopilot.simulateOperationalPlan({
          ...input,
          query: 'run secret maintenance'
        }),
        'simulate_scheduled_maintenance',
        5000
      );

      simulations.push({
        strategyId: strategy.id,
        action: strategy.action,
        safe: sim.safeToExecute === true,
        approvalRequired: sim.approvalRequired === true,
        result: sim
      });
    } else {
      simulations.push({
        strategyId: strategy.id,
        action: strategy.action,
        safe: strategy.riskLevel !== 'high',
        approvalRequired: strategy.riskLevel !== 'low',
        result: { simulated: true }
      });
    }
  }

  return simulations;
}

async function reason(input = {}) {
  const evidence = await collectEvidence(input);
  const hypotheses = generateHypotheses(input, evidence);
  const unknowns = detectUnknowns(input, evidence);
  const contradictions = detectContradictions(evidence);
  const strategies = compareStrategies(input, evidence, hypotheses);
  const simulations = await simulateStrategies(input, strategies.slice(0, 3));

  const top = strategies[0] || null;
  const confidence = scoreConfidence({
    evidenceCount: Object.keys(evidence).filter(k => evidence[k] && !evidence[k].error).length,
    memorySignals: evidence.memory?.totalMemories || 0,
    contradictions: contradictions.length,
    unknowns: unknowns.length,
    riskLevel: top?.riskLevel || 'low'
  });

  const report = {
    generatedAt: now(),
    query: input.query || input.message || null,
    providerUsed: aiProviders.resolveProvider({ capability: 'reasoning' }),
    hypotheses,
    evidence,
    unknowns,
    contradictions,
    strategies,
    simulations,
    recommendation: top,
    confidence,
    explanation: top
      ? `Recommended strategy: ${top.title}. Confidence ${confidence}%.`
      : 'No strategy could be selected.'
  };

  await audit.recordSecurityEvent({
    entityType: 'secret_reasoning_strategy',
    action: 'secret.reasoning.completed',
    summary: report.explanation,
    organizationId: input.organizationId || input.organization_id || null,
    metadata: {
      recommendation: top,
      confidence,
      unknowns,
      contradictions
    }
  }).catch(() => null);

  secretMemory.remember({
    ...input,
    type: 'reasoning_report',
    importance: confidence >= 80 ? 75 : 60,
    topic: 'secret_strategy',
    content: report.explanation,
    metadata: {
      confidence,
      recommendation: top,
      unknowns,
      contradictions
    }
  });

  return report;
}

async function recommendStrategy(input = {}) {
  const report = await reason(input);

  return {
    generatedAt: now(),
    recommendation: report.recommendation,
    confidence: report.confidence,
    explanation: report.explanation,
    alternatives: report.strategies.slice(1, 4),
    unknowns: report.unknowns,
    contradictions: report.contradictions
  };
}

async function executiveReasoning(input = {}) {
  const report = await reason(input);

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Reasoning Brief',
    recommendation: report.recommendation,
    confidence: report.confidence,
    hypotheses: report.hypotheses.map(h => h.title),
    alternatives: report.strategies.slice(1, 3).map(s => ({
      title: s.title,
      score: s.score,
      riskLevel: s.riskLevel
    })),
    unknowns: report.unknowns,
    explanation: report.explanation
  };
}

async function notifyReasoningReport(input = {}) {
  const report = await executiveReasoning(input);

  if (input.targetMemberId || input.target_member_id) {
    await notifications.dispatch({
      targetMemberId: input.targetMemberId || input.target_member_id,
      title: 'Secret Intelligence Reasoning Report',
      body: `${report.explanation}`,
      notificationType: 'secret_reasoning_report',
      metadata: report
    }).catch(() => null);
  }

  return report;
}

module.exports = {
  engine: 'secretIntelligenceReasoningEngine',
  version: '1.0.0',
  initialized: true,

  scoreConfidence,
  riskWeight,
  strategyScore,

  collectEvidence,
  generateHypotheses,
  detectUnknowns,
  detectContradictions,
  compareStrategies,
  simulateStrategies,

  reason,
  recommendStrategy,
  executiveReasoning,
  notifyReasoningReport
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()

if "secretReasoning:" not in s:
    s = s.replace(
        "  secretMemory: require('./secretIntelligenceMemoryEngine')",
        "  secretMemory: require('./secretIntelligenceMemoryEngine'),\n  secretReasoning: require('./secretIntelligenceReasoningEngine')"
    )

p.write_text(s)
PY

node -c src/services/taiCore/secretIntelligenceReasoningEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-W3 installed successfully."
