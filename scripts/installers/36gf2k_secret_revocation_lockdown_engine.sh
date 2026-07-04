#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-K : Secret Revocation & Emergency Lockdown Engine =="

mkdir -p src/services/taiCore/secretLockdownEngine

cat > src/services/taiCore/secretLockdownEngine/index.js <<'JS'
const secretVault = require('../secretVaultEngine');
const audit = require('../auditEngine');
const notifications = require('../notificationEngine');

async function revokeSecret(input = {}) {
  const row = await secretVault.revokeSecret(input);

  if (row) {
    await audit.recordSecurityEvent({
      entityType: 'secret_lockdown',
      entityId: row.id,
      action: 'secret.revoked',
      summary: `Secret revoked: ${row.secret_key}`,
      organizationId: row.organization_id,
      metadata: {
        secret_key: row.secret_key,
        reason: input.reason || null,
        scope: 'single'
      }
    }).catch(() => null);
  }

  return row;
}

async function lockdownByFilter(input = {}) {
  const rows = await secretVault.listSecrets({
    organizationId: input.organizationId || input.organization_id,
    slug: input.slug,
    provider: input.provider,
    category: input.category,
    environment: input.environment,
    status: input.status || 'active',
    limit: input.limit || 500
  });

  const results = [];

  for (const row of rows) {
    const revoked = await secretVault.revokeSecret({
      organizationId: row.organization_id,
      secretKey: row.secret_key,
      environment: row.environment
    });
    if (revoked) results.push(revoked);
  }

  await audit.recordSecurityEvent({
    entityType: 'secret_lockdown',
    action: 'secret.lockdown.executed',
    summary: `Secret lockdown executed: ${results.length} secrets revoked`,
    organizationId: input.organizationId || input.organization_id || null,
    metadata: {
      provider: input.provider || null,
      category: input.category || null,
      environment: input.environment || null,
      reason: input.reason || null,
      revoked_count: results.length
    }
  }).catch(() => null);

  if (input.targetMemberId || input.target_member_id) {
    await notifications.dispatch({
      targetMemberId: input.targetMemberId || input.target_member_id,
      title: 'Secret lockdown executed',
      body: `${results.length} secrets revoked. Reason: ${input.reason || 'not specified'}.`,
      notificationType: 'secret_lockdown',
      metadata: {
        revoked_count: results.length,
        reason: input.reason || null
      }
    }).catch(() => null);
  }

  return {
    success: true,
    revoked: results.length,
    items: results
  };
}

async function lockdownProvider(input = {}) {
  if (!input.provider) throw new Error('provider is required.');
  return lockdownByFilter(input);
}

async function lockdownCategory(input = {}) {
  if (!input.category) throw new Error('category is required.');
  return lockdownByFilter(input);
}

async function emergencyLockdown(input = {}) {
  if (!input.confirm) {
    throw new Error('Emergency lockdown requires confirm=true.');
  }

  return lockdownByFilter({
    ...input,
    status: 'active',
    limit: input.limit || 500
  });
}

async function restoreSecret(input = {}) {
  const row = await secretVault.enableSecret(input);

  if (row) {
    await audit.recordSecurityEvent({
      entityType: 'secret_lockdown',
      entityId: row.id,
      action: 'secret.restored',
      summary: `Secret restored: ${row.secret_key}`,
      organizationId: row.organization_id,
      metadata: {
        secret_key: row.secret_key,
        reason: input.reason || null
      }
    }).catch(() => null);
  }

  return row;
}

module.exports = {
  engine: 'secretLockdownEngine',
  version: '1.0.0',
  initialized: true,

  revokeSecret,
  lockdownByFilter,
  lockdownProvider,
  lockdownCategory,
  emergencyLockdown,
  restoreSecret
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()
if "secretLockdown:" not in s:
    s = s.replace(
        "  secretVersions: require('./secretVersionHistoryEngine')",
        "  secretVersions: require('./secretVersionHistoryEngine'),\n  secretLockdown: require('./secretLockdownEngine')"
    )
p.write_text(s)
PY

node -c src/services/taiCore/secretLockdownEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-K installed successfully."
