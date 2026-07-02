#!/usr/bin/env bash
set -euo pipefail

echo "🗺️ 28_growth_reverse_geocoding"

mkdir -p backups supabase/migrations src/services/growthIntelligence

cp src/services/growthIntelligence/growthEventService.js \
  "backups/growthEventService.before-reverse-geocode.$(date +%Y%m%d_%H%M%S).js"

cat > supabase/migrations/008_growth_reverse_geocoding.sql <<'SQL'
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
SQL

cat > src/services/growthIntelligence/reverseGeoService.js <<'EOF'
const logger = require('../../utils/logger');
const { supabase } = require('../../config/database');

let lastNominatimRequestAt = 0;

function cacheKey(lat, lon, precision = 4) {
  return `${Number(lat).toFixed(Number(precision || 4))},${Number(lon).toFixed(Number(precision || 4))}`;
}

function normalizeNominatim(raw = {}, settings = {}) {
  const a = raw.address || {};

  const road = a.road || a.pedestrian || a.footway || a.path || null;
  const house = a.house_number || null;

  return {
    provider: 'nominatim',
    street_address: [house, road].filter(Boolean).join(' ') || road,
    street: road,
    district: a.suburb || a.city_district || a.neighbourhood || a.quarter || null,
    city: a.city || a.town || a.village || a.municipality || null,
    region: a.state || a.region || null,
    country: a.country || null,
    postal_code: a.postcode || null,
    landmark: raw.name || a.amenity || a.building || null,
    formatted_address: raw.display_name || null,
    location_accuracy: settings.locationAccuracy || 'ip_approx_reverse',
    raw
  };
}

async function getCachedReverseGeo(key) {
  const { data, error } = await supabase
    .from('reverse_geo_cache')
    .select('*')
    .eq('cache_key', key)
    .gt('expires_at', new Date().toISOString())
    .maybeSingle();

  if (error) {
    logger.warn({ error: error.message }, 'Reverse geo cache lookup failed');
    return null;
  }

  return data || null;
}

async function saveReverseGeoCache(key, lat, lon, geo = {}, settings = {}) {
  const cacheDays = Number(settings.cacheDays || 90);
  const expiresAt = new Date(Date.now() + cacheDays * 86400000).toISOString();

  const row = {
    cache_key: key,
    provider: geo.provider,
    latitude: lat,
    longitude: lon,
    street_address: geo.street_address,
    street: geo.street,
    district: geo.district,
    city: geo.city,
    region: geo.region,
    country: geo.country,
    postal_code: geo.postal_code,
    landmark: geo.landmark,
    formatted_address: geo.formatted_address,
    location_accuracy: geo.location_accuracy,
    raw: settings.storeRaw ? (geo.raw || {}) : {},
    updated_at: new Date().toISOString(),
    expires_at: expiresAt
  };

  const { error } = await supabase
    .from('reverse_geo_cache')
    .upsert(row, { onConflict: 'cache_key' });

  if (error) logger.warn({ error: error.message }, 'Reverse geo cache save failed');
}

async function waitForNominatimRateLimit() {
  const elapsed = Date.now() - lastNominatimRequestAt;
  if (elapsed < 1100) {
    await new Promise(resolve => setTimeout(resolve, 1100 - elapsed));
  }
  lastNominatimRequestAt = Date.now();
}

async function reverseGeocode({ latitude, longitude, settings = {} } = {}) {
  if (!settings.enabled) return null;
  if (!latitude || !longitude) return null;

  const provider = settings.provider || 'nominatim';
  if (provider !== 'nominatim') return null;

  const key = cacheKey(latitude, longitude, settings.coordinatePrecision);
  const cached = await getCachedReverseGeo(key);
  if (cached) return { ...cached, provider: cached.provider };

  await waitForNominatimRateLimit();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Number(settings.timeoutMs || 3500));

  try {
    const url = new URL('https://nominatim.openstreetmap.org/reverse');
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('lat', String(latitude));
    url.searchParams.set('lon', String(longitude));
    url.searchParams.set('zoom', '18');
    url.searchParams.set('addressdetails', '1');

    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': settings.userAgent || 'TAI-Growth-Intelligence/1.0',
        'Referer': settings.referer || 'https://tai247.com'
      }
    });

    if (!res.ok) {
      logger.warn({ status: res.status }, 'Reverse geocode HTTP failed');
      return null;
    }

    const raw = await res.json();
    const geo = normalizeNominatim(raw, settings);

    await saveReverseGeoCache(key, latitude, longitude, geo, settings);
    return geo;
  } catch (error) {
    logger.warn({ error: error.message }, 'Reverse geocode failed');
    return null;
  } finally {
    clearTimeout(timer);
  }
}

module.exports = {
  reverseGeocode,
  cacheKey,
  normalizeNominatim
};
EOF

python3 <<'PY'
from pathlib import Path

p = Path("src/services/growthIntelligence/growthEventService.js")
s = p.read_text()

if "reverseGeoService" not in s:
    s = s.replace(
        "const { enrichGeoFromIp } = require('./ipGeoService');",
        "const { enrichGeoFromIp } = require('./ipGeoService');\nconst { reverseGeocode } = require('./reverseGeoService');"
    )

old = """  const occurredAt = event.timestamp || new Date().toISOString();
"""

new = """  const reverseGeo = geo
    ? await reverseGeocode({
        latitude: geo.latitude,
        longitude: geo.longitude,
        settings: settings.geo?.reverseGeocode || {}
      })
    : null;

  const occurredAt = event.timestamp || new Date().toISOString();
"""

if old not in s:
    raise SystemExit("reverse geo insertion point not found")

s = s.replace(old, new, 1)

old2 = """    geo_provider: geo?.provider || null,

    qr_code_id:"""

new2 = """    geo_provider: geo?.provider || null,
    street_address: reverseGeo?.street_address || null,
    street: reverseGeo?.street || null,
    district: reverseGeo?.district || null,
    postal_code: reverseGeo?.postal_code || null,
    landmark: reverseGeo?.landmark || null,
    formatted_address: reverseGeo?.formatted_address || null,
    location_accuracy: reverseGeo?.location_accuracy || null,
    reverse_geocode_provider: reverseGeo?.provider || null,

    qr_code_id:"""

if old2 not in s:
    raise SystemExit("growth row reverse geo mapping point not found")

s = s.replace(old2, new2, 1)

s = s.replace(
    "        geoProvider: geo?.provider || null,",
    "        geoProvider: geo?.provider || null,\n        reverseGeoProvider: reverseGeo?.provider || null,\n        formattedAddress: reverseGeo?.formatted_address || null,\n        locationAccuracy: reverseGeo?.location_accuracy || null,"
)

p.write_text(s)
print("✅ growthEventService now wires reverse geocoding")
PY

node -c src/services/growthIntelligence/reverseGeoService.js
node -c src/services/growthIntelligence/growthEventService.js

echo "✅ Module 28 passed."
