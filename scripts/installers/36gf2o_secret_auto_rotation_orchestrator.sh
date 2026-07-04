#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-O : Secret Automatic Rotation Orchestrator =="

mkdir -p src/services/taiCore/secretAutoRotationEngine

cat > src/services/taiCore/secretAutoRotationEngine/index.js <<'JS'
const secretRotation = require('../secretRotationEngine');
const secretProviders = require('../secretProviderAdapterEngine');
const secretVersions = require('../secretVersionHistoryEngine');
const credentialHealth = require('../credentialHealthEngine');
const secretUsage = require('../secretUsageTelemetryEngine');
const audit = require('../auditEngine');

function generateReplacementValue(secretKey = '') {
  return `tai_rotated_${String(secretKey).replace(/[^a-z0-9]+/gi, '_')}_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

async function rotateOne(input = {}) {
  const secretKey = input.secretKey || input.secret_key;
  if (!secretKey) throw new Error('secretKey is required.');

  const provider = input.provider || input.providerName || input.provider_name || 'supabase';
  const replacementValue = input.replacementValue || input.replacement_value || generateReplacementValue(secretKey);
  const started = Date.now();

  const beforeTimeline = await secretVersions.versionTimeline({
    organizationId: input.organizationId || input.organization_id,
    slug: input.slug,
    secretKey,
    environment: input.environment,
    limit: 3
  }).catch(() => []);

  const stored = await secretProviders.rotateSecret({
    provider,
    organizationId: input.organizationId || input.organization_id,
    slug: input.slug,
    secretKey,
    secretName: input.secretName || input.secret_name || secretKey,
    secretValue: replacementValue,
    environment: input.environment || 'production',
    category: input.category || 'auto_rotation',
    metadata: {
      auto_rotated: true,
      reason: input.reason || 'automatic_rotation',
      rotated_by: 'secretAutoRotationEngine'
    }
  });

  const health = await credentialHealth.checkCredential(secretKey, {
    organizationId: input.organizationId || input.organization_id,
    slug: input.slug,
    environment: input.environment || 'production'
  }).catch(error => ({
    status: 'unknown',
    error: error.message
  }));

  const success = !['missing'].includes(health.status);

  if (stored?.id) {
    await secretVersions.recordVersionNote({
      organizationId: input.organizationId || input.organization_id,
      slug: input.slug,
      secretKey,
      environment: input.environment || 'production',
      version: stored.version,
      note: success ? 'Automatic rotation completed.' : 'Automatic rotation completed but health check failed.',
      recordedBy: input.actorUserId || input.actor_user_id || null
    }).catch(() => null);
  }

  await secretUsage.recordUsage({
    secretKey,
    requester: 'secretAutoRotationEngine',
    service: 'secret-auto-rotation',
    source: provider,
    success,
    reason: success ? 'rotation_success' : 'rotation_health_failed',
    latencyMs: Date.now() - started
  }).catch(() => null);

  await audit.recordSecurityEvent({
    entityType: 'secret_auto_rotation',
    entityId: stored?.id || null,
    action: success ? 'secret.auto_rotation.success' : 'secret.auto_rotation.warning',
    summary: `Automatic rotation ${success ? 'completed' : 'needs review'}: ${secretKey}`,
    organizationId: input.organizationId || input.organization_id || null,
    metadata: {
      secret_key: secretKey,
      provider,
      stored_version: stored?.version || null,
      health,
      before_timeline: beforeTimeline
    }
  }).catch(() => null);

  return {
    success,
    secretKey,
    provider,
    stored,
    health,
    durationMs: Date.now() - started
  };
}

async function rotateDueSecrets(input = {}) {
  const report = await secretRotation.rotationReport(input);
  const results = [];

  for (const item of report.dueSecrets || []) {
    if (input.dryRun) {
      results.push({
        success: true,
        dryRun: true,
        secretKey: item.secretKey,
        reason: item.reason
      });
      continue;
    }

    results.push(await rotateOne({
      ...input,
      secretKey: item.secretKey,
      environment: item.environment,
      provider: input.provider || 'supabase',
      reason: item.reason
    }));
  }

  return {
    success: results.every(r => r.success),
    scanned: report.total,
    due: report.due,
    rotated: results.filter(r => r.success).length,
    failed: results.filter(r => !r.success).length,
    results
  };
}

async function orchestratorReport(input = {}) {
  const rotation = await secretRotation.rotationReport(input);
  const health = await credentialHealth.checkAllCredentials(input);

  return {
    generatedAt: new Date().toISOString(),
    rotation,
    health: health.summary
  };
}

module.exports = {
  engine: 'secretAutoRotationEngine',
  version: '1.0.0',
  initialized: true,

  generateReplacementValue,
  rotateOne,
  rotateDueSecrets,
  orchestratorReport
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()
if "secretAutoRotation:" not in s:
    s = s.replace(
        "  secretFailover: require('./secretFailoverEngine')",
        "  secretFailover: require('./secretFailoverEngine'),\n  secretAutoRotation: require('./secretAutoRotationEngine')"
    )
p.write_text(s)
PY

node -c src/services/taiCore/secretAutoRotationEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-O installed successfully."
