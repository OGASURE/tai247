#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-B2 : Roles & Permissions Engine =="

cp src/services/taiCore/permissionEngine/index.js \
  "src/services/taiCore/permissionEngine/index.js.before-36gb2.$(date +%Y%m%d_%H%M%S)"

cat >> src/services/taiCore/permissionEngine/index.js <<'JS_APPEND'

async function createRole(input = {}) {
  const organization = await resolveOrganization(input);
  const code = String(input.code || input.name || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const name = String(input.name || input.code || '').trim();
  if (!organization?.id) throw new Error('organization is required.');
  if (!code || !name) throw new Error('role code and name are required.');

  const { data, error } = await supabase
    .from('tai_roles')
    .insert({
      organization_id: organization.id,
      code,
      name,
      description: input.description || null,
      is_system: Boolean(input.isSystem || input.is_system)
    })
    .select('*')
    .single();

  if (error) throw new Error(`Failed to create role: ${error.message}`);
  return data;
}

async function listRoles(input = {}) {
  const organization = await resolveOrganization(input);

  let query = supabase
    .from('tai_roles')
    .select('*')
    .order('created_at', { ascending: false });

  if (organization?.id) query = query.eq('organization_id', organization.id);

  const { data, error } = await query;
  if (error) throw new Error(`Failed to list roles: ${error.message}`);
  return data || [];
}

async function createPermission(input = {}) {
  const permissionKey = String(input.permissionKey || input.permission_key || '').trim().toLowerCase();
  const moduleName = String(input.module || 'core').trim().toLowerCase();
  if (!permissionKey) throw new Error('permission_key is required.');

  const { data, error } = await supabase
    .from('tai_permissions')
    .upsert({
      permission_key: permissionKey,
      module: moduleName,
      description: input.description || null
    }, { onConflict: 'permission_key' })
    .select('*')
    .single();

  if (error) throw new Error(`Failed to create permission: ${error.message}`);
  return data;
}

async function listPermissions({ module = null } = {}) {
  let query = supabase
    .from('tai_permissions')
    .select('*')
    .order('permission_key', { ascending: true });

  if (module) query = query.eq('module', module);

  const { data, error } = await query;
  if (error) throw new Error(`Failed to list permissions: ${error.message}`);
  return data || [];
}

async function grantPermissionToRole({ roleId, permissionId, permissionKey } = {}) {
  let finalPermissionId = permissionId;

  if (!finalPermissionId && permissionKey) {
    const { data: perm, error: permError } = await supabase
      .from('tai_permissions')
      .select('id')
      .eq('permission_key', permissionKey)
      .maybeSingle();

    if (permError) throw new Error(`Failed to fetch permission: ${permError.message}`);
    finalPermissionId = perm?.id;
  }

  if (!roleId || !finalPermissionId) throw new Error('roleId and permission are required.');

  const { data, error } = await supabase
    .from('tai_role_permissions')
    .upsert({
      role_id: roleId,
      permission_id: finalPermissionId,
      granted: true
    }, { onConflict: 'role_id,permission_id' })
    .select('*')
    .single();

  if (error) throw new Error(`Failed to grant permission: ${error.message}`);
  return data;
}

async function assignRoleToUser({ userId, roleId, organizationId = null, assignedBy = null, expiresAt = null } = {}) {
  if (!userId || !roleId) throw new Error('userId and roleId are required.');

  let orgId = organizationId;
  if (!orgId) {
    const { data: role, error: roleError } = await supabase
      .from('tai_roles')
      .select('organization_id')
      .eq('id', roleId)
      .maybeSingle();

    if (roleError) throw new Error(`Failed to fetch role: ${roleError.message}`);
    orgId = role?.organization_id || null;
  }

  if (!orgId) throw new Error('organizationId could not be resolved.');

  const { data, error } = await supabase
    .from('tai_user_roles')
    .insert({
      organization_id: orgId,
      user_id: userId,
      role_id: roleId,
      assigned_by: assignedBy,
      expires_at: expiresAt
    })
    .select('*')
    .single();

  if (error) throw new Error(`Failed to assign role: ${error.message}`);
  return data;
}

async function hasRole({ userId, roleCode, organizationId = null } = {}) {
  if (!userId || !roleCode) return false;

  const roles = await listUserRoles({ userId, organizationId });
  return roles.some(row => row?.tai_roles?.code === roleCode);
}

async function getUserPermissionKeys({ userId, organizationId = null } = {}) {
  if (!userId) return [];

  const roles = await listUserRoles({ userId, organizationId });
  const roleIds = roles.map(r => r.role_id).filter(Boolean);
  if (!roleIds.length) return [];

  const { data, error } = await supabase
    .from('tai_role_permissions')
    .select(`
      granted,
      tai_permissions (
        permission_key
      )
    `)
    .in('role_id', roleIds)
    .eq('granted', true);

  if (error) throw new Error(`Failed to resolve permissions: ${error.message}`);

  return [...new Set((data || [])
    .map(row => row?.tai_permissions?.permission_key)
    .filter(Boolean))];
}

async function hasPermission({ userId, permissionKey, organizationId = null } = {}) {
  if (!userId || !permissionKey) return false;
  const keys = await getUserPermissionKeys({ userId, organizationId });
  return keys.includes(permissionKey);
}

module.exports.createRole = createRole;
module.exports.listRoles = listRoles;
module.exports.createPermission = createPermission;
module.exports.listPermissions = listPermissions;
module.exports.grantPermissionToRole = grantPermissionToRole;
module.exports.assignRoleToUser = assignRoleToUser;
module.exports.hasRole = hasRole;
module.exports.getUserPermissionKeys = getUserPermissionKeys;
module.exports.hasPermission = hasPermission;
JS_APPEND

node -c src/services/taiCore/permissionEngine/index.js

echo "Module 36G-B2 installed successfully."
