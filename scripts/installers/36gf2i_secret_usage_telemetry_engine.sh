#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-I : Secret Usage Telemetry Engine =="

mkdir -p src/services/taiCore/secretUsageTelemetryEngine

cat > src/services/taiCore/secretUsageTelemetryEngine/index.js <<'JS'
const activity = require('../activityEngine');

function nowIso() {
  return new Date().toISOString();
}

function normalizeKey(value = '') {
  return String(value || '').trim().toLowerCase();
}

async function recordUsage(input = {}) {
  const secretKey = normalizeKey(input.secretKey || input.secret_key || input.key);
  if (!secretKey) throw new Error('secretKey is required.');

  const success = input.success !== false;

  return activity.recordActivity({
    actorMemberId: input.actorMemberId || input.actor_member_id || null,
    entityType: 'secret_usage',
    entityId: input.entityId || input.entity_id || null,
    action: success ? 'secret.usage.success' : 'secret.usage.failure',
    summary: `${success ? 'Secret used' : 'Secret usage failed'}: ${secretKey}`,
    metadata: {
      secret_key: secretKey,
      requester: input.requester || null,
      service: input.service || null,
      product: input.product || null,
      organization_id: input.organizationId || input.organization_id || null,
      source: input.source || null,
      environment: input.environment || null,
      success,
      reason: input.reason || null,
      latency_ms: input.latencyMs || input.latency_ms || null,
      recorded_at: nowIso()
    }
  });
}

async function recordAccessResult(input = {}) {
  return recordUsage(input);
}

async function listUsage(input = {}) {
  let rows = await activity.listActivity({
    entityType: 'secret_usage',
    limit: input.limit || 100
  });

  if (input.secretKey || input.secret_key) {
    const key = normalizeKey(input.secretKey || input.secret_key);
    rows = rows.filter(row => row.metadata?.secret_key === key);
  }

  if (input.service) {
    rows = rows.filter(row => row.metadata?.service === input.service);
  }

  if (input.source) {
    rows = rows.filter(row => row.metadata?.source === input.source);
  }

  return rows;
}

async function usageSummary(input = {}) {
  const rows = await listUsage({
    limit: input.limit || 500,
    secretKey: input.secretKey || input.secret_key,
    service: input.service,
    source: input.source
  });

  const bySecret = {};
  const byService = {};
  const bySource = {};
  let success = 0;
  let failure = 0;

  for (const row of rows) {
    const meta = row.metadata || {};
    const secretKey = meta.secret_key || 'unknown';
    const service = meta.service || 'unknown';
    const source = meta.source || 'unknown';

    bySecret[secretKey] = (bySecret[secretKey] || 0) + 1;
    byService[service] = (byService[service] || 0) + 1;
    bySource[source] = (bySource[source] || 0) + 1;

    if (meta.success === false) failure += 1;
    else success += 1;
  }

  return {
    total: rows.length,
    success,
    failure,
    bySecret,
    byService,
    bySource
  };
}

module.exports = {
  engine: 'secretUsageTelemetryEngine',
  version: '1.0.0',
  initialized: true,

  recordUsage,
  recordAccessResult,
  listUsage,
  usageSummary
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()
if "secretUsage:" not in s:
    s = s.replace(
        "  credentialHealth: require('./credentialHealthEngine')",
        "  credentialHealth: require('./credentialHealthEngine'),\n  secretUsage: require('./secretUsageTelemetryEngine')"
    )
p.write_text(s)
PY

node -c src/services/taiCore/secretUsageTelemetryEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-I installed successfully."
