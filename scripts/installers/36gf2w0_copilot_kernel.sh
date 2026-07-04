#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-W0 : Copilot Kernel =="

mkdir -p src/services/taiCore/copilotKernelEngine

cat > src/services/taiCore/copilotKernelEngine/index.js <<'JS'
'use strict';

const audit = require('../auditEngine');
const notifications = require('../notificationEngine');
const aiProviders = require('../aiProviderNeutralityEngine');
const secretAiDecision = require('../secretAiDecisionEngine');
const secretAutomation = require('../secretAutomationWorkflowEngine');
const secretGovernance = require('../secretGovernanceEngine');
const secretDashboard = require('../secretOperationsDashboardEngine');
const secretIncidents = require('../secretIncidentEngine');
const secretRisk = require('../secretRiskIntelligenceEngine');
const secretCompliance = require('../secretComplianceEngine');
const secretProviders = require('../secretProviderAdapterEngine');

const capabilities = new Map();
const tools = new Map();
const intents = new Map();
const sessions = new Map();
const events = [];

function now() {
  return new Date().toISOString();
}

function normalize(value = '') {
  return String(value || '').trim().toLowerCase();
}

function id(prefix = 'copilot') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function safeError(error) {
  return {
    message: error?.message || String(error || 'Unknown error'),
    name: error?.name || 'Error'
  };
}

function emitEvent(type, payload = {}) {
  const event = {
    id: id('event'),
    type,
    payload,
    createdAt: now()
  };
  events.push(event);
  if (events.length > 1000) events.shift();
  return event;
}

function listEvents(input = {}) {
  const limit = Number(input.limit || 100);
  const type = input.type ? normalize(input.type) : null;
  return events
    .filter(e => !type || normalize(e.type) === type)
    .slice(-limit)
    .reverse();
}

function registerCapability(input = {}) {
  if (!input.id) throw new Error('capability id is required.');
  if (typeof input.handler !== 'function') throw new Error('capability handler is required.');

  const capability = {
    id: normalize(input.id),
    title: input.title || input.id,
    domain: input.domain || 'general',
    description: input.description || null,
    riskLevel: input.riskLevel || 'low',
    requiresApproval: Boolean(input.requiresApproval),
    tags: input.tags || [],
    inputSchema: input.inputSchema || {},
    outputSchema: input.outputSchema || {},
    handler: input.handler,
    enabled: input.enabled !== false,
    createdAt: now(),
    metadata: input.metadata || {}
  };

  capabilities.set(capability.id, capability);
  emitEvent('capability.registered', { capabilityId: capability.id });
  return publicCapability(capability);
}

function publicCapability(capability) {
  return {
    id: capability.id,
    title: capability.title,
    domain: capability.domain,
    description: capability.description,
    riskLevel: capability.riskLevel,
    requiresApproval: capability.requiresApproval,
    tags: capability.tags,
    inputSchema: capability.inputSchema,
    outputSchema: capability.outputSchema,
    enabled: capability.enabled,
    createdAt: capability.createdAt,
    metadata: capability.metadata
  };
}

function listCapabilities(input = {}) {
  const domain = input.domain ? normalize(input.domain) : null;
  const tag = input.tag ? normalize(input.tag) : null;

  return [...capabilities.values()]
    .filter(c => c.enabled)
    .filter(c => !domain || normalize(c.domain) === domain)
    .filter(c => !tag || (c.tags || []).map(normalize).includes(tag))
    .map(publicCapability);
}

function getCapability(capabilityId) {
  return capabilities.get(normalize(capabilityId)) || null;
}

function registerTool(input = {}) {
  if (!input.id) throw new Error('tool id is required.');
  if (!input.capabilityId) throw new Error('tool capabilityId is required.');

  const tool = {
    id: normalize(input.id),
    capabilityId: normalize(input.capabilityId),
    title: input.title || input.id,
    description: input.description || null,
    enabled: input.enabled !== false,
    gui: input.gui || {},
    metadata: input.metadata || {},
    createdAt: now()
  };

  tools.set(tool.id, tool);
  emitEvent('tool.registered', { toolId: tool.id, capabilityId: tool.capabilityId });
  return tool;
}

