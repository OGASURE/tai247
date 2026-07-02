create table if not exists growth_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null,
  occurred_at timestamptz not null default now(),

  channel text,
  entry_point text,
  source text,
  medium text,
  campaign text,
  content text,
  term text,

  product text,
  service text,

  visitor_hash text,
  session_id text,

  device text,
  os text,
  browser text,
  user_agent text,
  referer text,

  country text,
  region text,
  city text,
  timezone text,

  qr_code_id uuid,
  qr_code text,

  converted boolean default false,
  conversion_type text,
  conversion_value numeric(12,2),
  currency text,

  hour_utc int,
  day_of_week int,
  day date,
  week text,
  month text,
  year int,

  metadata jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_growth_events_type_time on growth_events(event_type, occurred_at desc);
create index if not exists idx_growth_events_qr on growth_events(qr_code_id, occurred_at desc);
create index if not exists idx_growth_events_source on growth_events(source, campaign, occurred_at desc);
create index if not exists idx_growth_events_product on growth_events(product, service, occurred_at desc);
create index if not exists idx_growth_events_location on growth_events(country, region, city);
create index if not exists idx_growth_events_session on growth_events(session_id);
