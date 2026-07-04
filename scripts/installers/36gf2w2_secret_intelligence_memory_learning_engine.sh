#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-W2 : Secret Intelligence Memory & Learning Engine =="

mkdir -p src/services/taiCore/secretIntelligenceMemoryEngine

cat > src/services/taiCore/secretIntelligenceMemoryEngine/index.js <<'JS'
'use strict';

const copilotKernel = require('../copilotKernelEngine');
const secretCopilot = require('../secretIntelligenceCopilotEngine');
const aiProviders = require('../aiProviderNeutralityEngine');
const audit = require('../auditEngine');
const activity = require('../activityEngine');

const memoryStore = new Map();
const learningStore = new Map();
const feedbackStore = new Map();
const patternStore = new Map();

function now() {
  return new Date().toISOString();
}

function normalize(value = '') {
  return String(value || '').trim().toLowerCase();
}

function id(prefix = 'memory') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function scopeKey(input = {}) {
  return [
    input.organizationId || input.organization_id || 'global',
    input.userId || input.user_id || 'system',
    input.scope || 'secret_platform'
  ].join(':');
}

function remember(input = {}) {
  const key = scopeKey(input);
  const item = {
    id: input.id || id('mem'),
    type: input.type || 'observation',
    importance: Number(input.importance || 50),
    topic: input.topic || 'secret_platform',
    content: input.content || input.note || null,
    source: input.source || 'copilot',
    metadata: input.metadata || {},
    createdAt: now(),
    updatedAt: now()
  };

  if (!memoryStore.has(key)) memoryStore.set(key, []);
  memoryStore.get(key).push(item);

  if (memoryStore.get(key).length > Number(input.maxItems || 500)) {
    memoryStore.set(key, memoryStore.get(key).slice(-Number(input.maxItems || 500)));
  }

  return item;
}

function recall(input = {}) {
  const key = scopeKey(input);
  const topic = input.topic ? normalize(input.topic) : null;
  const type = input.type ? normalize(input.type) : null;
  const limit = Number(input.limit || 20);

  return (memoryStore.get(key) || [])
    .filter(i => !topic || normalize(i.topic) === topic || normalize(i.content || '').includes(topic))
    .filter(i => !type || normalize(i.type) === type)
    .sort((a, b) => b.importance - a.importance)
    .slice(0, limit);
}

function forget(input = {}) {
  const key = scopeKey(input);
  const memoryId = input.memoryId || input.memory_id || input.id;
  if (!memoryId) return { removed: 0 };

  const before = memoryStore.get(key) || [];
  const after = before.filter(i => i.id !== memoryId);
  memoryStore.set(key, after);

  return { removed: before.length - after.length };
}

function recordFeedback(input = {}) {
  const key = scopeKey(input);
  const item = {
    id: input.id || id('feedback'),
    decisionId: input.decisionId || input.decision_id || null,
    recommendationId: input.recommendationId || input.recommendation_id || null,
    rating: input.rating || null,
    accepted: input.accepted ?? null,
    correctedAction: input.correctedAction || input.corrected_action || null,
    notes: input.notes || null,
    metadata: input.metadata || {},
    createdAt: now()
  };

  if (!feedbackStore.has(key)) feedbackStore.set(key, []);
  feedbackStore.get(key).push(item);

  remember({
    ...input,
    type: 'feedback',
    importance: input.accepted === false ? 90 : 70,
    topic: 'operator_feedback',
    content: item.notes || `Feedback recorded: ${item.rating || item.accepted}`,
    metadata: item
  });

  return item;
}

function listFeedback(input = {}) {
  const key = scopeKey(input);
  return (feedbackStore.get(key) || []).slice(-Number(input.limit || 50)).reverse();
}

function learnFromOutcome(input = {}) {
  const key = scopeKey(input);
  const outcome = {
    id: input.id || id('learn'),
    action: input.action || 'unknown',
    success: input.success ?? null,
    provider: input.provider || null,
    capability: input.capability || null,
    latencyMs: input.latencyMs || input.latency_ms || null,
    cost: input.cost || null,
    riskBefore: input.riskBefore || input.risk_before || null,
    riskAfter: input.riskAfter || input.risk_after || null,
    notes: input.notes || null,
    metadata: input.metadata || {},
    createdAt: now()
  };

  if (!learningStore.has(key)) learningStore.set(key, []);
  learningStore.get(key).push(outcome);

  const patternKey = `${outcome.action}:${outcome.provider || 'unknown'}:${outcome.capability || 'general'}`;
  const current = patternStore.get(patternKey) || {
    patternKey,
    action: outcome.action,
    provider: outcome.provider,
    capability: outcome.capability,
    attempts: 0,
    successes: 0,
    failures: 0,
    avgLatencyMs: 0,
    updatedAt: now()
  };

  current.attempts += 1;
  if (outcome.success === true) current.successes += 1;
  if (outcome.success === false) current.failures += 1;
  if (outcome.latencyMs) {
    current.avgLatencyMs = Math.round(
      ((current.avgLatencyMs * (current.attempts - 1)) + Number(outcome.latencyMs)) / current.attempts
    );
  }
  current.successRate = current.attempts ? current.successes / current.attempts : 0;
  current.updatedAt = now();

  patternStore.set(patternKey, current);

  remember({
    ...input,
    type: 'outcome',
    importance: outcome.success === false ? 85 : 55,
    topic: 'learning_outcome',
    content: `${outcome.action} ${outcome.success === true ? 'succeeded' : outcome.success === false ? 'failed' : 'recorded'}`,
    metadata: outcome
  });

  return { outcome, pattern: current };
}

