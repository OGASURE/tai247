#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36D : TAI Operations Center Foundation =="

MIGRATION="supabase/migrations/013_tai_operations_center_foundation.sql"

cat > "$MIGRATION" <<'SQL'
-- Module 36D: TAI Operations Center Foundation
-- Platform-wide operations backbone for admin, subadmin, agents, teams, tasks, approvals and monitoring.

create table if not exists tai_departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  description text,
  status text not null default 'active',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists tai_teams (
  id uuid primary key default gen_random_uuid(),
  department_id uuid references tai_departments(id) on delete set null,
  name text not null,
  slug text not null unique,
  description text,
  status text not null default 'active',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists tai_team_members (
  id uuid primary key default gen_random_uuid(),
  team_id uuid references tai_teams(id) on delete cascade,
  user_id uuid references profiles(id) on delete set null,
  role text not null default 'agent',
  status text not null default 'active',
  reports_to uuid references tai_team_members(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(team_id, user_id)
);

create table if not exists tai_projects (
  id uuid primary key default gen_random_uuid(),
  department_id uuid references tai_departments(id) on delete set null,
  team_id uuid references tai_teams(id) on delete set null,
  name text not null,
  slug text not null unique,
  product_key text,
  status text not null default 'active',
  priority text not null default 'normal',
  owner_member_id uuid references tai_team_members(id) on delete set null,
  starts_at timestamptz,
  due_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists tai_tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references tai_projects(id) on delete set null,
  assigned_to uuid references tai_team_members(id) on delete set null,
  assigned_by uuid references tai_team_members(id) on delete set null,
  title text not null,
  description text,
  task_type text not null default 'general',
  status text not null default 'open',
  priority text not null default 'normal',
  due_at timestamptz,
  completed_at timestamptz,
  result_summary text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists tai_instructions (
  id uuid primary key default gen_random_uuid(),
  issued_by uuid references tai_team_members(id) on delete set null,
  target_member_id uuid references tai_team_members(id) on delete set null,
  target_team_id uuid references tai_teams(id) on delete set null,
  product_key text,
  title text not null,
  body text not null,
  priority text not null default 'normal',
  status text not null default 'active',
  requires_ack boolean not null default false,
  acknowledged_at timestamptz,
  expires_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists tai_reports (
  id uuid primary key default gen_random_uuid(),
  submitted_by uuid references tai_team_members(id) on delete set null,
  project_id uuid references tai_projects(id) on delete set null,
  task_id uuid references tai_tasks(id) on delete set null,
  report_type text not null default 'progress',
  title text,
  body text not null,
  evidence jsonb not null default '{}'::jsonb,
  status text not null default 'submitted',
  reviewed_by uuid references tai_team_members(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists tai_approvals (
  id uuid primary key default gen_random_uuid(),
  requested_by uuid references tai_team_members(id) on delete set null,
  reviewed_by uuid references tai_team_members(id) on delete set null,
  entity_type text not null,
  entity_id uuid,
  title text not null,
  request_body text,
  status text not null default 'pending',
  decision_note text,
  decided_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists tai_notifications (
  id uuid primary key default gen_random_uuid(),
  target_member_id uuid references tai_team_members(id) on delete cascade,
  title text not null,
  body text,
  notification_type text not null default 'general',
  status text not null default 'unread',
  read_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists tai_sops (
  id uuid primary key default gen_random_uuid(),
  department_id uuid references tai_departments(id) on delete set null,
  product_key text,
  title text not null,
  slug text not null unique,
  body text not null,
  status text not null default 'active',
  version integer not null default 1,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists tai_activity_feed (
  id uuid primary key default gen_random_uuid(),
  actor_member_id uuid references tai_team_members(id) on delete set null,
  entity_type text not null,
  entity_id uuid,
  action text not null,
  summary text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_tai_departments_status on tai_departments(status);
create index if not exists idx_tai_teams_department on tai_teams(department_id);
create index if not exists idx_tai_team_members_team on tai_team_members(team_id);
create index if not exists idx_tai_team_members_user on tai_team_members(user_id);
create index if not exists idx_tai_projects_product on tai_projects(product_key);
create index if not exists idx_tai_projects_status on tai_projects(status);
create index if not exists idx_tai_tasks_assigned_to on tai_tasks(assigned_to);
create index if not exists idx_tai_tasks_status on tai_tasks(status);
create index if not exists idx_tai_instructions_target_member on tai_instructions(target_member_id);
create index if not exists idx_tai_instructions_target_team on tai_instructions(target_team_id);
create index if not exists idx_tai_reports_submitted_by on tai_reports(submitted_by);
create index if not exists idx_tai_approvals_status on tai_approvals(status);
create index if not exists idx_tai_notifications_target on tai_notifications(target_member_id);
create index if not exists idx_tai_sops_product on tai_sops(product_key);
create index if not exists idx_tai_activity_entity on tai_activity_feed(entity_type, entity_id);

insert into tai_departments (name, slug, description)
values
('QR Center', 'qr-center', 'QR platform operations, campaigns, analytics, bulk QR and deployments.'),
('Customer Success', 'customer-success', 'Support, retention, tickets, onboarding and user happiness.'),
('Growth & Marketing', 'growth-marketing', 'Campaigns, affiliates, partners, prospecting and acquisition.'),
('Product Operations', 'product-operations', 'TAI product execution across CV, Ledger, QR, Business Identity and future engines.')
on conflict (slug) do nothing;
SQL

echo "Created $MIGRATION"
grep -n "create table" "$MIGRATION"
echo "Module 36D installer prepared successfully."