function listTools(input = {}) {
  const capabilityId = input.capabilityId ? normalize(input.capabilityId) : null;
  return [...tools.values()]
    .filter(t => t.enabled)
    .filter(t => !capabilityId || t.capabilityId === capabilityId);
}

function registerIntent(input = {}) {
  if (!input.id) throw new Error('intent id is required.');

  const intent = {
    id: normalize(input.id),
    title: input.title || input.id,
    phrases: input.phrases || [],
    capabilityId: input.capabilityId ? normalize(input.capabilityId) : null,
    priority: Number(input.priority || 100),
    enabled: input.enabled !== false,
    metadata: input.metadata || {},
    createdAt: now()
  };

  intents.set(intent.id, intent);
  emitEvent('intent.registered', { intentId: intent.id });
  return intent;
}

function listIntents() {
  return [...intents.values()].filter(i => i.enabled).sort((a, b) => a.priority - b.priority);
}

function startSession(input = {}) {
  const sessionId = input.sessionId || id('copilot_session');

  const session = {
    id: sessionId,
    userId: input.userId || input.user_id || null,
    organizationId: input.organizationId || input.organization_id || null,
    channel: input.channel || 'internal',
    topic: input.topic || 'secret_platform',
    messages: [],
    context: input.context || {},
    createdAt: now(),
    updatedAt: now()
  };

  sessions.set(sessionId, session);
  emitEvent('session.started', { sessionId });
  return session;
}

function getSession(sessionId) {
  return sessions.get(sessionId) || null;
}

function appendMessage(sessionId, message = {}) {
  const session = getSession(sessionId) || startSession({ sessionId });

  const entry = {
    id: id('msg'),
    role: message.role || 'user',
    content: message.content || '',
    metadata: message.metadata || {},
    createdAt: now()
  };

  session.messages.push(entry);
  session.updatedAt = now();

  if (session.messages.length > 100) session.messages.shift();

  return entry;
}

function buildContext(input = {}) {
  const session = input.sessionId ? getSession(input.sessionId) : null;

  return {
    generatedAt: now(),
    session: session ? {
      id: session.id,
      userId: session.userId,
      organizationId: session.organizationId,
      channel: session.channel,
      topic: session.topic,
      recentMessages: session.messages.slice(-10)
    } : null,
    request: {
      query: input.query || input.message || '',
      intent: input.intent || null,
      secretKey: input.secretKey || input.secret_key || null,
      capabilityId: input.capabilityId || input.capability_id || null
    },
    aiProviders: aiProviders.providersList(),
    providerDashboard: aiProviders.dashboardConfig(),
    capabilities: listCapabilities(),
    tools: listTools()
  };
}

function parseIntent(input = {}) {
  const query = normalize(input.query || input.message || '');

  const rules = [
    ['secret.status', ['status', 'health', 'ready', 'readiness']],
    ['secret.risk', ['risk', 'danger', 'unsafe', 'blast']],
    ['secret.compliance', ['compliance', 'policy', 'violation']],
    ['secret.incident', ['incident', 'forensic', 'compromised', 'breach']],
    ['secret.governance', ['owner', 'governance', 'lifecycle', 'approval']],
    ['secret.rotation', ['rotate', 'rotation', 'renew']],
    ['secret.workflow', ['workflow', 'maintenance', 'automate', 'run']],
    ['ai.provider', ['provider', 'model', 'ai', 'llm', 'gateway']]
  ];

  for (const [intentId, words] of rules) {
    if (words.some(word => query.includes(word))) {
      const registered = listIntents().find(i => i.id === intentId);
      return registered || { id: intentId, confidence: 0.7 };
    }
  }

  return { id: 'secret.general', confidence: 0.4 };
}

