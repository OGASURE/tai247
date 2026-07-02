alter table growth_events add column if not exists latitude numeric(10,7);
alter table growth_events add column if not exists longitude numeric(10,7);
alter table growth_events add column if not exists isp text;
alter table growth_events add column if not exists org text;
alter table growth_events add column if not exists geo_provider text;

create table if not exists geo_ip_cache (
  ip_hash text primary key,
  provider text not null,
  country text,
  region text,
  city text,
  timezone text,
  latitude numeric(10,7),
  longitude numeric(10,7),
  isp text,
  org text,
  raw jsonb default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days')
);

create index if not exists idx_geo_ip_cache_expires on geo_ip_cache(expires_at);

update growth_settings
set value = value || '{
  "enabled": true,
  "provider": "ipwhois",
  "cacheDays": 30,
  "timeoutMs": 2500,
  "storeRaw": false,
  "skipPrivateIps": true
}'::jsonb,
updated_at = now()
where key = 'geo';
