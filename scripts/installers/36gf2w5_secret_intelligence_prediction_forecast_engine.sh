#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-W5 : Secret Intelligence Prediction & Forecast Engine =="

mkdir -p src/services/taiCore/secretIntelligencePredictionEngine

cat > src/services/taiCore/secretIntelligencePredictionEngine/index.js <<'JS'
'use strict';

const secretPolicy = require('../secretIntelligencePolicyEngine');
const secretReasoning = require('../secretIntelligenceReasoningEngine');
const secretMemory = require('../secretIntelligenceMemoryEngine');
const secretCopilot = require('../secretIntelligenceCopilotEngine');
const credentialHealth = require('../credentialHealthEngine');
const secretAutoRotation = require('../secretAutoRotationEngine');
const secretRisk = require('../secretRiskIntelligenceEngine');
const secretCompliance = require('../secretComplianceEngine');
const secretIncidents = require('../secretIncidentEngine');
const secretDashboard = require('../secretOperationsDashboardEngine');
const secretGovernance = require('../secretGovernanceEngine');
const aiProviders = require('../aiProviderNeutralityEngine');
const secretFailover = require('../secretFailoverEngine');
const audit = require('../auditEngine');
const notifications = require('../notificationEngine');

function now() {
  return new Date().toISOString();
}

function withTimeout(promise, label = 'operation', ms = 7000) {
  return Promise.race([
    promise,
    new Promise(resolve => {
      setTimeout(() => resolve({ error: `${label}_timeout`, timedOut: true }), ms);
    })
  ]);
}

function clamp(value, min = 0, max = 100) {
  return Math.max(min, Math.min(max, Number(value || 0)));
}

function horizonDays(horizon = '7d') {
  const h = String(horizon || '7d').toLowerCase();
  if (h.endsWith('h')) return Math.max(1, Math.ceil(Number(h.replace('h', '')) / 24));
  if (h.endsWith('d')) return Number(h.replace('d', '')) || 7;
  if (h.endsWith('m')) return (Number(h.replace('m', '')) || 1) * 30;
  return Number(h) || 7;
}

function confidenceScore({ evidenceCount = 0, timedOut = 0, memorySignals = 0 } = {}) {
  return clamp(55 + evidenceCount * 5 + Math.min(memorySignals, 10) - timedOut * 12);
}

function trajectory(current = 0, pressure = 0, days = 7) {
  const projected = clamp(current + pressure * Math.log2(days + 1));
  if (projected >= current + 20) return 'rising_fast';
  if (projected > current + 5) return 'rising';
  if (projected < current - 5) return 'falling';
  return 'stable';
}

async function collectForecastSignals(input = {}) {
  const [
    health,
    rotation,
    risk,
    compliance,
    incidents,
    dashboard,
    governance,
    failover,
    policy,
    reasoning,
    memory
  ] = await Promise.all([
    withTimeout(credentialHealth.checkAllCredentials(input), 'credential_health'),
    withTimeout(secretAutoRotation.orchestratorReport(input), 'rotation_orchestrator'),
    withTimeout(secretRisk.riskReport(input), 'risk_report'),
    withTimeout(secretCompliance.complianceReport(input), 'compliance_report'),
    withTimeout(secretIncidents.incidentReport(input), 'incident_report'),
    withTimeout(secretDashboard.dashboardSummary(input), 'dashboard_summary'),
    withTimeout(secretGovernance.lifecycleReport(input), 'governance_report'),
    withTimeout(secretFailover.failoverHealth(input), 'failover_health'),
    withTimeout(secretPolicy.policyReport(input), 'policy_report'),
    withTimeout(secretReasoning.recommendStrategy(input), 'reasoning_recommendation'),
    Promise.resolve(secretMemory.memorySummary(input))
  ]);

  return {
    generatedAt: now(),
    health,
    rotation,
    risk,
    compliance,
    incidents,
    dashboard,
    governance,
    failover,
    policy,
    reasoning,
    memory,
    providers: aiProviders.providersList()
  };
}

function predictCredentialFailure(signals = {}, input = {}) {
  const missing = signals.health?.summary?.missing || 0;
  const warning = signals.health?.summary?.warning || 0;
  const rotationDue = signals.health?.summary?.rotationDue || 0;

  const score = clamp(missing * 35 + warning * 20 + rotationDue * 25);

  return {
    type: 'credential_failure',
    probability: score,
    level: score >= 75 ? 'high' : score >= 40 ? 'medium' : 'low',
    horizon: input.horizon || '7d',
    evidence: { missing, warning, rotationDue },
    recommendation: score >= 40 ? 'Prioritize credential provisioning and rotation review.' : 'Continue monitoring credentials.'
  };
}

