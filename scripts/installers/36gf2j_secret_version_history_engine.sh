#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-J : Secret Version History Engine =="

mkdir -p src/services/taiCore/secretVersionHistoryEngine

cat > src/services/taiCore/secretVersionHistoryEngine/index.js <<'JS'
const { supabase } = require('../../../config/database');
const organizationEngine = require('../organizationEngine');
const audit = require('../auditEngine');

function normalizeKey(value = '') {
  return String(value || '').trim().toLowerCase();
}

function clampLimit(value, fallback = 50) {
  return Math.min(Math.max(Number(value) || fallback, 1), 500);
}

async function resolveOrg(input = {}) {
  return organizationEngine.resolveOrganizationContext(input);
}

async function listVersions(input = {}) {
  const organization = await resolveOrg(input);
  const secretKey = normalizeKey(input.secretKey || input.secret_key);
  if (!secretKey) throw new Error('secretKey is required.');

  let query = supabase
    .from('tai_secret_vault')
    .select('id, organization_id, secret_key, secret_name, provider, category, environment, masked_value, version, status, expires_at, rotated_at, metadata, created_by, updated_by, created_at, updated_at')
    .eq('organization_id', organization.id)
    .eq('secret_key', secretKey)
    .order('version', { ascending: false })
    .limit(clampLimit(input.limit));

  if (input.environment) query = query.eq('environment', input.environment);

  const { data, error } = await query;
  if (error) throw new Error(`Failed to list secret versions: ${error.message}`);

  return data || [];
}

async function getVersion(input = {}) {
  const organization = await resolveOrg(input);
  const secretKey = normalizeKey(input.secretKey || input.secret_key);
  if (!secretKey) throw new Error('secretKey is required.');
  if (!input.version) throw new Error('version is required.');

  let query = supabase
    .from('tai_secret_vault')
    .select('id, organization_id, secret_key, secret_name, provider, category, environment, masked_value, version, status, expires_at, rotated_at, metadata, created_by, updated_by, created_at, updated_at')
    .eq('organization_id', organization.id)
    .eq('secret_key', secretKey)
    .eq('version', input.version);

  if (input.environment) query = query.eq('environment', input.environment);

  const { data, error } = await query.maybeSingle();
  if (error) throw new Error(`Failed to fetch secret version: ${error.message}`);

  return data || null;
}

async function versionTimeline(input = {}) {
  const versions = await listVersions(input);

  return versions.map(row => ({
    version: row.version,
    status: row.status,
    maskedValue: row.masked_value,
    environment: row.environment,
    provider: row.provider,
    category: row.category,
    rotatedAt: row.rotated_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    metadata: row.metadata || {}
  }));
}

async function compareVersions(input = {}) {
  const from = await getVersion({
    ...input,
    version: input.fromVersion || input.from_version
  });

  const to = await getVersion({
    ...input,
    version: input.toVersion || input.to_version
  });

  return {
    fromVersion: from?.version || null,
    toVersion: to?.version || null,
    changed: {
      status: from?.status !== to?.status,
      maskedValue: from?.masked_value !== to?.masked_value,
      provider: from?.provider !== to?.provider,
      category: from?.category !== to?.category,
      environment: from?.environment !== to?.environment,
      expiresAt: from?.expires_at !== to?.expires_at
    },
    from,
    to
  };
}

async function recordVersionNote(input = {}) {
  const version = await getVersion(input);
  if (!version) return null;

  const metadata = {
    ...(version.metadata || {}),
    version_notes: [
      ...((version.metadata || {}).version_notes || []),
      {
        note: input.note || '',
        recorded_at: new Date().toISOString(),
        recorded_by: input.recordedBy || input.recorded_by || null
      }
    ]
  };

  const { data, error } = await supabase
    .from('tai_secret_vault')
    .update({
      metadata,
      updated_by: input.recordedBy || input.recorded_by || null,
      updated_at: new Date().toISOString()
    })
    .eq('id', version.id)
    .select('id, organization_id, secret_key, version, metadata, updated_at')
    .maybeSingle();

  if (error) throw new Error(`Failed to record version note: ${error.message}`);

  await audit.recordSecurityEvent({
    entityType: 'secret_version',
    entityId: version.id,
    action: 'secret_version.note.recorded',
    summary: `Secret version note recorded: ${version.secret_key} v${version.version}`,
    organizationId: version.organization_id,
    metadata: {
      secret_key: version.secret_key,
      version: version.version
    }
  }).catch(() => null);

  return data || null;
}

module.exports = {
  engine: 'secretVersionHistoryEngine',
  version: '1.0.0',
  initialized: true,

  listVersions,
  getVersion,
  versionTimeline,
  compareVersions,
  recordVersionNote
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()
if "secretVersions:" not in s:
    s = s.replace(
        "  secretUsage: require('./secretUsageTelemetryEngine')",
        "  secretUsage: require('./secretUsageTelemetryEngine'),\n  secretVersions: require('./secretVersionHistoryEngine')"
    )
p.write_text(s)
PY

node -c src/services/taiCore/secretVersionHistoryEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-J installed successfully."
