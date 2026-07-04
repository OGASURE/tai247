#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-V : Secret AI Decision & Advisory Engine =="

mkdir -p src/services/taiCore/secretAiDecisionEngine

cat > src/services/taiCore/secretAiDecisionEngine/index.js <<'JS'
const secretAutomation = require('../secretAutomationWorkflowEngine');
const secretDashboard = require('../secretOperationsDashboardEngine');
const secretGovernance = require('../secretGovernanceEngine');
const secretRisk = require('../secretRiskIntelligenceEngine');
const secretCompliance = require('../secretComplianceEngine');
const secretIncidents = require('../secretIncidentEngine');
const secretDependencies = require('../secretDependencyGraphEngine');
const secretAutoRotation = require('../secretAutoRotationEngine');
const secretFailover = require('../secretFailoverEngine');
const secretProviders = require('../secretProviderAdapterEngine');
const audit = require('../auditEngine');
const notifications = require('../notificationEngine');

function priorityFromRisk(level = 'low') {
  if (level === 'critical') return 100;
  if (level === 'high') return 75;
  if (level === 'medium') return 45;
  return 15;
}

function recommendation(title, priority, action, reason, metadata = {}) {
  return {
    title,
    priority,
    action,
    reason,
    metadata
  };
}

async function advisoryReport(input = {}) {
  const [
    workflow,
    dashboard,
    governance,
    risk,
    compliance,
    incidents,
    dependencyGraph,
    failover
  ] = await Promise.all([
    secretAutomation.workflowReport(input).catch(error => ({ error: error.message })),
    secretDashboard.dashboardSummary(input).catch(error => ({ error: error.message })),
    secretGovernance.lifecycleReport(input).catch(error => ({ error: error.message })),
    secretRisk.riskReport(input).catch(error => ({ error: error.message, profiles: [], summary: {} })),
    secretCompliance.complianceReport(input).catch(error => ({ error: error.message })),
    secretIncidents.incidentReport(input).catch(error => ({ error: error.message })),
    secretDependencies.buildDependencyGraph(input).catch(error => ({ error: error.message })),
    secretFailover.failoverHealth().catch(error => ({ error: error.message }))
  ]);

  const recommendations = [];

  if (workflow.readiness && workflow.readiness.ready === false) {
    recommendations.push(recommendation(
      'Run scheduled secret maintenance',
      70,
      'secret_scheduled_maintenance',
      'Operational readiness is currently blocked.',
      { blockers: workflow.readiness.blockers || [] }
    ));
  }

  if ((dashboard.scorecard?.health?.missing || 0) > 0) {
    recommendations.push(recommendation(
      'Provision missing credentials',
      95,
      'provision_missing_credentials',
      'One or more required credentials are missing.',
      { missing: dashboard.scorecard.health.missing }
    ));
  }

  if ((dashboard.scorecard?.rotationDue || 0) > 0) {
    recommendations.push(recommendation(
      'Rotate due secrets',
      80,
      'secret_rotation_workflow',
      'One or more secrets are due for rotation.',
      { rotationDue: dashboard.scorecard.rotationDue }
    ));
  }

  for (const profile of risk.profiles || []) {
    const priority = priorityFromRisk(profile.risk?.level);
    if (priority >= 45) {
      recommendations.push(recommendation(
        `Review ${profile.secretKey}`,
        priority,
        profile.risk?.level === 'critical' ? 'secret_incident_workflow' : 'risk_review',
        `Secret risk level is ${profile.risk?.level}.`,
        {
          secretKey: profile.secretKey,
          risk: profile.risk,
          recommendations: profile.recommendations || []
        }
      ));
    }
  }

  if ((compliance.vault?.nonCompliant || 0) > 0) {
    recommendations.push(recommendation(
      'Resolve secret compliance violations',
      85,
      'secret_compliance_workflow',
      'There are non-compliant secrets.',
      { nonCompliant: compliance.vault.nonCompliant }
    ));
  }

  if ((incidents.highRiskCount || 0) > 0) {
    recommendations.push(recommendation(
      'Open incident review',
      90,
      'secret_incident_workflow',
      'High-risk secrets require incident review.',
      { highRiskCount: incidents.highRiskCount }
    ));
  }

  if (failover.healthy === false) {
    recommendations.push(recommendation(
      'Repair failover provider chain',
      75,
      'provider_failover_review',
      'Failover health check failed.',
      { failover }
    ));
  }

  recommendations.sort((a, b) => b.priority - a.priority);

  return {
    generatedAt: new Date().toISOString(),
    decisionMode: input.mode || 'rules_advisory',
    executiveSummary: {
      readiness: workflow.readiness?.ready ?? false,
      complianceScore: dashboard.scorecard?.complianceScore ?? compliance.score ?? null,
      governanceScore: governance.governanceScore ?? null,
      riskSummary: risk.summary || null,
      incidentSummary: incidents.summary || null,
      recommendationCount: recommendations.length
    },
    signals: {
      workflow,
      dashboard: dashboard.scorecard || dashboard,
      governance,
      compliance,
      riskSummary: risk.summary || null,
      incidents,
      dependencyGraph: {
        secretCount: dependencyGraph.secretCount,
        dependencyCount: dependencyGraph.dependencyCount,
        edgeCount: dependencyGraph.edgeCount
      },
      failover,
      providers: secretProviders.listProviders()
    },
    recommendations
  };
}

