'use strict';

const copilotKernel = require('../copilotKernelEngine');
const aiProviders = require('../aiProviderNeutralityEngine');
const secretAiDecision = require('../secretAiDecisionEngine');
const secretAutomation = require('../secretAutomationWorkflowEngine');
const secretDashboard = require('../secretOperationsDashboardEngine');
const secretGovernance = require('../secretGovernanceEngine');
const secretIncidents = require('../secretIncidentEngine');
const secretRisk = require('../secretRiskIntelligenceEngine');
const secretCompliance = require('../secretComplianceEngine');
const secretFailover = require('../secretFailoverEngine');
const secretProviders = require('../secretProviderAdapterEngine');
const audit = require('../auditEngine');
const notifications = require('../notificationEngine');

function now() {
  return new Date().toISOString();
}

function normalize(value = '') {
  return String(value || '').trim().toLowerCase();
}

function withTimeout(promise, label = 'operation', ms = 8000) {
  return Promise.race([
    promise,
    new Promise(resolve => {
      setTimeout(() => resolve({
        error: `${label}_timeout`,
        timedOut: true
      }), ms);
    })
  ]);
}

function classifyQuestion(query = '') {
  const q = normalize(query);

  if (q.includes('risk') || q.includes('danger') || q.includes('blast')) return 'risk';
  if (q.includes('incident') || q.includes('breach') || q.includes('compromise')) return 'incident';
  if (q.includes('compliance') || q.includes('policy') || q.includes('violation')) return 'compliance';
  if (q.includes('governance') || q.includes('owner') || q.includes('lifecycle')) return 'governance';
  if (q.includes('provider') || q.includes('model') || q.includes('ai')) return 'provider';
  if (q.includes('rotate') || q.includes('rotation')) return 'rotation';
  if (q.includes('execute') || q.includes('run') || q.includes('maintenance')) return 'workflow';
  if (q.includes('summary') || q.includes('brief') || q.includes('report')) return 'brief';

  return 'general';
}

async function intelligenceContext(input = {}) {
  const [
    kernelBrief,
    advisory,
    dashboard,
    governance,
    risk,
    compliance,
    incidents,
    failover
  ] = await Promise.all([
    withTimeout(copilotKernel.brief(input).catch(error => ({ error: error.message })), 'kernel_brief'),
    withTimeout(secretAiDecision.advisoryReport(input).catch(error => ({ error: error.message })), 'advisory_report'),
    withTimeout(secretDashboard.dashboardSummary(input).catch(error => ({ error: error.message })), 'dashboard_summary'),
    withTimeout(secretGovernance.lifecycleReport(input).catch(error => ({ error: error.message })), 'governance_lifecycle'),
    withTimeout(secretRisk.riskReport(input).catch(error => ({ error: error.message })), 'risk_report'),
    withTimeout(secretCompliance.complianceReport(input).catch(error => ({ error: error.message })), 'compliance_report'),
    withTimeout(secretIncidents.incidentReport(input).catch(error => ({ error: error.message })), 'incident_report'),
    withTimeout(secretFailover.failoverHealth(input).catch(error => ({ error: error.message })), 'failover_health')
  ]);

  return {
    generatedAt: now(),
    query: input.query || input.message || null,
    mode: input.mode || 'operator',
    providerNeutrality: {
      providers: aiProviders.providersList(),
      dashboard: aiProviders.dashboardConfig()
    },
    kernelBrief,
    advisory,
    dashboard,
    governance,
    risk,
    compliance,
    incidents,
    failover,
    secretProviders: secretProviders.listProviders()
  };
}

function executiveSummary(ctx = {}) {
  return {
    readiness: ctx.kernelBrief?.readiness?.ready ?? ctx.dashboard?.scorecard?.ready ?? false,
    complianceScore: ctx.dashboard?.scorecard?.complianceScore ?? ctx.compliance?.score ?? null,
    governanceScore: ctx.governance?.governanceScore ?? null,
    riskSummary: ctx.risk?.summary || null,
    incidentSummary: ctx.incidents?.summary || null,
    recommendationCount: ctx.advisory?.recommendations?.length || 0,
    providerCount: ctx.providerNeutrality?.providers?.length || 0
  };
}

function explainSignals(ctx = {}) {
  const summary = executiveSummary(ctx);
  const explanations = [];

  if (summary.readiness === false) {
    explanations.push('Secret Platform is not fully operationally ready.');
  }

  if ((ctx.dashboard?.scorecard?.health?.missing || 0) > 0) {
    explanations.push('At least one required credential is missing.');
  }

  if ((summary.riskSummary?.critical || 0) > 0 || (summary.riskSummary?.high || 0) > 0) {
    explanations.push('High-risk or critical secret exposure exists.');
  }

  if ((ctx.compliance?.vault?.nonCompliant || 0) > 0) {
    explanations.push('Some vault secrets are non-compliant.');
  }

  if (!explanations.length) explanations.push('No critical secret-platform blocker was detected.');

  return explanations;
}

