#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-C4 : Session Manager Engine =="

mkdir -p src/services/taiCore/sessionEngine

cat > src/services/taiCore/sessionEngine/index.js <<'JS'
const { supabase } = require('../../../config/database');
const organizationEngine = require('../organizationEngine');

function normalizeId(value) {
  return value ? String(value).trim() : null;
}

async function resolveOrg(input = {}) {
  return organizationEngine.resolveOrganizationContext(input);
}

async function createSession(input = {}) {
  const userId = normalizeId(input.userId || input.user_id);
  if (!userId) throw new Error('userId is required.');

  const organization = await resolveOrg(input);

  const payload = {
    user_id: userId,
    organization_id: organization?.id || input.organizationId || input.organization_id || null,
    channel: input.channel || 'unknown',
    device_name: input.deviceName || input.device_name || null,
    ip_address: input.ipAddress || input.ip_address || null,
    user_agent: input.userAgent || input.user_agent || null,
    last_seen: new Date().toISOString()
  };

  const { data, error } = await supabase
    .from('tai_identity_sessions')
    .insert(payload)
    .select('*')
    .single();

  if (error) throw new Error(`Failed to create session: ${error.message}`);
  return data;
}

async function getSession(sessionId) {
  const id = normalizeId(sessionId);
  if (!id) return null;

  const { data, error } = await supabase
    .from('tai_identity_sessions')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error) throw new Error(`Failed to get session: ${error.message}`);
  return data || null;
}

async function touchSession(sessionId) {
  const id = normalizeId(sessionId);
  if (!id) return null;

  const { data, error } = await supabase
    .from('tai_identity_sessions')
    .update({ last_seen: new Date().toISOString() })
    .eq('id', id)
    .select('*')
    .maybeSingle();

  if (error) throw new Error(`Failed to touch session: ${error.message}`);
  return data || null;
}

async function listSessions({ userId = null, organizationId = null, limit = 50 } = {}) {
  let query = supabase
    .from('tai_identity_sessions')
    .select('*')
    .order('last_seen', { ascending: false })
    .limit(Math.min(Math.max(Number(limit) || 50, 1), 500));

  if (userId) query = query.eq('user_id', userId);
  if (organizationId) query = query.eq('organization_id', organizationId);

  const { data, error } = await query;
  if (error) throw new Error(`Failed to list sessions: ${error.message}`);
  return data || [];
}

async function listUserSessions(userId, options = {}) {
  return listSessions({
    ...options,
    userId
  });
}

async function endSession(sessionId) {
  const id = normalizeId(sessionId);
  if (!id) return false;

  const { error } = await supabase
    .from('tai_identity_sessions')
    .delete()
    .eq('id', id);

  if (error) throw new Error(`Failed to end session: ${error.message}`);
  return true;
}

async function getActiveSessionCount(input = {}) {
  const rows = await listSessions(input);
  return rows.length;
}

async function resolveCurrentSession(input = {}) {
  if (input.sessionId || input.session_id) {
    return getSession(input.sessionId || input.session_id);
  }

  const userId = input.userId || input.user_id;
  if (!userId) return null;

  const sessions = await listUserSessions(userId, {
    organizationId: input.organizationId || input.organization_id || null,
    limit: 1
  });

  return sessions[0] || null;
}

async function removeExpiredSessions() {
  return {
    success: true,
    removed: 0,
    note: 'No expiry column exists yet; placeholder for future TTL cleanup.'
  };
}

module.exports = {
  engine: 'sessionManagerEngine',
  version: '1.0.0',
  initialized: true,

  createSession,
  getSession,
  touchSession,
  listSessions,
  listUserSessions,
  endSession,
  removeExpiredSessions,
  getActiveSessionCount,
  resolveCurrentSession
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()
if "sessions:" not in s:
    s = s.replace(
        "  productAccess: require('./productAccessEngine'),",
        "  productAccess: require('./productAccessEngine'),\n  sessions: require('./sessionEngine'),"
    )
p.write_text(s)
PY

node -c src/services/taiCore/sessionEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-C4 installed successfully."
