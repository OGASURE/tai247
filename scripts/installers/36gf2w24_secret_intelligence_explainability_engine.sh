#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-W24 : Secret Intelligence Explainability Engine =="

mkdir -p src/services/taiCore/secretIntelligenceExplainabilityEngine
mkdir -p docs/secret-intelligence/explainability

cat > src/services/taiCore/secretIntelligenceExplainabilityEngine/index.js <<'JS'
'use strict';

const fs = require('fs');
const path = require('path');

const graph = require('../secretIntelligenceKnowledgeGraphEngine');
const simulation = require('../secretIntelligenceSimulationLabEngine');
const evolution = require('../secretIntelligenceEvolutionEngine');

const ROOT = path.resolve(__dirname, '../../../..');
const EXPLAIN_DOCS = path.join(ROOT, 'docs/secret-intelligence/explainability');

const EXPLANATION_TYPES = [
  'decision',
  'simulation',
  'risk',
  'dependency',
  'recommendation',
  'failure',
  'workflow',
  'module',
  'system'
];

const AUDIENCE_LEVELS = [
  'developer',
  'admin',
  'executive',
  'operator',
  'auditor'
];

const explanationHistory = [];
const MAX_HISTORY = 500;

function now() {
  return new Date().toISOString();
}

function id(prefix = 'explain') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value ?? null));
}

function recordExplanation(row = {}) {
  const record = {
    id: row.id || id('explanation_record'),
    createdAt: now(),
    ...row
  };

  explanationHistory.push(record);
  while (explanationHistory.length > MAX_HISTORY) explanationHistory.shift();

  return record;
}

function listExplanationHistory(input = {}) {
  const limit = Number(input.limit || 50);
  let rows = explanationHistory.slice();

  if (input.type) rows = rows.filter(r => r.type === input.type);
  if (input.audience) rows = rows.filter(r => r.audience === input.audience);

  return rows.slice(-limit).reverse().map(clone);
}

function explainDependency(input = {}) {
  graph.buildKnowledgeGraph();

  const from = input.from || input.source || 'module:secretWorkflow';
  const to = input.to || input.target || 'module:secretKnowledgeGraph';
  const pathResult = graph.shortestPath({ from, to });
  const related = graph.neighbors({ nodeId: from });

  const explanation = {
    id: id('dependency_explanation'),
    generatedAt: now(),
    type: 'dependency',
    audience: input.audience || 'developer',
    title: 'Secret Intelligence Dependency Explanation',
    question: `How is ${from} connected to ${to}?`,
    answer: pathResult.success
      ? `${from} connects to ${to} through ${pathResult.length} graph step(s).`
      : `No direct graph path was found from ${from} to ${to}.`,
    evidence: {
      path: pathResult,
      relatedEdges: related.edges.length,
      relatedNodes: related.nodes.length
    },
    confidence: pathResult.success ? 0.92 : 0.55
  };

  recordExplanation(explanation);
  return explanation;
}

function explainSimulation(input = {}) {
  const result =
    input.result ||
    simulation.runSimulation({
      type: input.type || 'workflow',
      variables: input.variables || {},
      faultInjection: input.faultInjection || []
    });

  const explanation = {
    id: id('simulation_explanation'),
    generatedAt: now(),
    type: 'simulation',
    audience: input.audience || 'operator',
    title: 'Secret Intelligence Simulation Explanation',
    question: 'What does this simulation result mean?',
    answer:
      result.outcome === 'high_risk'
        ? 'The simulated scenario is high risk and should not be executed directly in production.'
        : result.outcome === 'medium_risk'
          ? 'The simulated scenario has moderate risk and should use staged rollout with monitoring.'
          : result.outcome === 'low_risk'
            ? 'The simulated scenario has low risk and may proceed with normal safeguards.'
            : 'The simulated scenario appears safe under current assumptions.',
    evidence: {
      scenarioId: result.scenarioId,
      scenarioType: result.scenarioType,
      riskScore: result.riskScore,
      outcome: result.outcome,
      projection: result.projection,
      recommendations: result.recommendations
    },
    confidence:
      result.riskScore >= 80 ? 0.9 :
      result.riskScore >= 55 ? 0.84 :
      0.78
  };

  recordExplanation(explanation);
  return explanation;
}