async function answer(input = {}) {
  const query = input.query || input.message || '';
  const topic = classifyQuestion(query);
  const ctx = await intelligenceContext(input);

  const kernel = await withTimeout(
    copilotKernel.ask({
      ...input,
      query
    }).catch(error => ({ error: error.message })),
    'kernel_ask',
    5000
  );

  const response = {
    generatedAt: now(),
    topic,
    answerType: 'secret_intelligence_response',
    summary: executiveSummary(ctx),
    explanation: explainSignals(ctx),
    topRecommendations: (ctx.advisory?.recommendations || []).slice(0, 5),
    kernel,
    providerAdvice: {
      availableProviders: ctx.providerNeutrality.providers.map(p => ({
        id: p.id,
        enabled: p.enabled,
        mode: p.mode,
        priority: p.priority,
        capabilities: p.capabilities
      }))
    }
  };

  await audit.recordSecurityEvent({
    entityType: 'secret_intelligence_copilot',
    action: 'secret.copilot.answer.generated',
    summary: `Secret Intelligence Copilot answered topic: ${topic}`,
    organizationId: input.organizationId || input.organization_id || null,
    metadata: {
      topic,
      query,
      recommendationCount: response.topRecommendations.length
    }
  }).catch(() => null);

  return response;
}

async function investigateSecret(input = {}) {
  const secretKey = input.secretKey || input.secret_key;
  if (!secretKey) throw new Error('secretKey is required.');

  const [advice, simulation, evidence] = await Promise.all([
    secretAiDecision.adviseSecret(secretKey, input).catch(error => ({ error: error.message })),
    secretAiDecision.simulateAction({ ...input, secretKey, action: input.action || 'rotate' }).catch(error => ({ error: error.message })),
    secretIncidents.collectEvidence({ ...input, secretKey }).catch(error => ({ error: error.message }))
  ]);

  return {
    generatedAt: now(),
    secretKey,
    advice,
    simulation,
    evidence,
    recommendation: simulation.safe === false
      ? 'Review and stage this action before execution.'
      : 'This action can be scheduled with normal controls.'
  };
}

async function recommendNextAction(input = {}) {
  const workflow = await withTimeout(
    secretAiDecision.recommendWorkflow(input).catch(error => ({ error: error.message })),
    'recommend_workflow',
    5000
  );

  const dashboard = await withTimeout(
    secretDashboard.dashboardSummary(input).catch(error => ({ error: error.message })),
    'dashboard_summary_for_next_action',
    5000
  );

  return {
    generatedAt: now(),
    selectedAction: workflow.selectedWorkflow || 'no_action',
    priority: workflow.priority || 0,
    reason: workflow.reason || workflow.error || 'No urgent action detected.',
    recommendation: workflow.recommendation || null,
    executiveSummary: {
      readiness: dashboard.scorecard?.ready ?? false,
      complianceScore: dashboard.scorecard?.complianceScore ?? null,
      providerCount: aiProviders.providersList().length,
      timedOut: Boolean(workflow.timedOut || dashboard.timedOut)
    }
  };
}

async function simulateOperationalPlan(input = {}) {
  const query = input.query || input.message || 'secret maintenance';
  const plan = await copilotKernel.plan({ ...input, query });
  const simulation = await copilotKernel.simulate({ ...input, plan });

  return {
    generatedAt: now(),
    query,
    plan,
    simulation,
    safeToExecute: simulation.safe && !simulation.requiresApproval,
    approvalRequired: simulation.requiresApproval
  };
}

async function executeApprovedPlan(input = {}) {
  if (input.approved !== true) {
    return {
      success: false,
      status: 'approval_required',
      message: 'Set approved:true to execute this Copilot plan.'
    };
  }

  return copilotKernel.execute(input);
}

async function executiveBrief(input = {}) {
  const ctx = await intelligenceContext(input);

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Copilot Executive Brief',
    summary: executiveSummary(ctx),
    explanation: explainSignals(ctx),
    topRecommendations: (ctx.advisory?.recommendations || []).slice(0, 10),
    providers: ctx.providerNeutrality.providers.map(p => ({
      id: p.id,
      mode: p.mode,
      enabled: p.enabled,
      capabilities: p.capabilities
    })),
    readiness: ctx.kernelBrief?.readiness || null
  };
}

async function notifyExecutiveBrief(input = {}) {
  const brief = await executiveBrief(input);

  if (input.targetMemberId || input.target_member_id) {
    await notifications.dispatch({
      targetMemberId: input.targetMemberId || input.target_member_id,
      title: 'Secret Intelligence Copilot Brief',
      body: `Recommendations: ${brief.topRecommendations.length}. Ready: ${brief.summary.readiness}.`,
      notificationType: 'secret_intelligence_copilot_brief',
      metadata: brief
    }).catch(() => null);
  }

  return brief;
}

async function providerAdvisory(input = {}) {
  const capability = input.capability || 'reasoning';
  const resolved = aiProviders.resolveProvider({ capability });
  const providers = aiProviders.providersByCapability(capability);

  return {
    generatedAt: now(),
    capability,
    resolvedProvider: resolved.success ? resolved.provider : null,
    candidates: providers,
    dashboardConfig: aiProviders.dashboardConfig()
  };
}

module.exports = {
  engine: 'secretIntelligenceCopilotEngine',
  version: '1.0.0',
  initialized: true,

  classifyQuestion,
  intelligenceContext,
  executiveSummary,
  explainSignals,

  answer,
  investigateSecret,
  recommendNextAction,
  simulateOperationalPlan,
  executeApprovedPlan,
  executiveBrief,
  notifyExecutiveBrief,
  providerAdvisory
};