function capabilityForIntent(intent = {}, input = {}) {
  if (input.capabilityId || input.capability_id) {
    return normalize(input.capabilityId || input.capability_id);
  }

  const map = {
    'secret.status': 'secret.dashboard.summary',
    'secret.risk': 'secret.risk.report',
    'secret.compliance': 'secret.compliance.report',
    'secret.incident': 'secret.incident.report',
    'secret.governance': 'secret.governance.report',
    'secret.rotation': 'secret.automation.rotation',
    'secret.workflow': 'secret.automation.maintenance',
    'ai.provider': 'ai.provider.resolve',
    'secret.general': 'secret.ai.advisory'
  };

  return map[intent.id] || 'secret.ai.advisory';
}

async function plan(input = {}) {
  const context = buildContext(input);
  const intent = parseIntent(input);
  const capabilityId = capabilityForIntent(intent, input);
  const capability = getCapability(capabilityId);

  const steps = [];

  if (capability) {
    steps.push({
      id: id('step'),
      capabilityId,
      title: capability.title,
      requiresApproval: capability.requiresApproval,
      riskLevel: capability.riskLevel,
      input: input.payload || input
    });
  }

  const executionPlan = {
    id: id('plan'),
    intent,
    capabilityId,
    foundCapability: Boolean(capability),
    requiresApproval: steps.some(s => s.requiresApproval),
    riskLevel: steps.some(s => s.riskLevel === 'high') ? 'high' : steps.some(s => s.riskLevel === 'medium') ? 'medium' : 'low',
    steps,
    context,
    createdAt: now()
  };

  emitEvent('plan.created', {
    planId: executionPlan.id,
    intent: intent.id,
    capabilityId
  });

  return executionPlan;
}

async function simulate(input = {}) {
  const executionPlan = input.plan || await plan(input);

  const simulations = [];

  for (const step of executionPlan.steps) {
    simulations.push({
      stepId: step.id,
      capabilityId: step.capabilityId,
      safe: step.riskLevel !== 'high',
      requiresApproval: step.requiresApproval,
      expectedImpact: step.riskLevel,
      notes: step.requiresApproval ? ['Approval required before execution.'] : []
    });
  }

  return {
    planId: executionPlan.id,
    safe: simulations.every(s => s.safe),
    requiresApproval: simulations.some(s => s.requiresApproval),
    simulations,
    createdAt: now()
  };
}

async function execute(input = {}) {
  const executionPlan = input.plan || await plan(input);

  if (executionPlan.requiresApproval && input.approved !== true) {
    return {
      success: false,
      status: 'approval_required',
      plan: executionPlan,
      message: 'Approval required before execution.'
    };
  }

  const results = [];

  for (const step of executionPlan.steps) {
    const capability = getCapability(step.capabilityId);

    if (!capability) {
      results.push({
        stepId: step.id,
        capabilityId: step.capabilityId,
        success: false,
        error: 'capability_not_found'
      });
      continue;
    }

    try {
      const result = await capability.handler(step.input || {});
      results.push({
        stepId: step.id,
        capabilityId: step.capabilityId,
        success: true,
        result
      });
    } catch (error) {
      results.push({
        stepId: step.id,
        capabilityId: step.capabilityId,
        success: false,
        error: safeError(error)
      });
      break;
    }
  }

  const success = results.every(r => r.success);

  await audit.recordSecurityEvent({
    entityType: 'copilot_kernel',
    action: success ? 'copilot.execution.completed' : 'copilot.execution.failed',
    summary: `Copilot execution ${success ? 'completed' : 'failed'}: ${executionPlan.intent.id}`,
    organizationId: input.organizationId || input.organization_id || null,
    metadata: {
      planId: executionPlan.id,
      intent: executionPlan.intent,
      results: results.map(r => ({
        capabilityId: r.capabilityId,
        success: r.success,
        error: r.error || null
      }))
    }
  }).catch(() => null);

  emitEvent(success ? 'execution.completed' : 'execution.failed', {
    planId: executionPlan.id,
    success
  });

  return {
    success,
    plan: executionPlan,
    results,
    completedAt: now()
  };
}

