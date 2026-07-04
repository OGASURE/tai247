#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-F : Secret Access Policy Engine =="

mkdir -p src/services/taiCore/secretAccessPolicyEngine

cat > src/services/taiCore/secretAccessPolicyEngine/index.js <<'JS'
const secretResolver = require('../secretResolverEngine');
const authorization = require('../authorizationEngine');
const audit = require('../auditEngine');

const DEFAULT_POLICIES = {
  'groq.api_key': ['secret.ai.read', 'secret.groq.read'],
  'deepseek.api_key': ['secret.ai.read', 'secret.deepseek.read'],
  'gemini.api_key': ['secret.ai.read', 'secret.gemini.read'],
  'openrouter.api_key': ['secret.ai.read', 'secret.openrouter.read'],
  'cerebras.api_key': ['secret.ai.read', 'secret.cerebras.read'],
  'paystack.secret_key': ['secret.payment.read', 'secret.paystack.read'],
  'paystack.public_key': ['secret.payment.read', 'secret.paystack.read'],
  'admin.api_key': ['secret.admin.read'],
  'redis.password': ['secret.infrastructure.read'],
  'supabase.service_role_key': ['secret.database.read'],
  'supabase.anon_key': ['secret.database.read'],
  'qr.internal_api_key': ['secret.internal.read', 'secret.qr.read']
};

function normalizeKey(value = '') {
  return String(value || '').trim().toLowerCase();
}

function policyFor(secretKey) {
  return DEFAULT_POLICIES[normalizeKey(secretKey)] || ['secret.read'];
}

function isTrustedSystemContext(ctx = {}) {
  return Boolean(
    ctx.system === true ||
    ctx.isSystem === true ||
    ctx.roleCodes?.includes('platform_admin') ||
    ctx.permissions?.includes('secret.*') ||
    ctx.permissions?.includes('*')
  );
}

function canAccessSecret(ctx = {}, secretKey = '') {
  const requiredPermissions = policyFor(secretKey);

  if (isTrustedSystemContext(ctx)) {
    return {
      allowed: true,
      reason: 'trusted_system_context',
      requiredPermissions
    };
  }

  const allowed = requiredPermissions.some(permission =>
    authorization.can(ctx, permission)
  );

  return {
    allowed,
    reason: allowed ? 'permission_granted' : 'permission_denied',
    requiredPermissions
  };
}

async function requestSecret(input = {}) {
  const secretKey = normalizeKey(input.secretKey || input.secret_key || input.key);
  if (!secretKey) throw new Error('secretKey is required.');

  const ctx = input.ctx || input.context || {};
  const decision = canAccessSecret(ctx, secretKey);

  if (!decision.allowed) {
    await audit.recordAccessDenied({
      entityType: 'secret',
      action: 'secret.access.denied',
      summary: `Secret access denied: ${secretKey}`,
      actorUserId: ctx.userId || ctx.user_id || null,
      organizationId: ctx.organization?.id || input.organizationId || input.organization_id || null,
      metadata: {
        secret_key: secretKey,
        reason: decision.reason,
        required_permissions: decision.requiredPermissions,
        requester: input.requester || null
      }
    }).catch(() => null);

    const err = new Error(`Secret access denied: ${secretKey}`);
    err.code = 'SECRET_ACCESS_DENIED';
    err.statusCode = 403;
    throw err;
  }

  const resolved = await secretResolver.resolveSecret({
    ...input,
    secretKey
  });

  await audit.recordSecurityEvent({
    entityType: 'secret',
    action: 'secret.access.allowed',
    summary: `Secret access allowed: ${secretKey}`,
    actorUserId: ctx.userId || ctx.user_id || null,
    organizationId: ctx.organization?.id || input.organizationId || input.organization_id || null,
    metadata: {
      secret_key: secretKey,
      source: resolved.source,
      requester: input.requester || null
    }
  }).catch(() => null);

  return resolved;
}

async function requireSecret(input = {}) {
  const result = await requestSecret(input);
  if (!result.found || !result.value) {
    throw new Error(`Secret not found: ${input.secretKey || input.secret_key || input.key}`);
  }
  return result.value;
}

module.exports = {
  engine: 'secretAccessPolicyEngine',
  version: '1.0.0',
  initialized: true,

  DEFAULT_POLICIES,
  policyFor,
  canAccessSecret,
  requestSecret,
  requireSecret
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()
if "secretAccess:" not in s:
    s = s.replace(
        "  secretImport: require('./secretImportEngine')",
        "  secretImport: require('./secretImportEngine'),\n  secretAccess: require('./secretAccessPolicyEngine')"
    )
p.write_text(s)
PY

node -c src/services/taiCore/secretAccessPolicyEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-F installed successfully."
