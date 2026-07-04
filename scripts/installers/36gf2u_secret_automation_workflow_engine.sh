#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-U : Secret Automation & Workflow Engine =="

mkdir -p src/services/taiCore/secretAutomationWorkflowEngine

cat > src/services/taiCore/secretAutomationWorkflowEngine/index.js <<'JS'
const secretGovernance = require('../secretGovernanceEngine');
const secretDashboard = require('../secretOperationsDashboardEngine');
const secretIncidents = require('../secretIncidentEngine');
const secretRisk = require('../secretRiskIntelligenceEngine');
const secretCompliance = require('../secretComplianceEngine');
const secretAutoRotation = require('../secretAutoRotationEngine');
const secretFailover = require('../secretFailoverEngine');
const secretProviders = require('../secretProviderAdapterEngine');
const secretLockdown = require('../secretLockdownEngine');
const audit = require('../auditEngine');
const notifications = require('../notificationEngine');

async function executeAction(action = {}, context = {}) {
  const type = action.type || action.action;

  if (!type) throw new Error('action.type is required.');

  switch (type) {
    case 'dashboard_summary':
      return secretDashboard.dashboardSummary({ ...context, ...(action.input || {}) });

    case 'security_center':
      return secretDashboard.securityCenter({ ...context, ...(action.input || {}) });

    case 'operational_readiness':
      return secretDashboard.operationalReadiness({ ...context, ...(action.input || {}) });

    case 'rotation_due':
      return secretAutoRotation.rotateDueSecrets({ ...context, ...(action.input || {}), dryRun: Boolean(action.dryRun) });

    case 'rotate_one':
      return secretAutoRotation.rotateOne({ ...context, ...(action.input || {}) });

    case 'compliance_report':
      return secretCompliance.complianceReport({ ...context, ...(action.input || {}) });

    case 'risk_report':
      return secretRisk.riskReport({ ...context, ...(action.input || {}) });

    case 'incident_report':
      return secretIncidents.incidentReport({ ...context, ...(action.input || {}) });

    case 'create_incident':
      return secretIncidents.createIncident({ ...context, ...(action.input || {}) });

    case 'incident_playbook':
      return secretIncidents.runPlaybook({ ...context, ...(action.input || {}) });

    case 'governance_report':
      return secretGovernance.lifecycleReport({ ...context, ...(action.input || {}) });

    case 'governance_approval':
      return secretGovernance.requestLifecycleApproval({ ...context, ...(action.input || {}) });

    case 'failover_health':
      return secretFailover.failoverHealth({ ...context, ...(action.input || {}) });

    case 'provider_health':
      return secretProviders.healthCheck({ ...context, ...(action.input || {}) });

    case 'emergency_lockdown':
      return secretLockdown.emergencyLockdown({ ...context, ...(action.input || {}) });

    default:
      throw new Error(`Unknown automation action: ${type}`);
  }
}

async function runWorkflow(input = {}) {
  const workflow = input.workflow || input.name || 'custom';
  const actions = input.actions || [];
  const context = input.context || input;
  const started = Date.now();

  const results = [];

  for (const action of actions) {
    const actionStarted = Date.now();

    try {
      const result = await executeAction(action, context);
      results.push({
        action: action.type || action.action,
        success: true,
        durationMs: Date.now() - actionStarted,
        result
      });
    } catch (error) {
      results.push({
        action: action.type || action.action,
        success: false,
        durationMs: Date.now() - actionStarted,
        error: error.message
      });

      if (action.stopOnFailure !== false) break;
    }
  }

  const success = results.every(r => r.success);

  await audit.recordSecurityEvent({
    entityType: 'secret_automation_workflow',
    action: success ? 'secret.workflow.completed' : 'secret.workflow.failed',
    summary: `Secret workflow ${success ? 'completed' : 'failed'}: ${workflow}`,
    organizationId: input.organizationId || input.organization_id || null,
    metadata: {
      workflow,
      success,
      results: results.map(r => ({
        action: r.action,
        success: r.success,
        error: r.error || null,
        durationMs: r.durationMs
      }))
    }
  }).catch(() => null);

  return {
    workflow,
    success,
    startedAt: new Date(Date.now() - (Date.now() - started)).toISOString(),
    completedAt: new Date().toISOString(),
    durationMs: Date.now() - started,
    results
  };
}

async function runRotationWorkflow(input = {}) {
  return runWorkflow({
    ...input,
    workflow: 'secret_rotation_workflow',
    actions: [
      { type: 'operational_readiness', stopOnFailure: false },
      { type: 'failover_health', stopOnFailure: false },
      { type: 'rotation_due', input: { dryRun: Boolean(input.dryRun) }, stopOnFailure: false },
      { type: 'dashboard_summary', stopOnFailure: false }
    ]
  });
}

