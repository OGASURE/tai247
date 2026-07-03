#!/usr/bin/env bash
set -euo pipefail

echo "🏗️ 36A_qr_dashboard_bulk_foundation"

mkdir -p backups supabase/migrations src/services/qrDashboard

cat > supabase/migrations/011_qr_dashboard_bulk_foundation.sql <<'SQL'
-- ============================================================
-- MODULE 36A: QR DASHBOARD + BULK QR DATA FOUNDATION
-- ============================================================

create table if not exists qr_dashboard_configs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete cascade,
  config_type text not null,
  config jsonb not null default '{}'::jsonb,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, config_type)
);

create table if not exists qr_campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  description text,
  product_key text,
  channel text,
  deployment_target text,
  start_date timestamptz,
  end_date timestamptz,
  budget numeric(12,2),
  spent numeric(12,2) not null default 0,
  status text not null default 'draft',
  config jsonb not null default '{}'::jsonb,
  user_id uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists qr_partners (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  type text not null default 'affiliate',
  referral_code text unique,
  commission_rate numeric(5,2),
  total_earnings numeric(12,2) not null default 0,
  total_commission numeric(12,2) not null default 0,
  compliance_status text not null default 'pending',
  config jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  user_id uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists qr_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  description text,
  template_type text not null default 'generic',
  product_key text,
  channel text,
  deployment_target text,
  config jsonb not null default '{}'::jsonb,
  preview_url text,
  is_active boolean not null default true,
  is_system boolean not null default false,
  user_id uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists qr_batches (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  template_id uuid references qr_templates(id) on delete set null,
  campaign_id uuid references qr_campaigns(id) on delete set null,
  partner_id uuid references qr_partners(id) on delete set null,
  product_key text,
  channel text,
  deployment_target text,
  batch_type text not null default 'manual',
  requested_count int not null default 0,
  generated_count int not null default 0,
  status text not null default 'draft',
  config jsonb not null default '{}'::jsonb,
  preview jsonb not null default '{}'::jsonb,
  user_id uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists qr_batch_items (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid references qr_batches(id) on delete cascade,
  qr_id uuid references qr_codes(id) on delete cascade,
  sequence int not null,
  code text not null,
  label text,
  status text not null default 'pending',
  data jsonb not null default '{}'::jsonb,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(batch_id, sequence),
  unique(batch_id, code)
);

create table if not exists qr_code_versions (
  id uuid primary key default gen_random_uuid(),
  qr_id uuid references qr_codes(id) on delete cascade,
  version int not null,
  data jsonb not null,
  changes jsonb not null default '{}'::jsonb,
  user_id uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(qr_id, version)
);

create table if not exists qr_actions_log (
  id uuid primary key default gen_random_uuid(),
  qr_id uuid references qr_codes(id) on delete cascade,
  batch_id uuid references qr_batches(id) on delete cascade,
  action text not null,
  changes jsonb not null default '{}'::jsonb,
  previous_state jsonb,
  new_state jsonb,
  user_id uuid references profiles(id) on delete set null,
  is_undone boolean not null default false,
  undone_at timestamptz,
  undone_by uuid references profiles(id) on delete set null,
  is_redone boolean not null default false,
  redone_at timestamptz,
  redone_by uuid references profiles(id) on delete set null,
  performed_at timestamptz not null default now()
);

create table if not exists qr_exports (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  export_type text not null,
  qr_ids uuid[] default '{}',
  batch_id uuid references qr_batches(id) on delete set null,
  config jsonb not null default '{}'::jsonb,
  status text not null default 'pending',
  url text,
  file_size int,
  download_count int not null default 0,
  user_id uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz
);

create table if not exists qr_delivery_jobs (
  id uuid primary key default gen_random_uuid(),
  qr_id uuid references qr_codes(id) on delete cascade,
  batch_id uuid references qr_batches(id) on delete cascade,
  delivery_type text not null,
  destination text,
  status text not null default 'pending',
  sent_at timestamptz,
  delivered_at timestamptz,
  error text,
  retry_count int not null default 0,
  max_retries int not null default 3,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_qr_dashboard_configs_user on qr_dashboard_configs(user_id);
create index if not exists idx_qr_campaigns_status on qr_campaigns(status);
create index if not exists idx_qr_campaigns_product_channel on qr_campaigns(product_key, channel);
create index if not exists idx_qr_partners_type on qr_partners(type);
create index if not exists idx_qr_templates_type on qr_templates(template_type);
create index if not exists idx_qr_templates_product_channel on qr_templates(product_key, channel);
create index if not exists idx_qr_batches_status on qr_batches(status);
create index if not exists idx_qr_batches_type on qr_batches(batch_type);
create index if not exists idx_qr_batches_product_channel on qr_batches(product_key, channel);
create index if not exists idx_qr_batch_items_batch on qr_batch_items(batch_id);
create index if not exists idx_qr_batch_items_qr on qr_batch_items(qr_id);
create index if not exists idx_qr_code_versions_qr on qr_code_versions(qr_id);
create index if not exists idx_qr_actions_log_qr on qr_actions_log(qr_id);
create index if not exists idx_qr_actions_log_batch on qr_actions_log(batch_id);
create index if not exists idx_qr_actions_log_undone on qr_actions_log(is_undone);
create index if not exists idx_qr_exports_batch on qr_exports(batch_id);
create index if not exists idx_qr_delivery_jobs_status on qr_delivery_jobs(status);

insert into qr_templates
(name, slug, description, template_type, product_key, channel, deployment_target, config, is_system)
values
('Manual Bulk QR', 'manual-bulk-qr', 'Create 10, 50, 100, 500 or custom quantity QR codes.', 'manual_bulk', 'qr_platform', 'multi', 'dashboard', '{"supports":["manual","number_sequence","batch_edit","batch_export"]}'::jsonb, true),
('Campaign QR', 'campaign-qr', 'Bulk QR for flyers, posters, social campaigns and source tracking.', 'campaign', 'qr_platform', 'multi', 'marketing', '{"supports":["campaign","source","location","partner","analytics"]}'::jsonb, true),
('Partner Sticker QR', 'partner-sticker-qr', 'Offline affiliate QR for stickers, vehicles, shops and noticeboards.', 'partner_offline', 'partner_center', 'offline', 'partners', '{"supports":["partner","commission","vehicle_sticker","offline_location"]}'::jsonb, true),
('Product Deployment QR', 'product-deployment-qr', 'QR for routing users into any TAI product or deployment channel.', 'product_deployment', 'tai_products', 'multi', 'deployment_center', '{"supports":["product_key","channel","deployment_target","tai_assisted"]}'::jsonb, true)
on conflict (slug) do update set
  description = excluded.description,
  config = excluded.config,
  updated_at = now();
SQL

cat > src/services/qrDashboard/qrDashboardManifest.js <<'JS'
const QR_DASHBOARD_MENUS = [
  'Overview',
  'All QR Codes',
  'Bulk QR Engine',
  'Templates',
  'Campaigns',
  'Partners / Agents',
  'Analytics',
  'Exports',
  'Delivery Center',
  'Undo / Redo Logs',
  'QR Business Generator',
  'Deployment Center',
  'Settings'
];

const BULK_QR_CAPABILITIES = [
  'manual_bulk',
  'csv_upload',
  'excel_upload',
  'number_sequence',
  'branch_generation',
  'agent_generation',
  'campaign_generation',
  'event_tickets',
  'product_inventory',
  'restaurant_tables',
  'church_seats',
  'hotel_rooms',
  'vehicle_stickers',
  'api_generation'
];

module.exports = {
  QR_DASHBOARD_MENUS,
  BULK_QR_CAPABILITIES
};
JS

node -c src/services/qrDashboard/qrDashboardManifest.js

echo "✅ Module 36A files created."
echo "Next: run SQL in Supabase:"
echo "supabase/migrations/011_qr_dashboard_bulk_foundation.sql"