function explain(input = {}) {
  const source = input.execution || input.simulation || input.plan || input;

  if (source.status === 'approval_required') {
    return 'This action needs approval before the Copilot can execute it.';
  }

  if (source.success === true) {
    return 'The Copilot executed the plan successfully.';
  }

  if (source.safe === false) {
    return 'The Copilot simulation found operational risk. Review the affected capabilities before execution.';
  }

  if (source.intent) {
    return `The Copilot interpreted the request as ${source.intent.id} and selected ${source.capabilityId || 'no capability'}.`;
  }

  return 'The Copilot prepared an operational response.';
}

async function ask(input = {}) {
  const session = input.sessionId ? getSession(input.sessionId) || startSession(input) : startSession(input);

  appendMessage(session.id, {
    role: 'user',
    content: input.query || input.message || '',
    metadata: input
  });

  const executionPlan = await plan({
    ...input,
    sessionId: session.id
  });

  const simulation = await simulate({
    ...input,
    plan: executionPlan
  });

  const response = {
    sessionId: session.id,
    intent: executionPlan.intent,
    capabilityId: executionPlan.capabilityId,
    requiresApproval: executionPlan.requiresApproval,
    safe: simulation.safe,
    explanation: explain(executionPlan),
    plan: executionPlan,
    simulation
  };

  appendMessage(session.id, {
    role: 'assistant',
    content: response.explanation,
    metadata: response
  });

  return response;
}

async function brief(input = {}) {
  const [advisory, workflow, governance, dashboard] = await Promise.all([
    secretAiDecision.advisoryReport(input).catch(error => ({ error: error.message })),
    secretAutomation.workflowReport(input).catch(error => ({ error: error.message })),
    secretGovernance.lifecycleReport(input).catch(error => ({ error: error.message })),
    secretDashboard.dashboardSummary(input).catch(error => ({ error: error.message }))
  ]);

  return {
    generatedAt: now(),
    title: 'Secret Platform Copilot Brief',
    readiness: workflow.readiness || null,
    governanceScore: governance.governanceScore ?? null,
    complianceScore: dashboard.scorecard?.complianceScore ?? null,
    recommendations: advisory.recommendations || [],
    providerSummary: aiProviders.providersList().map(p => ({
      id: p.id,
      mode: p.mode,
      enabled: p.enabled,
      priority: p.priority,
      capabilities: p.capabilities
    }))
  };
}

async function notifyBrief(input = {}) {
  const report = await brief(input);

  if (input.targetMemberId || input.target_member_id) {
    await notifications.dispatch({
      targetMemberId: input.targetMemberId || input.target_member_id,
      title: 'Secret Platform Copilot Brief',
      body: `Recommendations: ${report.recommendations.length}. Governance: ${report.governanceScore ?? 'n/a'}.`,
      notificationType: 'copilot_brief',
      metadata: report
    }).catch(() => null);
  }

  return report;
}