async function adviseSecret(secretKey, input = {}) {
  if (!secretKey) throw new Error('secretKey is required.');

  const [profile, blast, failover, rotation] = await Promise.all([
    secretRisk.secretRiskProfile(secretKey, input).catch(error => ({ error: error.message })),
    secretDependencies.blastRadius(secretKey, input).catch(error => ({ error: error.message })),
    secretFailover.failoverHealth().catch(error => ({ error: error.message })),
    secretAutoRotation.orchestratorReport(input).catch(error => ({ error: error.message }))
  ]);

  const recommendations = [];

  if (profile.risk?.level === 'critical' || profile.risk?.level === 'high') {
    recommendations.push('Create incident review before changing this secret.');
  }

  if ((blast.affectedCount || 0) >= 5) {
    recommendations.push('Use staged rollout because blast radius is high.');
  }

  if (failover.healthy !== true) {
    recommendations.push('Repair failover before rotating or revoking this secret.');
  }

  if ((profile.recommendations || []).length) {
    recommendations.push(...profile.recommendations);
  }

  return {
    secretKey,
    risk: profile.risk || null,
    blastRadius: blast,
    failover,
    rotation,
    decision: recommendations.length ? 'review_before_action' : 'safe_to_schedule',
    recommendations
  };
}

async function simulateAction(input = {}) {
  const secretKey = input.secretKey || input.secret_key;
  const action = input.action || 'rotate';

  if (!secretKey) throw new Error('secretKey is required.');

  const advisory = await adviseSecret(secretKey, input);

  const impact = {
    action,
    secretKey,
    safe: advisory.decision === 'safe_to_schedule',
    expectedImpact: advisory.blastRadius?.affected || [],
    affectedCount: advisory.blastRadius?.affectedCount || 0,
    risk: advisory.risk,
    blockers: advisory.recommendations
  };

  if (action === 'revoke' && impact.affectedCount > 0) {
    impact.safe = false;
    impact.blockers.push('Revocation affects active dependencies.');
  }

  return impact;
}

async function recommendWorkflow(input = {}) {
  const report = await advisoryReport(input);
  const top = report.recommendations[0] || null;

  return {
    selectedWorkflow: top?.action || 'no_action',
    priority: top?.priority || 0,
    reason: top?.reason || 'No urgent secret workflow required.',
    recommendation: top,
    allRecommendations: report.recommendations
  };
}

async function notifyAdvisoryReport(input = {}) {
  const report = await advisoryReport(input);

  await audit.recordSecurityEvent({
    entityType: 'secret_ai_advisory',
    action: 'secret.ai_advisory.generated',
    summary: `Secret advisory generated with ${report.recommendations.length} recommendations.`,
    organizationId: input.organizationId || input.organization_id || null,
    metadata: {
      executiveSummary: report.executiveSummary,
      topRecommendation: report.recommendations[0] || null
    }
  }).catch(() => null);

  if (input.targetMemberId || input.target_member_id) {
    await notifications.dispatch({
      targetMemberId: input.targetMemberId || input.target_member_id,
      title: 'Secret AI advisory report',
      body: `Recommendations: ${report.recommendations.length}. Top: ${report.recommendations[0]?.title || 'None'}.`,
      notificationType: 'secret_ai_advisory',
      metadata: report.executiveSummary
    }).catch(() => null);
  }

  return report;
}

module.exports = {
  engine: 'secretAiDecisionEngine',
  version: '1.0.0',
  initialized: true,

  priorityFromRisk,
  advisoryReport,
  adviseSecret,
  simulateAction,
  recommendWorkflow,
  notifyAdvisoryReport
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()
if "secretAiDecision:" not in s:
    s = s.replace(
        "  secretAutomation: require('./secretAutomationWorkflowEngine')",
        "  secretAutomation: require('./secretAutomationWorkflowEngine'),\n  secretAiDecision: require('./secretAiDecisionEngine')"
    )
p.write_text(s)
PY

node -c src/services/taiCore/secretAiDecisionEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-V installed successfully."