function predictComplianceDrift(signals = {}, input = {}) {
  const scoreNow = signals.compliance?.score ?? signals.dashboard?.scorecard?.complianceScore ?? 100;
  const nonCompliant = signals.compliance?.vault?.nonCompliant || 0;
  const warnings = signals.compliance?.vault?.warnings || 0;

  const drift = clamp((100 - scoreNow) + nonCompliant * 25 + warnings * 10);

  return {
    type: 'compliance_drift',
    probability: drift,
    level: drift >= 70 ? 'high' : drift >= 35 ? 'medium' : 'low',
    horizon: input.horizon || '30d',
    evidence: { scoreNow, nonCompliant, warnings },
    recommendation: drift >= 35 ? 'Schedule policy review and remediate compliance warnings.' : 'Compliance drift risk is currently low.'
  };
}

function predictIncidentLikelihood(signals = {}, input = {}) {
  const critical = signals.risk?.summary?.critical || 0;
  const high = signals.risk?.summary?.high || 0;
  const medium = signals.risk?.summary?.medium || 0;
  const incidentHigh = signals.incidents?.summary?.high || 0;
  const readinessBlocked = signals.dashboard?.scorecard?.ready === false ? 1 : 0;

  const probability = clamp(critical * 45 + high * 30 + medium * 10 + incidentHigh * 35 + readinessBlocked * 15);

  return {
    type: 'incident_likelihood',
    probability,
    level: probability >= 75 ? 'high' : probability >= 40 ? 'medium' : 'low',
    horizon: input.horizon || '7d',
    evidence: { critical, high, medium, incidentHigh, readinessBlocked },
    recommendation: probability >= 40 ? 'Prepare incident review and reduce high-risk secret exposure.' : 'Incident likelihood is currently low.'
  };
}

function predictProviderDegradation(signals = {}, input = {}) {
  const providers = signals.providers || [];
  const failoverHealthy = signals.failover?.healthy !== false;
  const degraded = providers.filter(p => p.enabled === false || ['maintenance', 'disabled'].includes(p.mode)).length;

  const probability = clamp(degraded * 30 + (failoverHealthy ? 0 : 35));

  return {
    type: 'provider_degradation',
    probability,
    level: probability >= 70 ? 'high' : probability >= 35 ? 'medium' : 'low',
    horizon: input.horizon || '24h',
    evidence: {
      providerCount: providers.length,
      degraded,
      failoverHealthy
    },
    recommendation: probability >= 35 ? 'Review AI provider modes and failover chain.' : 'Provider degradation risk is low.'
  };
}

function predictOperationalReadiness(signals = {}, input = {}) {
  const ready = signals.dashboard?.scorecard?.ready === true || signals.governance?.operationalReadiness?.ready === true;
  const blockers = signals.governance?.operationalReadiness?.blockers || signals.dashboard?.readiness?.blockers || [];
  const missing = signals.health?.summary?.missing || 0;

  const risk = clamp((ready ? 0 : 45) + blockers.length * 15 + missing * 25);

  return {
    type: 'operational_readiness',
    probability: risk,
    level: risk >= 70 ? 'high' : risk >= 35 ? 'medium' : 'low',
    horizon: input.horizon || '24h',
    evidence: { ready, blockers, missing },
    recommendation: risk >= 35 ? 'Resolve readiness blockers before autonomous execution.' : 'Operational readiness is stable.'
  };
}

function forecastScenario(signals = {}, input = {}) {
  const days = horizonDays(input.horizon || '7d');

  const predictions = [
    predictCredentialFailure(signals, input),
    predictComplianceDrift(signals, input),
    predictIncidentLikelihood(signals, input),
    predictProviderDegradation(signals, input),
    predictOperationalReadiness(signals, input)
  ];

  const maxProbability = Math.max(...predictions.map(p => p.probability));
  const pressure = predictions.reduce((sum, p) => sum + p.probability, 0) / predictions.length / 10;

  return {
    generatedAt: now(),
    horizon: input.horizon || '7d',
    days,
    predictions,
    overallRisk: Math.round(maxProbability),
    trajectory: trajectory(maxProbability, pressure, days),
    confidence: confidenceScore({
      evidenceCount: Object.keys(signals).filter(k => signals[k] && !signals[k].error).length,
      timedOut: Object.values(signals).filter(v => v && v.timedOut).length,
      memorySignals: signals.memory?.totalMemories || 0
    })
  };
}

