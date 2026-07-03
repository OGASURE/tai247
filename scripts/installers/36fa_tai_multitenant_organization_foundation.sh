#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36F-A : TAI Multi-Tenant Organization Foundation =="

MIGRATION="supabase/migrations/014_tai_multitenant_organization_foundation.sql"

cat > "$MIGRATION" <<'SQL'
-- Module 36F-A: TAI Multi-Tenant Organization Foundation

create table if not exists tai_organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  organization_type text not null default 'platform',
  status text not null default 'active',
  owner_user_id uuid references profiles(id) on delete set null,
  parent_organization_id uuid references tai_organizations(id) on delete set null,
  country text,
  timezone text,
  default_currency text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table tai_departments
  add column if not exists organization_id uuid references tai_organizations(id) on delete set null;

alter table tai_teams
  add column if not exists organization_id uuid references tai_organizations(id) on delete set null;

alter table tai_projects
  add column if not exists organization_id uuid references tai_organizations(id) on delete set null;

alter table tai_sops
  add column if not exists organization_id uuid references tai_organizations(id) on delete set null;

create table if not exists tai_business_units (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references tai_organizations(id) on delete cascade,
  name text not null,
  slug text not null,
  description text,
  status text not null default 'active',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(organization_id, slug)
);

create table if not exists tai_branches (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references tai_organizations(id) on delete cascade,
  business_unit_id uuid references tai_business_units(id) on delete set null,
  name text not null,
  slug text not null,
  branch_type text not null default 'office',
  address text,
  city text,
  state text,
  country text,
  status text not null default 'active',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(organization_id, slug)
);

create index if not exists idx_tai_organizations_slug on tai_organizations(slug);
create index if not exists idx_tai_organizations_type on tai_organizations(organization_type);
create index if not exists idx_tai_organizations_parent on tai_organizations(parent_organization_id);
create index if not exists idx_tai_departments_org on tai_departments(organization_id);
create index if not exists idx_tai_teams_org on tai_teams(organization_id);
create index if not exists idx_tai_projects_org on tai_projects(organization_id);
create index if not exists idx_tai_sops_org on tai_sops(organization_id);
create index if not exists idx_tai_business_units_org on tai_business_units(organization_id);
create index if not exists idx_tai_branches_org on tai_branches(organization_id);

insert into tai_organizations (
  name,
  slug,
  organization_type,
  status,
  country,
  timezone,
  default_currency,
  metadata
)
values (
  'TAI Global',
  'tai-global',
  'platform',
  'active',
  'NG',
  'Africa/Lagos',
  'NGN',
  '{"purpose":"Root platform organization for TAI operations"}'::jsonb
)
on conflict (slug) do nothing;

update tai_departments
set organization_id = (select id from tai_organizations where slug = 'tai-global')
where organization_id is null;

update tai_teams
set organization_id = (select id from tai_organizations where slug = 'tai-global')
where organization_id is null;

update tai_projects
set organization_id = (select id from tai_organizations where slug = 'tai-global')
where organization_id is null;

update tai_sops
set organization_id = (select id from tai_organizations where slug = 'tai-global')
where organization_id is null;
SQL

echo "Created $MIGRATION"
grep -n "create table\|alter table\|create index\|insert into\|update tai_" "$MIGRATION"
echo "Module 36F-A installer prepared successfully."
