#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-B1 : Identity Resolution Layer =="

cat > src/services/taiCore/permissionEngine/index.js <<'JS'
const { supabase } = require('../../../config/database');
const organizationEngine = require('../organizationEngine');

function normalizeId(value) {
  return value ? String(value).trim() : null;
}

async function getProfileById(userId) {
  const id = normalizeId(userId);
  if (!id) return null;

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error) throw new Error(`Failed to fetch profile: ${error.message}`);
  return data || null;
}

async function resolveOrganization(input = {}) {
  return organizationEngine.resolveOrganizationContext(input);
}

async function listUserRoles({ userId, organizationId = null } = {}) {
  const id = normalizeId(userId);
  if (!id) return [];

  let query = supabase
    .from('tai_user_roles')
    .select(`
      id,
      organization_id,
      user_id,
      role_id,
      assigned_at,
      expires_at,
      tai_roles (
        id,
        code,
        name,
        description,
        is_system
      )
    `)
    .eq('user_id', id);

  if (organizationId) query = query.eq('organization_id', organizationId);

  const { data, error } = await query;
  if (error) throw new Error(`Failed to list user roles: ${error.message}`);
  return data || [];
}

async function listProductAccess({ userId, organizationId = null } = {}) {
  const id = normalizeId(userId);
  if (!id) return [];

  let query = supabase
    .from('tai_product_access')
    .select('*')
    .eq('user_id', id)
    .eq('enabled', true);

  if (organizationId) query = query.eq('organization_id', organizationId);

  const { data, error } = await query;
  if (error) throw new Error(`Failed to list product access: ${error.message}`);
  return data || [];
}

async function resolveIdentity(input = {}) {
  const userId = normalizeId(input.userId || input.user_id || input.id);
  const profile = userId ? await getProfileById(userId) : null;
  const organization = await resolveOrganization(input);

  const [roles, productAccess] = await Promise.all([
    userId ? listUserRoles({ userId, organizationId: organization?.id || null }) : Promise.resolve([]),
    userId ? listProductAccess({ userId, organizationId: organization?.id || null }) : Promise.resolve([])
  ]);

  return {
    userId,
    profile,
    organization,
    roles,
    productAccess,
    isAuthenticated: Boolean(profile)
  };
}

async function startSession(input = {}) {
  const userId = normalizeId(input.userId || input.user_id);
  if (!userId) throw new Error('userId is required to start identity session.');

  const organization = await resolveOrganization(input);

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

  if (error) throw new Error(`Failed to start identity session: ${error.message}`);
  return data;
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

  if (error) throw new Error(`Failed to touch identity session: ${error.message}`);
  return data || null;
}

module.exports = {
  engine: 'identityAccessEngine',
  version: '1.0.0',
  initialized: true,

  getProfileById,
  resolveOrganization,
  resolveIdentity,
  listUserRoles,
  listProductAccess,
  startSession,
  touchSession
};
JS

node -c src/services/taiCore/permissionEngine/index.js

echo "Module 36G-B1 installed successfully."
