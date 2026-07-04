#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-B : Secret Vault Engine =="

mkdir -p src/services/taiCore/secretVaultEngine

cat > src/services/taiCore/secretVaultEngine/index.js <<'JS'
const { supabase } = require('../../../config/database');
const organizationEngine = require('../organizationEngine');
const cryptoEngine = require('../cryptoEngine');
const audit = require('../auditEngine');

function vaultMasterKey() {
  const key =
    process.env.SECRET_VAULT_MASTER_KEY ||
    process.env.TAI_MASTER_KEY ||
    process.env.SESSION_SECRET;

  if (!key || String(key).length < 32) {
    throw new Error('SECRET_VAULT_MASTER_KEY or TAI_MASTER_KEY must be set and at least 32 characters.');
  }

  return key;
}

function clean(value = '') {
  return String(value || '').trim();
}

function normalizeKey(value = '') {
  return clean(value).toLowerCase().replace(/[^a-z0-9_.:-]+/g, '_');
}

function clampLimit(value, fallback = 50) {
  return Math.min(Math.max(Number(value) || fallback, 1), 500);
}

async function resolveOrg(input = {}) {
  return organizationEngine.resolveOrganizationContext(input);
}

async function getLatestSecretRow(input = {}) {
  const organization = await resolveOrg(input);
  const secretKey = normalizeKey(input.secretKey || input.secret_key);
  const environment = input.environment || 'production';

  if (!organization?.id) throw new Error('organization is required.');
  if (!secretKey) throw new Error('secretKey is required.');

  const { data, error } = await supabase
    .from('tai_secret_vault')
    .select('*')
    .eq('organization_id', organization.id)
    .eq('secret_key', secretKey)
    .eq('environment', environment)
    .order('version', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(`Failed to fetch secret: ${error.message}`);
  return data || null;
}

async function storeSecret(input = {}) {
  const organization = await resolveOrg(input);
  const secretKey = normalizeKey(input.secretKey || input.secret_key);
  const secretValue = input.secretValue ?? input.secret_value;
  const environment = input.environment || 'production';

  if (!organization?.id) throw new Error('organization is required.');
  if (!secretKey) throw new Error('secretKey is required.');
  if (secretValue === undefined || secretValue === null) throw new Error('secretValue is required.');

  const latest = await getLatestSecretRow({
    organizationId: organization.id,
    secretKey,
    environment
  }).catch(() => null);

  const version = Number(latest?.version || 0) + 1;
  const encryptedPayload = cryptoEngine.encryptText(String(secretValue), vaultMasterKey());

  const payload = {
    organization_id: organization.id,
    secret_key: secretKey,
    secret_name: input.secretName || input.secret_name || secretKey,
    provider: input.provider || null,
    category: input.category || 'internal',
    environment,
    encrypted_payload: encryptedPayload,
    masked_value: cryptoEngine.maskSecret(String(secretValue)),
    version,
    status: input.status || 'active',
    created_by: input.createdBy || input.created_by || null,
    updated_by: input.updatedBy || input.updated_by || null,
    expires_at: input.expiresAt || input.expires_at || null,
    rotated_at: latest ? new Date().toISOString() : null,
    metadata: input.metadata || {}
  };

  const { data, error } = await supabase
    .from('tai_secret_vault')
    .insert(payload)
    .select('*')
    .single();

  if (error) throw new Error(`Failed to store secret: ${error.message}`);

  await audit.recordSecurityEvent({
    entityType: 'secret',
    entityId: data.id,
    action: latest ? 'secret.rotated' : 'secret.created',
    summary: `Secret ${latest ? 'rotated' : 'created'}: ${secretKey}`,
    actorUserId: payload.updated_by || payload.created_by,
    organizationId: organization.id,
    metadata: {
      secret_key: secretKey,
      provider: payload.provider,
      category: payload.category,
      environment,
      version
    }
  }).catch(() => null);

  return {
    ...data,
    encrypted_payload: undefined
  };
}

async function getSecret(input = {}) {
  const row = await getLatestSecretRow(input);

  if (!row) return null;
  if (row.status !== 'active') return null;

  if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) {
    return null;
  }

  const value = cryptoEngine.decryptText(row.encrypted_payload, vaultMasterKey());

  await audit.recordSecurityEvent({
    entityType: 'secret',
    entityId: row.id,
    action: 'secret.accessed',
    summary: `Secret accessed: ${row.secret_key}`,
    organizationId: row.organization_id,
    metadata: {
      secret_key: row.secret_key,
      provider: row.provider,
      category: row.category,
      environment: row.environment,
      version: row.version
    }
  }).catch(() => null);

  return {
    ...row,
    value,
    encrypted_payload: undefined
  };
}

async function listSecrets(input = {}) {
  const organization = await resolveOrg(input);

  let query = supabase
    .from('tai_secret_vault')
    .select('id, organization_id, secret_key, secret_name, provider, category, environment, masked_value, version, status, expires_at, rotated_at, metadata, created_at, updated_at')
    .order('updated_at', { ascending: false })
    .limit(clampLimit(input.limit));

  if (organization?.id) query = query.eq('organization_id', organization.id);
  if (input.category) query = query.eq('category', input.category);
  if (input.provider) query = query.eq('provider', input.provider);
  if (input.environment) query = query.eq('environment', input.environment);
  if (input.status) query = query.eq('status', input.status);

  const { data, error } = await query;
  if (error) throw new Error(`Failed to list secrets: ${error.message}`);
  return data || [];
}

async function setSecretStatus(input = {}, status) {
  const row = await getLatestSecretRow(input);
  if (!row) return null;

  const { data, error } = await supabase
    .from('tai_secret_vault')
    .update({
      status,
      updated_by: input.updatedBy || input.updated_by || null,
      updated_at: new Date().toISOString()
    })
    .eq('id', row.id)
    .select('id, organization_id, secret_key, secret_name, provider, category, environment, masked_value, version, status, expires_at, rotated_at, metadata, created_at, updated_at')
    .maybeSingle();

  if (error) throw new Error(`Failed to update secret status: ${error.message}`);

  await audit.recordSecurityEvent({
    entityType: 'secret',
    entityId: row.id,
    action: `secret.${status}`,
    summary: `Secret status changed to ${status}: ${row.secret_key}`,
    organizationId: row.organization_id,
    metadata: {
      secret_key: row.secret_key,
      status
    }
  }).catch(() => null);

  return data || null;
}

async function enableSecret(input = {}) {
  return setSecretStatus(input, 'active');
}

async function disableSecret(input = {}) {
  return setSecretStatus(input, 'disabled');
}

async function revokeSecret(input = {}) {
  return setSecretStatus(input, 'revoked');
}

async function rotateSecret(input = {}) {
  return storeSecret({
    ...input,
    status: 'active'
  });
}

module.exports = {
  engine: 'secretVaultEngine',
  version: '1.0.0',
  initialized: true,

  storeSecret,
  getSecret,
  listSecrets,
  rotateSecret,
  enableSecret,
  disableSecret,
  revokeSecret,
  getLatestSecretRow
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()
if "secretVault:" not in s:
    s = s.replace(
        "  crypto: require('./cryptoEngine')",
        "  crypto: require('./cryptoEngine'),\n  secretVault: require('./secretVaultEngine')"
    )
p.write_text(s)
PY

node -c src/services/taiCore/secretVaultEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-B installed successfully."