function learningPatterns(input = {}) {
  const provider = input.provider ? normalize(input.provider) : null;
  const capability = input.capability ? normalize(input.capability) : null;

  return [...patternStore.values()]
    .filter(p => !provider || normalize(p.provider) === provider)
    .filter(p => !capability || normalize(p.capability) === capability)
    .sort((a, b) => (b.failures - a.failures) || (b.attempts - a.attempts))
    .slice(0, Number(input.limit || 50));
}

async function learnFromCopilotRun(input = {}) {
  const query = input.query || input.message || 'secret platform status';
  const answer = await secretCopilot.answer({
    ...input,
    query
  });

  const memory = remember({
    ...input,
    type: 'copilot_answer',
    importance: answer.topRecommendations?.length ? 75 : 45,
    topic: answer.topic || 'secret_platform',
    content: query,
    metadata: {
      summary: answer.summary,
      topRecommendations: answer.topRecommendations,
      providerAdvice: answer.providerAdvice
    }
  });

  await activity.recordActivity({
    organizationId: input.organizationId || input.organization_id || null,
    actorMemberId: input.actorMemberId || input.actor_member_id || null,
    activityType: 'secret_copilot_learning',
    entityType: 'secret_intelligence_memory',
    entityId: memory.id,
    title: 'Secret Copilot learning captured',
    metadata: memory
  }).catch(() => null);

  return { memory, answer };
}

async function adaptiveRecommendation(input = {}) {
  const base = await secretCopilot.recommendNextAction(input);
  const memories = recall({
    ...input,
    topic: 'operator_feedback',
    limit: 10
  });
  const patterns = learningPatterns({ limit: 10 });

  const warnings = [];

  for (const pattern of patterns) {
    if (pattern.failures >= 2 && pattern.successRate < 0.5) {
      warnings.push(`Previous failures detected for ${pattern.patternKey}`);
    }
  }

  for (const mem of memories) {
    if (mem.metadata?.accepted === false) {
      warnings.push('Operator previously rejected a similar recommendation.');
      break;
    }
  }

  return {
    generatedAt: now(),
    base,
    memorySignals: {
      memories: memories.length,
      patterns: patterns.length,
      warnings
    },
    adjustedPriority: Math.max(0, Number(base.priority || 0) - (warnings.length ? 10 : 0)),
    recommendation: base.recommendation
  };
}

function memorySummary(input = {}) {
  const key = scopeKey(input);
  const memories = memoryStore.get(key) || [];
  const feedback = feedbackStore.get(key) || [];
  const learning = learningStore.get(key) || [];

  const byType = {};
  for (const m of memories) {
    byType[m.type] = (byType[m.type] || 0) + 1;
  }

  return {
    generatedAt: now(),
    scope: key,
    totalMemories: memories.length,
    totalFeedback: feedback.length,
    totalLearningOutcomes: learning.length,
    patternCount: patternStore.size,
    byType,
    recent: memories.slice(-10).reverse()
  };
}

async function auditLearningReport(input = {}) {
  const summary = memorySummary(input);
  const events = copilotKernel.listEvents({ limit: input.eventLimit || 20 });

  await audit.recordSecurityEvent({
    entityType: 'secret_intelligence_memory',
    action: 'secret.memory.report.generated',
    summary: `Secret intelligence memory report generated: ${summary.totalMemories} memories.`,
    organizationId: input.organizationId || input.organization_id || null,
    metadata: {
      summary,
      events: events.slice(0, 5)
    }
  }).catch(() => null);

  return {
    generatedAt: now(),
    summary,
    recentCopilotEvents: events
  };
}

module.exports = {
  engine: 'secretIntelligenceMemoryEngine',
  version: '1.0.0',
  initialized: true,

  remember,
  recall,
  forget,

  recordFeedback,
  listFeedback,

  learnFromOutcome,
  learningPatterns,
  learnFromCopilotRun,

  adaptiveRecommendation,
  memorySummary,
  auditLearningReport
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()

if "secretMemory:" not in s:
    s = s.replace(
        "  secretCopilot: require('./secretIntelligenceCopilotEngine')",
        "  secretCopilot: require('./secretIntelligenceCopilotEngine'),\n  secretMemory: require('./secretIntelligenceMemoryEngine')"
    )

p.write_text(s)
PY

node -c src/services/taiCore/secretIntelligenceMemoryEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-W2 installed successfully."