async function predict(input = {}) {
  const signals = await collectForecastSignals(input);
  const forecast = forecastScenario(signals, input);

  await audit.recordSecurityEvent({
    entityType: 'secret_prediction_forecast',
    action: 'secret.prediction.generated',
    summary: `Secret prediction generated. Overall risk: ${forecast.overallRisk}.`,
    organizationId: input.organizationId || input.organization_id || null,
    metadata: {
      horizon: forecast.horizon,
      overallRisk: forecast.overallRisk,
      trajectory: forecast.trajectory,
      confidence: forecast.confidence
    }
  }).catch(() => null);

  secretMemory.remember({
    ...input,
    type: 'prediction_forecast',
    importance: forecast.overallRisk >= 70 ? 85 : 60,
    topic: 'secret_prediction',
    content: `Forecast ${forecast.horizon}: ${forecast.trajectory}, risk ${forecast.overallRisk}`,
    metadata: forecast
  });

  return {
    generatedAt: now(),
    signals,
    forecast
  };
}

async function forecastRiskTrajectory(input = {}) {
  const horizons = input.horizons || ['24h', '7d', '30d', '90d'];
  const reports = [];

  for (const horizon of horizons) {
    const report = await predict({ ...input, horizon });
    reports.push({
      horizon,
      overallRisk: report.forecast.overallRisk,
      trajectory: report.forecast.trajectory,
      confidence: report.forecast.confidence
    });
  }

  return {
    generatedAt: now(),
    horizons: reports,
    trend: reports[reports.length - 1]?.overallRisk > reports[0]?.overallRisk ? 'worsening' : 'stable_or_improving'
  };
}

async function whatIf(input = {}) {
  const base = await predict(input);

  const scenario = input.scenario || 'do_nothing';
  const adjusted = JSON.parse(JSON.stringify(base.forecast));

  if (scenario === 'do_nothing') {
    adjusted.overallRisk = clamp(adjusted.overallRisk + 15);
  }

  if (scenario === 'rotate_due_secrets') {
    adjusted.overallRisk = clamp(adjusted.overallRisk - 20);
  }

  if (scenario === 'provider_failure') {
    adjusted.overallRisk = clamp(adjusted.overallRisk + 25);
  }

  if (scenario === 'resolve_missing_credentials') {
    adjusted.overallRisk = clamp(adjusted.overallRisk - 30);
  }

  adjusted.scenario = scenario;
  adjusted.trajectory = trajectory(adjusted.overallRisk, adjusted.overallRisk / 12, horizonDays(input.horizon || '7d'));

  return {
    generatedAt: now(),
    scenario,
    base: base.forecast,
    adjusted,
    delta: adjusted.overallRisk - base.forecast.overallRisk
  };
}

async function earlyWarnings(input = {}) {
  const report = await predict(input);
  const warnings = report.forecast.predictions
    .filter(p => p.probability >= Number(input.threshold || 40))
    .map(p => ({
      type: p.type,
      level: p.level,
      probability: p.probability,
      recommendation: p.recommendation
    }));

  return {
    generatedAt: now(),
    threshold: Number(input.threshold || 40),
    warnings,
    overallRisk: report.forecast.overallRisk,
    confidence: report.forecast.confidence
  };
}

async function executiveForecast(input = {}) {
  const report = await predict(input);
  const warnings = await earlyWarnings(input);

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Prediction & Forecast Brief',
    horizon: report.forecast.horizon,
    overallRisk: report.forecast.overallRisk,
    trajectory: report.forecast.trajectory,
    confidence: report.forecast.confidence,
    topWarnings: warnings.warnings.slice(0, 5),
    topPredictions: report.forecast.predictions
      .sort((a, b) => b.probability - a.probability)
      .slice(0, 5)
  };
}

async function notifyForecast(input = {}) {
  const brief = await executiveForecast(input);

  if (input.targetMemberId || input.target_member_id) {
    await notifications.dispatch({
      targetMemberId: input.targetMemberId || input.target_member_id,
      title: 'Secret Forecast Brief',
      body: `Risk ${brief.overallRisk}, trajectory ${brief.trajectory}, confidence ${brief.confidence}.`,
      notificationType: 'secret_forecast_brief',
      metadata: brief
    }).catch(() => null);
  }

  return brief;
}

module.exports = {
  engine: 'secretIntelligencePredictionEngine',
  version: '1.0.0',
  initialized: true,

  horizonDays,
  confidenceScore,
  trajectory,

  collectForecastSignals,
  predictCredentialFailure,
  predictComplianceDrift,
  predictIncidentLikelihood,
  predictProviderDegradation,
  predictOperationalReadiness,

  forecastScenario,
  predict,
  forecastRiskTrajectory,
  whatIf,
  earlyWarnings,
  executiveForecast,
  notifyForecast
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()

if "secretPrediction:" not in s:
    s = s.replace(
        "  secretPolicy: require('./secretIntelligencePolicyEngine')",
        "  secretPolicy: require('./secretIntelligencePolicyEngine'),\n  secretPrediction: require('./secretIntelligencePredictionEngine')"
    )

p.write_text(s)
PY

node -c src/services/taiCore/secretIntelligencePredictionEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-W5 installed successfully."