async function runComplianceWorkflow(input = {}) {
  return runWorkflow({
    ...input,
    workflow: 'secret_compliance_workflow',
    actions: [
      { type: 'compliance_report', stopOnFailure: false },
      { type: 'risk_report', stopOnFailure: false },
      { type: 'governance_report', stopOnFailure: false },
      { type: 'dashboard_summary', stopOnFailure: false }
    ]
  });
}

async function runRiskWorkflow(input = {}) {
  return runWorkflow({
    ...input,
    workflow: 'secret_risk_workflow',
    actions: [
      { type: 'risk_report', stopOnFailure: false },
      { type: 'incident_report', stopOnFailure: false },
      { type: 'security_center', stopOnFailure: false }
    ]
  });
}

async function runIncidentWorkflow(input = {}) {
  const actions = [
    { type: 'create_incident', input, stopOnFailure: false }
  ];

  if (input.playbook) {
    actions.push({ type: 'incident_playbook', input, stopOnFailure: false });
  }

  actions.push({ type: 'security_center', stopOnFailure: false });

  return runWorkflow({
    ...input,
    workflow: 'secret_incident_workflow',
    actions
  });
}

async function runGovernanceWorkflow(input = {}) {
  return runWorkflow({
    ...input,
    workflow: 'secret_governance_workflow',
    actions: [
      { type: 'governance_report', stopOnFailure: false },
      { type: 'compliance_report', stopOnFailure: false },
      { type: 'operational_readiness', stopOnFailure: false }
    ]
  });
}

async function runScheduledMaintenance(input = {}) {
  return runWorkflow({
    ...input,
    workflow: 'secret_scheduled_maintenance',
    actions: [
      { type: 'provider_health', input: { provider: 'supabase' }, stopOnFailure: false },
      { type: 'failover_health', stopOnFailure: false },
      { type: 'rotation_due', input: { dryRun: Boolean(input.dryRun) }, stopOnFailure: false },
      { type: 'compliance_report', stopOnFailure: false },
      { type: 'risk_report', stopOnFailure: false },
      { type: 'incident_report', stopOnFailure: false },
      { type: 'governance_report', stopOnFailure: false },
      { type: 'dashboard_summary', stopOnFailure: false }
    ]
  });
}

async function workflowReport(input = {}) {
  const dashboard = await secretDashboard.dashboardSummary(input);
  const readiness = await secretDashboard.operationalReadiness(input);
  const governance = await secretGovernance.lifecycleReport(input);
  const risk = await secretRisk.riskReport(input);

  return {
    generatedAt: new Date().toISOString(),
    readiness,
    governanceScore: governance.governanceScore,
    complianceScore: dashboard.scorecard.complianceScore,
    riskSummary: risk.summary,
    suggestedWorkflows: [
      readiness.ready ? null : 'secret_scheduled_maintenance',
      (risk.summary?.critical || 0) > 0 ? 'secret_incident_workflow' : null,
      (dashboard.scorecard.rotationDue || 0) > 0 ? 'secret_rotation_workflow' : null
    ].filter(Boolean)
  };
}

async function notifyWorkflowReport(input = {}) {
  const report = await workflowReport(input);

  if (input.targetMemberId || input.target_member_id) {
    await notifications.dispatch({
      targetMemberId: input.targetMemberId || input.target_member_id,
      title: 'Secret automation workflow report',
      body: `Ready: ${report.readiness.ready}. Suggested workflows: ${report.suggestedWorkflows.join(', ') || 'none'}.`,
      notificationType: 'secret_workflow_report',
      metadata: report
    }).catch(() => null);
  }

  return report;
}

module.exports = {
  engine: 'secretAutomationWorkflowEngine',
  version: '1.0.0',
  initialized: true,

  executeAction,
  runWorkflow,
  runRotationWorkflow,
  runComplianceWorkflow,
  runRiskWorkflow,
  runIncidentWorkflow,
  runGovernanceWorkflow,
  runScheduledMaintenance,
  workflowReport,
  notifyWorkflowReport
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()
if "secretAutomation:" not in s:
    s = s.replace(
        "  secretGovernance: require('./secretGovernanceEngine')",
        "  secretGovernance: require('./secretGovernanceEngine'),\n  secretAutomation: require('./secretAutomationWorkflowEngine')"
    )
p.write_text(s)
PY

node -c src/services/taiCore/secretAutomationWorkflowEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-U installed successfully."
