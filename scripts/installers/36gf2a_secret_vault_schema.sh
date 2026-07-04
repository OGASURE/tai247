#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-A : Secret Vault Schema =="

MIGRATION="supabase/migrations/016_secret_vault_foundation.sql"

cat > "$MIGRATION" <<'SQL'
-- Module 36G-F2-A: Secret Vault Foundation

create table if not exists tai_secret_vault (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references tai_organizations(id) on delete cascade,
  secret_key text not null,
  secret_name text not null,
  provider text,
  category text not null default 'internal',
  environment text not null default 'production',
  encrypted_payload jsonb not null,
  masked_value text,
  version integer not null default 1,
  status text not null default 'active',
  created_by uuid references profiles(id) on delete set null,
  updated_by uuid references profiles(id) on delete set null,
  expires_at timestamptz,
  rotated_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(organization_id, secret_key, environment, version)
);

create index if not exists idx_tai_secret_vault_org
on tai_secret_vault(organization_id);

create index if not exists idx_tai_secret_vault_key
on tai_secret_vault(secret_key);

create index if not exists idx_tai_secret_vault_category
on tai_secret_vault(category);

create index if not exists idx_tai_secret_vault_status
on tai_secret_vault(status);

create index if not exists idx_tai_secret_vault_env
on tai_secret_vault(environment);
SQL

echo "Created $MIGRATION"
grep -n "create table\|create index" "$MIGRATION"

echo "Module 36G-F2-A schema prepared."
