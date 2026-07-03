#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36C : QR AdminOps / AgentOps Foundation =="

MIGRATION="supabase/migrations/012_qr_adminops_agentops_foundation.sql"

cat > "$MIGRATION" <<'SQL'
-- Module 36C: QR AdminOps / AgentOps Foundation
-- Purpose: support superadmin, subadmin, agent clusters, tasks, reports, instructions, and audit trails.

create table if not exists qr_operator_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete set null,
  display_name text not null,
  role text not null default 'agent',
  status text not null default 'active',
  parent_operator_id uuid references qr_operator_profiles(id) on delete set null,
  phone text,
  email text,
  territory text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists qr_operator_assignments (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid references qr_operator_profiles(id) on delete cascade,
  assigned_by uuid references qr_operator_profiles(id) on delete set null,
  assignment_type text not null default 'campaign',
  campaign_id uuid references qr_campaigns(id) on delete set null,
  partner_id uuid references qr_partners(id) on delete set null,
  batch_id uuid references qr_batches(id) on delete set null,
  qr_id uuid references qr_codes(id) on delete set null,
  title text not null,
  description text,
  status text not null default 'assigned',
  priority text not null default 'normal',
  starts_at timestamptz,
  due_at timestamptz,
  completed_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists qr_operator_tasks (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid references qr_operator_assignments(id) on delete cascade,
  operator_id uuid references qr_operator_profiles(id) on delete cascade,
  created_by uuid references qr_operator_profiles(id) on delete set null,
  title text not null,
  description text,
  task_type text not null default 'field_work',
  status text not null default 'open',
  priority text not null default 'normal',
  due_at timestamptz,
  completed_at timestamptz,
  result_summary text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists qr_operator_reports (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid references qr_operator_profiles(id) on delete cascade,
  assignment_id uuid references qr_operator_assignments(id) on delete set null,
  task_id uuid references qr_operator_tasks(id) on delete set null,
  report_type text not null default 'progress',
  title text,
  body text not null,
  evidence jsonb not null default '{}'::jsonb,
  status text not null default 'submitted',
  reviewed_by uuid references qr_operator_profiles(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists qr_operator_instructions (
  id uuid primary key default gen_random_uuid(),
  issued_by uuid references qr_operator_profiles(id) on delete set null,
  target_operator_id uuid references qr_operator_profiles(id) on delete cascade,
  instruction_type text not null default 'general',
  title text not null,
  body text not null,
  status text not null default 'active',
  priority text not null default 'normal',
  requires_ack boolean not null default false,
  acknowledged_at timestamptz,
  expires_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists qr_operator_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_operator_id uuid references qr_operator_profiles(id) on delete set null,
  target_operator_id uuid references qr_operator_profiles(id) on delete set null,
  entity_type text not null,
  entity_id uuid,
  action text not null,
  before_data jsonb,
  after_data jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_qr_operator_profiles_role on qr_operator_profiles(role);
create index if not exists idx_qr_operator_profiles_parent on qr_operator_profiles(parent_operator_id);
create index if not exists idx_qr_operator_profiles_status on qr_operator_profiles(status);

create index if not exists idx_qr_operator_assignments_operator on qr_operator_assignments(operator_id);
create index if not exists idx_qr_operator_assignments_assigned_by on qr_operator_assignments(assigned_by);
create index if not exists idx_qr_operator_assignments_status on qr_operator_assignments(status);
create index if not exists idx_qr_operator_assignments_campaign on qr_operator_assignments(campaign_id);

create index if not exists idx_qr_operator_tasks_operator on qr_operator_tasks(operator_id);
create index if not exists idx_qr_operator_tasks_assignment on qr_operator_tasks(assignment_id);
create index if not exists idx_qr_operator_tasks_status on qr_operator_tasks(status);

create index if not exists idx_qr_operator_reports_operator on qr_operator_reports(operator_id);
create index if not exists idx_qr_operator_reports_assignment on qr_operator_reports(assignment_id);
create index if not exists idx_qr_operator_reports_task on qr_operator_reports(task_id);

create index if not exists idx_qr_operator_instructions_target on qr_operator_instructions(target_operator_id);
create index if not exists idx_qr_operator_instructions_status on qr_operator_instructions(status);

create index if not exists idx_qr_operator_audit_actor on qr_operator_audit_logs(actor_operator_id);
create index if not exists idx_qr_operator_audit_target on qr_operator_audit_logs(target_operator_id);
create index if not exists idx_qr_operator_audit_entity on qr_operator_audit_logs(entity_type, entity_id);
SQL

echo "Created $MIGRATION"

grep -n "create table" "$MIGRATION"
echo
echo "Module 36C installer prepared successfully."