function explainEvolutionRecommendation(input = {}) {
  const signals = evolution.collectEvolutionSignals();
  const recommendations = evolution.recommendNextModules({ signals });
  const selected =
    input.recommendation ||
    recommendations.find(r => r.exportKey === input.exportKey) ||
    recommendations[0] ||
    null;

  const explanation = {
    id: id('recommendation_explanation'),
    generatedAt: now(),
    type: 'recommendation',
    audience: input.audience || 'executive',
    title: 'Secret Intelligence Evolution Recommendation Explanation',
    question: 'Why is this the next recommended module?',
    answer: selected
      ? `${selected.module} is recommended because ${selected.reason}`
      : 'No evolution recommendation is currently available.',
    evidence: {
      selected,
      maturity: evolution.maturityScore(signals),
      technicalDebt: evolution.technicalDebtScore(signals),
      recommendationCount: recommendations.length
    },
    confidence: selected ? 0.88 : 0.4
  };

  recordExplanation(explanation);
  return explanation;
}

function explainRisk(input = {}) {
  const scenario = simulation.createScenario({
    name: input.name || 'Explainability Risk Scenario',
    type: input.scenarioType || input.type || 'custom',
    variables: input.variables || {},
    faultInjection: input.faultInjection || input.fault_injection || []
  });

  const plan = simulation.planSimulation({ scenario });
  const score = simulation.riskScore(plan);
  const outcome = simulation.outcomeLabel(score);

  const drivers = [];

  if (scenario.type === 'failure') drivers.push('Failure scenario increases operational risk.');
  if (scenario.type === 'load') drivers.push('Load scenario increases capacity risk.');
  if (scenario.type === 'module_install') drivers.push('Module installation can affect dependency stability.');
  if ((scenario.faultInjection || []).length) drivers.push('Fault injection increases projected risk.');
  if (!drivers.length) drivers.push('No major risk driver detected.');

  const explanation = {
    id: id('risk_explanation'),
    generatedAt: now(),
    type: 'risk',
    audience: input.audience || 'operator',
    title: 'Secret Intelligence Risk Explanation',
    question: 'Why did the scenario receive this risk level?',
    answer: `The scenario is classified as ${outcome} with a risk score of ${score}.`,
    evidence: {
      scenario,
      riskScore: score,
      outcome,
      drivers
    },
    confidence: 0.82
  };

  recordExplanation(explanation);
  return explanation;
}

function explainModule(input = {}) {
  graph.buildKnowledgeGraph();

  const exportKey = input.exportKey || input.module || 'secretWorkflow';
  const moduleNodeId = graph.nodeId('module', exportKey);
  const node = graph.getNode(moduleNodeId);
  const related = graph.neighbors({ nodeId: moduleNodeId });
  const capabilities = graph.findRelatedCapabilities({
    query: exportKey.replace(/^secret/, ''),
    limit: 10
  });

  const explanation = {
    id: id('module_explanation'),
    generatedAt: now(),
    type: 'module',
    audience: input.audience || 'developer',
    title: 'Secret Intelligence Module Explanation',
    question: `What does ${exportKey} do and how is it connected?`,
    answer: node
      ? `${exportKey} is represented in the knowledge graph with ${related.edges.length} relationship(s) and ${capabilities.length} related capability match(es).`
      : `${exportKey} was not found in the current knowledge graph.`,
    evidence: {
      node,
      relationships: related.edges.length,
      neighbors: related.nodes.slice(0, 10),
      capabilities
    },
    confidence: node ? 0.9 : 0.45
  };

  recordExplanation(explanation);
  return explanation;
}

function explainDecision(input = {}) {
  const decision = input.decision || input.action || 'continue_normal_operations';
  const reason = input.reason || 'The current platform signals are healthy and no blocking issue was detected.';

  const explanation = {
    id: id('decision_explanation'),
    generatedAt: now(),
    type: 'decision',
    audience: input.audience || 'admin',
    title: 'Secret Intelligence Decision Explanation',
    question: `Why did the system choose ${decision}?`,
    answer: reason,
    evidence: {
      decision,
      reason,
      factors: input.factors || [],
      source: input.source || 'manual_or_system'
    },
    confidence: Number(input.confidence || 0.75)
  };

  recordExplanation(explanation);
  return explanation;
}

function explainFailure(input = {}) {
  const failure = input.failure || input.error || 'unknown_failure';

  const explanation = {
    id: id('failure_explanation'),
    generatedAt: now(),
    type: 'failure',
    audience: input.audience || 'operator',
    title: 'Secret Intelligence Failure Explanation',
    question: 'What failed and what should be checked?',
    answer: `The failure "${failure}" should be checked against graph dependencies, simulation risk, and state snapshots.`,
    evidence: {
      failure,
      likelyCauses: input.likelyCauses || [
        'Dependency issue',
        'Invalid runtime state',
        'Missing adapter or installer',
        'Policy or certification block'
      ],
      recommendedChecks: [
        'Run certification.',
        'Run self-healing.',
        'Inspect knowledge graph neighbors.',
        'Create state snapshot before repair.'
      ]
    },
    confidence: 0.7
  };

  recordExplanation(explanation);
  return explanation;
}

