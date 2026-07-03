#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36F-B : TAI Organization Engine =="

cat > src/services/taiCore/organizationEngine/index.js <<'JS'
const { supabase } = require('../../../config/database');

function slugify(value = '') {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/['"]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function cleanLimit(value, fallback = 50) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(Math.floor(n), 500);
}

async function createOrganization(input = {}) {
  const name = String(input.name || '').trim();
  if (!name) throw new Error('Organization name is required.');

  const payload = {
    name,
    slug: input.slug ? slugify(input.slug) : slugify(name),
    organization_type: input.organizationType || input.organization_type || 'customer',
    status: input.status || 'active',
    owner_user_id: input.ownerUserId || input.owner_user_id || null,
    parent_organization_id: input.parentOrganizationId || input.parent_organization_id || null,
    country: input.country || null,
    timezone: input.timezone || null,
    default_currency: input.defaultCurrency || input.default_currency || null,
    metadata: input.metadata || {}
  };

  const { data, error } = await supabase
    .from('tai_organizations')
    .insert(payload)
    .select('*')
    .single();

  if (error) throw new Error(`Failed to create organization: ${error.message}`);
  return data;
}

async function getOrganizationBySlug(slug) {
  const clean = slugify(slug);
  if (!clean) return null;

  const { data, error } = await supabase
    .from('tai_organizations')
    .select('*')
    .eq('slug', clean)
    .maybeSingle();

  if (error) throw new Error(`Failed to fetch organization: ${error.message}`);
  return data || null;
}

async function getOrganizationById(id) {
  if (!id) return null;

  const { data, error } = await supabase
    .from('tai_organizations')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error) throw new Error(`Failed to fetch organization: ${error.message}`);
  return data || null;
}

async function getDefaultOrganization() {
  return getOrganizationBySlug('tai-global');
}

async function listOrganizations({ status = null, limit = 50 } = {}) {
  let query = supabase
    .from('tai_organizations')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(cleanLimit(limit));

  if (status) query = query.eq('status', status);

  const { data, error } = await query;
  if (error) throw new Error(`Failed to list organizations: ${error.message}`);
  return data || [];
}

async function createDepartment(input = {}) {
  const name = String(input.name || '').trim();
  if (!name) throw new Error('Department name is required.');

  const organizationId = input.organizationId || input.organization_id || null;

  const payload = {
    organization_id: organizationId,
    name,
    slug: input.slug ? slugify(input.slug) : slugify(name),
    description: input.description || null,
    status: input.status || 'active',
    metadata: input.metadata || {}
  };

  const { data, error } = await supabase
    .from('tai_departments')
    .insert(payload)
    .select('*')
    .single();

  if (error) throw new Error(`Failed to create department: ${error.message}`);
  return data;
}

async function createTeam(input = {}) {
  const name = String(input.name || '').trim();
  if (!name) throw new Error('Team name is required.');

  const payload = {
    organization_id: input.organizationId || input.organization_id || null,
    department_id: input.departmentId || input.department_id || null,
    name,
    slug: input.slug ? slugify(input.slug) : slugify(name),
    description: input.description || null,
    status: input.status || 'active',
    metadata: input.metadata || {}
  };

  const { data, error } = await supabase
    .from('tai_teams')
    .insert(payload)
    .select('*')
    .single();

  if (error) throw new Error(`Failed to create team: ${error.message}`);
  return data;
}

async function createBusinessUnit(input = {}) {
  const name = String(input.name || '').trim();
  if (!name) throw new Error('Business unit name is required.');

  const payload = {
    organization_id: input.organizationId || input.organization_id,
    name,
    slug: input.slug ? slugify(input.slug) : slugify(name),
    description: input.description || null,
    status: input.status || 'active',
    metadata: input.metadata || {}
  };

  const { data, error } = await supabase
    .from('tai_business_units')
    .insert(payload)
    .select('*')
    .single();

  if (error) throw new Error(`Failed to create business unit: ${error.message}`);
  return data;
}

async function createBranch(input = {}) {
  const name = String(input.name || '').trim();
  if (!name) throw new Error('Branch name is required.');

  const payload = {
    organization_id: input.organizationId || input.organization_id,
    business_unit_id: input.businessUnitId || input.business_unit_id || null,
    name,
    slug: input.slug ? slugify(input.slug) : slugify(name),
    branch_type: input.branchType || input.branch_type || 'office',
    address: input.address || null,
    city: input.city || null,
    state: input.state || null,
    country: input.country || null,
    status: input.status || 'active',
    metadata: input.metadata || {}
  };

  const { data, error } = await supabase
    .from('tai_branches')
    .insert(payload)
    .select('*')
    .single();

  if (error) throw new Error(`Failed to create branch: ${error.message}`);
  return data;
}

async function listDepartments({ organizationId = null, limit = 100 } = {}) {
  let query = supabase
    .from('tai_departments')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(cleanLimit(limit, 100));

  if (organizationId) query = query.eq('organization_id', organizationId);

  const { data, error } = await query;
  if (error) throw new Error(`Failed to list departments: ${error.message}`);
  return data || [];
}

async function listTeams({ organizationId = null, departmentId = null, limit = 100 } = {}) {
  let query = supabase
    .from('tai_teams')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(cleanLimit(limit, 100));

  if (organizationId) query = query.eq('organization_id', organizationId);
  if (departmentId) query = query.eq('department_id', departmentId);

  const { data, error } = await query;
  if (error) throw new Error(`Failed to list teams: ${error.message}`);
  return data || [];
}

async function getOrganizationTree(organizationId = null) {
  const org = organizationId
    ? await getOrganizationById(organizationId)
    : await getDefaultOrganization();

  if (!org) return null;

  const [departments, teams] = await Promise.all([
    listDepartments({ organizationId: org.id, limit: 500 }),
    listTeams({ organizationId: org.id, limit: 500 })
  ]);

  return {
    organization: org,
    departments,
    teams
  };
}

async function resolveOrganizationContext(input = {}) {
  if (input.organizationId || input.organization_id) {
    return getOrganizationById(input.organizationId || input.organization_id);
  }

  if (input.slug) {
    return getOrganizationBySlug(input.slug);
  }

  return getDefaultOrganization();
}

module.exports = {
  engine: 'organizationEngine',
  version: '1.0.0',
  initialized: true,

  slugify,
  createOrganization,
  getOrganizationBySlug,
  getOrganizationById,
  getDefaultOrganization,
  listOrganizations,
  createDepartment,
  createTeam,
  createBusinessUnit,
  createBranch,
  listDepartments,
  listTeams,
  getOrganizationTree,
  resolveOrganizationContext
};
JS

node -c src/services/taiCore/organizationEngine/index.js

echo "Module 36F-B installed successfully."
