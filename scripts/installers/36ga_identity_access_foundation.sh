#!/usr/bin/env bash
set -euo pipefail

echo "========================================"
echo " Module 36G-A : Identity & Access Foundation"
echo "========================================"

MIGRATION="supabase/migrations/015_identity_access_foundation.sql"

cat > "$MIGRATION" <<'SQL'
-- ============================================================
-- Module 36G-A
-- Identity & Access Foundation
-- ============================================================

create table if not exists tai_roles (
    id uuid primary key default gen_random_uuid(),
    organization_id uuid references tai_organizations(id) on delete cascade,
    code text not null,
    name text not null,
    description text,
    is_system boolean default false,
    created_at timestamptz default now(),
    updated_at timestamptz default now(),
    unique(organization_id, code)
);

create table if not exists tai_permissions (
    id uuid primary key default gen_random_uuid(),
    permission_key text unique not null,
    module text not null,
    description text,
    created_at timestamptz default now()
);

create table if not exists tai_role_permissions (
    role_id uuid references tai_roles(id) on delete cascade,
    permission_id uuid references tai_permissions(id) on delete cascade,
    granted boolean default true,
    created_at timestamptz default now(),
    primary key(role_id, permission_id)
);

create table if not exists tai_user_roles (
    id uuid primary key default gen_random_uuid(),
    organization_id uuid references tai_organizations(id) on delete cascade,
    user_id uuid references profiles(id) on delete cascade,
    role_id uuid references tai_roles(id) on delete cascade,
    assigned_by uuid references profiles(id) on delete set null,
    assigned_at timestamptz default now(),
    expires_at timestamptz
);

create table if not exists tai_product_access (
    id uuid primary key default gen_random_uuid(),
    organization_id uuid references tai_organizations(id) on delete cascade,
    user_id uuid references profiles(id) on delete cascade,
    product_code text not null,
    access_level text default 'user',
    enabled boolean default true,
    created_at timestamptz default now()
);

create table if not exists tai_identity_sessions (
    id uuid primary key default gen_random_uuid(),
    user_id uuid references profiles(id) on delete cascade,
    organization_id uuid references tai_organizations(id) on delete cascade,
    channel text not null,
    device_name text,
    ip_address text,
    user_agent text,
    last_seen timestamptz default now(),
    created_at timestamptz default now()
);

create table if not exists tai_impersonation_log (
    id uuid primary key default gen_random_uuid(),
    actor_user_id uuid references profiles(id) on delete set null,
    target_user_id uuid references profiles(id) on delete set null,
    organization_id uuid references tai_organizations(id) on delete cascade,
    reason text,
    started_at timestamptz default now(),
    ended_at timestamptz
);

create table if not exists tai_api_keys (
    id uuid primary key default gen_random_uuid(),
    organization_id uuid references tai_organizations(id) on delete cascade,
    owner_user_id uuid references profiles(id) on delete set null,
    key_name text,
    api_key_hash text not null,
    scopes jsonb default '[]'::jsonb,
    enabled boolean default true,
    expires_at timestamptz,
    created_at timestamptz default now()
);

create index if not exists idx_tai_roles_org
on tai_roles(organization_id);

create index if not exists idx_tai_user_roles_user
on tai_user_roles(user_id);

create index if not exists idx_tai_identity_sessions_user
on tai_identity_sessions(user_id);

create index if not exists idx_tai_product_access_user
on tai_product_access(user_id);

create index if not exists idx_tai_api_keys_owner
on tai_api_keys(owner_user_id);
SQL

echo
echo "Created:"
echo "$MIGRATION"

echo
grep -n "create table" "$MIGRATION"

echo
echo "========================================"
echo "36G-A installer prepared."
echo "========================================"
