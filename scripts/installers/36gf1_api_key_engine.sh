#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F1 : API Key Engine =="

mkdir -p src/services/taiCore/apiKeyEngine

cat > src/services/taiCore/apiKeyEngine/index.js <<'JS'
const crypto = require('crypto');
const { supabase } = require('../../../config/database');
const organizationEngine = require('../organizationEngine');
const audit = require('../auditEngine');

function hashKey(value) {
  return crypto.createHash('sha256').update(String(value || '')).digest('hex');
}

function generateRawKey(prefix = 'tai') {
  return `${prefix}_${crypto.randomBytes(32).toString('hex')}`;
}

async function resolveOrg(input = {}) {
  return organizationEngine.resolveOrganizationContext(input);
}

async function createApiKey(input = {}) {
  const organization = await resolveOrg(input);
  if (!organization?.id) throw new Error('organization is required.');

  const rawKey = generateRawKey(input.prefix || 'tai');
  const apiKeyHash = hashKey(rawKey);

  const payload = {
    organization_id: organization.id,
    owner_user_id: input.ownerUserId || input.owner_user_id || null,
    key_name: input.keyName || input.key_name || 'Untitled API Key',
    api_key_hash: apiKeyHash,
    scopes: input.scopes || [],
    enabled: input.enabled !== false,
    expires_at: input.expiresAt || input.expires_at || null
  };

  const { data, error } = await supabase
    .from('tai_api_keys')
    .insert(payload)
    .select('*')
    .single();

  if (error) throw new Error(`Failed to create API key: ${error.message}`);

  await audit.recordSecurityEvent({
    entityType: 'api_key',
    entityId: data.id,
    action: 'api_key.created',
    summary: `API key created: ${payload.key_name}`,
    actorUserId: payload.owner_user_id,
    organizationId: organization.id,
    metadata: { scopes: payload.scopes }
  }).catch(() => null);

  return {
    ...data,
    rawKey
  };
}

async function listApiKeys(input = {}) {
  const organization = await resolveOrg(input);

  let query = supabase
    .from('tai_api_keys')
    .select('id, organization_id, owner_user_id, key_name, scopes, enabled, expires_at, created_at')
    .order('created_at', { ascending: false })
    .limit(Math.min(Math.max(Number(input.limit) || 50, 1), 500));

  if (organization?.id) query = query.eq('organization_id', organization.id);
  if (input.ownerUserId || input.owner_user_id) query = query.eq('owner_user_id', input.ownerUserId || input.owner_user_id);
  if (input.enabled !== undefined) query = query.eq('enabled', Boolean(input.enabled));

  const { data, error } = await query;
  if (error) throw new Error(`Failed to list API keys: ${error.message}`);
  return data || [];
}

async function getApiKeyById(apiKeyId) {
  if (!apiKeyId) return null;

  const { data, error } = await supabase
    .from('tai_api_keys')
    .select('id, organization_id, owner_user_id, key_name, scopes, enabled, expires_at, created_at')
    .eq('id', apiKeyId)
    .maybeSingle();

  if (error) throw new Error(`Failed to fetch API key: ${error.message}`);
  return data || null;
}

async function validateApiKey(rawKey) {
  const apiKeyHash = hashKey(rawKey);

  const { data, error } = await supabase
    .from('tai_api_keys')
    .select('*')
    .eq('api_key_hash', apiKeyHash)
    .eq('enabled', true)
    .maybeSingle();

  if (error) throw new Error(`Failed to validate API key: ${error.message}`);
  if (!data) return { valid: false, key: null };

  if (data.expires_at && new Date(data.expires_at).getTime() < Date.now()) {
    return { valid: false, key: data, reason: 'expired' };
  }

  return { valid: true, key: data };
}

async function disableApiKey(apiKeyId) {
  if (!apiKeyId) throw new Error('apiKeyId is required.');

  const { data, error } = await supabase
    .from('tai_api_keys')
    .update({ enabled: false })
    .eq('id', apiKeyId)
    .select('*')
    .maybeSingle();

  if (error) throw new Error(`Failed to disable API key: ${error.message}`);
  return data || null;
}

async function enableApiKey(apiKeyId) {
  if (!apiKeyId) throw new Error('apiKeyId is required.');

  const { data, error } = await supabase
    .from('tai_api_keys')
    .update({ enabled: true })
    .eq('id', apiKeyId)
    .select('*')
    .maybeSingle();

  if (error) throw new Error(`Failed to enable API key: ${error.message}`);
  return data || null;
}

async function revokeApiKey(apiKeyId) {
  return disableApiKey(apiKeyId);
}

module.exports = {
  engine: 'apiKeyEngine',
  version: '1.0.0',
  initialized: true,

  hashKey,
  generateRawKey,
  createApiKey,
  listApiKeys,
  getApiKeyById,
  validateApiKey,
  disableApiKey,
  enableApiKey,
  revokeApiKey
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()
if "apiKeys:" not in s:
    s = s.replace(
        "  approvals: require('./approvalEngine')",
        "  approvals: require('./approvalEngine'),\n  apiKeys: require('./apiKeyEngine')"
    )
p.write_text(s)
PY

node -c src/services/taiCore/apiKeyEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F1 installed successfully."