function explain(input = {}) {
  const type = input.type || 'decision';

  if (type === 'dependency') return explainDependency(input);
  if (type === 'simulation') return explainSimulation(input);
  if (type === 'recommendation') return explainEvolutionRecommendation(input);
  if (type === 'risk') return explainRisk(input);
  if (type === 'module') return explainModule(input);
  if (type === 'failure') return explainFailure(input);

  return explainDecision(input);
}

function summarizeExplanation(explanation = {}, input = {}) {
  const audience = input.audience || explanation.audience || 'admin';

  return {
    id: explanation.id,
    generatedAt: now(),
    audience,
    title: explanation.title,
    summary:
      audience === 'executive'
        ? explanation.answer
        : `${explanation.answer} Confidence: ${Math.round((explanation.confidence || 0) * 100)}%.`,
    confidence: explanation.confidence,
    evidenceKeys: Object.keys(explanation.evidence || {})
  };
}

function explanationDashboard(input = {}) {
  const rows = listExplanationHistory({ limit: input.limit || 50 });
  const byType = {};
  const byAudience = {};

  for (const row of rows) {
    byType[row.type] = (byType[row.type] || 0) + 1;
    byAudience[row.audience] = (byAudience[row.audience] || 0) + 1;
  }

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Explainability Dashboard',
    total: rows.length,
    byType,
    byAudience,
    latest: rows.slice(0, Number(input.latest || 10))
  };
}

function explanationReport(input = {}) {
  const moduleExplanation = explainModule({
    exportKey: input.exportKey || 'secretWorkflow',
    audience: input.audience || 'developer'
  });

  const recommendationExplanation = explainEvolutionRecommendation({
    audience: input.audience || 'executive'
  });

  const riskExplanation = explainRisk({
    type: input.scenarioType || 'workflow',
    audience: input.audience || 'operator'
  });

  const dashboard = explanationDashboard(input);

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Explainability Report',
    explanations: [
      moduleExplanation,
      recommendationExplanation,
      riskExplanation
    ],
    summaries: [
      summarizeExplanation(moduleExplanation, input),
      summarizeExplanation(recommendationExplanation, input),
      summarizeExplanation(riskExplanation, input)
    ],
    dashboard
  };
}

function writeExplanationReport(input = {}) {
  fs.mkdirSync(EXPLAIN_DOCS, { recursive: true });

  const report = explanationReport(input);
  const reportPath = path.join(EXPLAIN_DOCS, 'explainability-report.json');
  const dashboardPath = path.join(EXPLAIN_DOCS, 'explainability-dashboard.json');
  const historyPath = path.join(EXPLAIN_DOCS, 'explanation-history.json');

  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  fs.writeFileSync(dashboardPath, JSON.stringify(report.dashboard, null, 2));
  fs.writeFileSync(historyPath, JSON.stringify(listExplanationHistory({ limit: 1000 }), null, 2));

  return {
    generatedAt: now(),
    outputDir: EXPLAIN_DOCS,
    files: {
      report: reportPath,
      dashboard: dashboardPath,
      history: historyPath
    }
  };
}

module.exports = {
  engine: 'secretIntelligenceExplainabilityEngine',
  version: '1.0.0',
  initialized: true,

  EXPLANATION_TYPES,
  AUDIENCE_LEVELS,

  explain,
  explainDecision,
  explainDependency,
  explainSimulation,
  explainEvolutionRecommendation,
  explainRisk,
  explainModule,
  explainFailure,

  summarizeExplanation,
  recordExplanation,
  listExplanationHistory,

  explanationDashboard,
  explanationReport,
  writeExplanationReport
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()

if "secretExplainability:" not in s:
    s = s.replace(
        "  secretSimulationLab: require('./secretIntelligenceSimulationLabEngine')",
        "  secretSimulationLab: require('./secretIntelligenceSimulationLabEngine'),\n  secretExplainability: require('./secretIntelligenceExplainabilityEngine')"
    )

p.write_text(s)
PY

node -c src/services/taiCore/secretIntelligenceExplainabilityEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-W24 installed successfully."