function registerDefaultCapabilities() {
  registerCapability({
    id: 'secret.ai.advisory',
    title: 'Secret AI Advisory',
    domain: 'secret',
    description: 'Generate advisory recommendations for the Secret Platform.',
    riskLevel: 'low',
    handler: secretAiDecision.advisoryReport,
    tags: ['secret', 'ai', 'advisory']
  });

  registerCapability({
    id: 'secret.dashboard.summary',
    title: 'Secret Dashboard Summary',
    domain: 'secret',
    description: 'Summarize Secret Platform operations.',
    riskLevel: 'low',
    handler: secretDashboard.dashboardSummary,
    tags: ['secret', 'dashboard']
  });

  registerCapability({
    id: 'secret.risk.report',
    title: 'Secret Risk Report',
    domain: 'secret',
    description: 'Generate risk intelligence report.',
    riskLevel: 'low',
    handler: secretRisk.riskReport,
    tags: ['secret', 'risk']
  });

  registerCapability({
    id: 'secret.compliance.report',
    title: 'Secret Compliance Report',
    domain: 'secret',
    description: 'Generate compliance report.',
    riskLevel: 'low',
    handler: secretCompliance.complianceReport,
    tags: ['secret', 'compliance']
  });

  registerCapability({
    id: 'secret.incident.report',
    title: 'Secret Incident Report',
    domain: 'secret',
    description: 'Generate incident report.',
    riskLevel: 'medium',
    handler: secretIncidents.incidentReport,
    tags: ['secret', 'incident']
  });

  registerCapability({
    id: 'secret.governance.report',
    title: 'Secret Governance Report',
    domain: 'secret',
    description: 'Generate governance lifecycle report.',
    riskLevel: 'low',
    handler: secretGovernance.lifecycleReport,
    tags: ['secret', 'governance']
  });

  registerCapability({
    id: 'secret.automation.maintenance',
    title: 'Secret Scheduled Maintenance',
    domain: 'secret',
    description: 'Run scheduled maintenance workflow.',
    riskLevel: 'medium',
    requiresApproval: true,
    handler: secretAutomation.runScheduledMaintenance,
    tags: ['secret', 'automation', 'maintenance']
  });

  registerCapability({
    id: 'secret.automation.rotation',
    title: 'Secret Rotation Workflow',
    domain: 'secret',
    description: 'Run secret rotation workflow.',
    riskLevel: 'high',
    requiresApproval: true,
    handler: secretAutomation.runRotationWorkflow,
    tags: ['secret', 'rotation', 'automation']
  });

  registerCapability({
    id: 'ai.provider.resolve',
    title: 'Resolve AI Provider',
    domain: 'ai',
    description: 'Resolve best AI provider by capability.',
    riskLevel: 'low',
    handler: aiProviders.resolveProvider,
    tags: ['ai', 'provider']
  });

  registerTool({
    id: 'secret_dashboard_tool',
    capabilityId: 'secret.dashboard.summary',
    title: 'Dashboard Summary Tool'
  });

  registerTool({
    id: 'secret_advisory_tool',
    capabilityId: 'secret.ai.advisory',
    title: 'AI Advisory Tool'
  });

  registerIntent({
    id: 'secret.status',
    capabilityId: 'secret.dashboard.summary',
    phrases: ['status', 'health', 'readiness']
  });

  registerIntent({
    id: 'secret.risk',
    capabilityId: 'secret.risk.report',
    phrases: ['risk', 'blast radius', 'danger']
  });

  registerIntent({
    id: 'secret.workflow',
    capabilityId: 'secret.automation.maintenance',
    phrases: ['workflow', 'maintenance', 'run']
  });
}

registerDefaultCapabilities();

module.exports = {
  engine: 'copilotKernelEngine',
  version: '1.0.0',
  initialized: true,

  registerCapability,
  listCapabilities,
  getCapability,

  registerTool,
  listTools,

  registerIntent,
  listIntents,
  parseIntent,

  startSession,
  getSession,
  appendMessage,

  buildContext,
  plan,
  simulate,
  execute,
  explain,
  ask,
  brief,
  notifyBrief,

  emitEvent,
  listEvents
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()

if "copilotKernel:" not in s:
    s = s.replace(
        "  aiProviders: require('./aiProviderNeutralityEngine')",
        "  aiProviders: require('./aiProviderNeutralityEngine'),\n  copilotKernel: require('./copilotKernelEngine')"
    )

p.write_text(s)
PY

node -c src/services/taiCore/copilotKernelEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-W0 Copilot Kernel installed successfully."
