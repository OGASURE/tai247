alter table growth_events add column if not exists street_address text;
alter table growth_events add column if not exists street text;
alter table growth_events add column if not exists district text;
alter table growth_events add column if not exists postal_code text;
alter table growth_events add column if not exists landmark text;
alter table growth_events add column if not exists formatted_address text;
alter table growth_events add column if not exists location_accuracy text;
alter table growth_events add column if not exists reverse_geocode_provider text;

create table if not exists reverse_geo_cache (
  cache_key text primary key,
  provider text not null,
  latitude numeric(10,7),
  longitude numeric(10,7),
  street_address text,
  street text,
  district text,
  city text,
  region text,
  country text,
  postal_code text,
  landmark text,
  formatted_address text,
  location_accuracy text,
  raw jsonb default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '90 days')
);

create index if not exists idx_reverse_geo_cache_expires on reverse_geo_cache(expires_at);

update growth_settings
set value = jsonb_set(
  value,
  '{reverseGeocode}',
  '{
    "enabled": true,
    "provider": "nominatim",
    "cacheDays": 90,
    "timeoutMs": 3500,
    "coordinatePrecision": 4,
    "userAgent": "TAI-Growth-Intelligence/1.0 contact: support@tai247.com",
    "referer": "https://tai247.com",
    "storeRaw": false,
    "attribution": "© OpenStreetMap contributors",
    "locationAccuracy": "ip_approx_reverse"
  }'::jsonb,
  true
),
updated_at = now()
where key = 'geo';
