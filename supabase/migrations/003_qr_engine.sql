create table if not exists qr_codes (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  user_id uuid references profiles(id) on delete cascade,
  business_profile_id uuid references business_profiles(id) on delete set null,
  title text,
  qr_type text not null default 'url',
  destination_url text not null,
  payload text not null,
  status text not null default 'active',
  is_dynamic boolean not null default true,
  is_permanent boolean not null default false,
  expires_at timestamptz,
  scan_count integer not null default 0,
  last_scan_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists qr_scans (
  id uuid primary key default gen_random_uuid(),
  qr_code_id uuid references qr_codes(id) on delete cascade,
  code text not null,
  user_agent text,
  ip_hash text,
  referer text,
  channel text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_qr_codes_user_id on qr_codes(user_id);
create index if not exists idx_qr_codes_code on qr_codes(code);
create index if not exists idx_qr_scans_code on qr_scans(code);
create index if not exists idx_qr_scans_qr_code_id on qr_scans(qr_code_id);
