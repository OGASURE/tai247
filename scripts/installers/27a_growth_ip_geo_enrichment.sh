#!/usr/bin/env bash
set -euo pipefail

echo "🌍 27A_growth_ip_geo_enrichment"

mkdir -p backups supabase/migrations src/services/growthIntelligence

cp src/services/qrEngine/qrRegistry.js "backups/qrRegistry.before-ip-geo.$(date +%Y%m%d_%H%M%S).js"
cp src/services/growthIntelligence/growthEventService.js "backups/growthEventService.before-ip-geo.$(date +%Y%m%d_%H%M%S).js"

cat > supabase/migrations/007_growth_ip_geo.sql <<'SQL'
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
SQL

cat > src/services/growthIntelligence/ipGeoService.js <<'EOF'
const logger = require('../../utils/logger');
const { supabase } = require('../../config/database');

function isPrivateIp(ip = '') {
  const v = String(ip || '').replace(/^::ffff:/, '').trim();
  return (
    !v ||
    v === '127.0.0.1' ||
    v === '::1' ||
    v.startsWith('10.') ||
    v.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(v)
  );
}

function normalizeGeo(provider, raw = {}) {
  if (!raw) return null;

  if (provider === 'ipwhois') {
    if (raw.success === false) return null;
    return {
      provider,
      country: raw.country || null,
      region: raw.region || null,
      city: raw.city || null,
      timezone: raw.timezone?.id || raw.timezone || null,
      latitude: raw.latitude ?? raw.lat ?? null,
      longitude: raw.longitude ?? raw.lon ?? null,
      isp: raw.connection?.isp || raw.isp || null,
      org: raw.connection?.org || raw.org || null,
      raw
    };
  }

  return null;
}

async function fetchIpGeo(ip, settings = {}) {
  const provider = settings.provider || 'ipwhois';
  const timeoutMs = Number(settings.timeoutMs || 2500);

  if (provider !== 'ipwhois') {
    return { success: false, reason: 'unsupported_provider' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'TAI-Growth-Intelligence/1.0'
      }
    });

    const raw = await res.json();
    const geo = normalizeGeo(provider, raw);

    if (!geo) return { success: false, reason: raw?.message || 'no_geo' };
    return { success: true, geo };
  } catch (error) {
    return { success: false, reason: error.message };
  } finally {
    clearTimeout(timer);
  }
}

async function getCachedGeo(ipHash) {
  if (!ipHash) return null;

  const { data, error } = await supabase
    .from('geo_ip_cache')
    .select('*')
    .eq('ip_hash', ipHash)
    .gt('expires_at', new Date().toISOString())
    .maybeSingle();

  if (error) {
    logger.warn({ error: error.message }, 'Geo cache lookup failed');
    return null;
  }

  return data || null;
}

async function saveGeoCache(ipHash, geo = {}, settings = {}) {
  if (!ipHash || !geo?.provider) return;

  const cacheDays = Number(settings.cacheDays || 30);
  const expiresAt = new Date(Date.now() + cacheDays * 86400000).toISOString();

  const row = {
    ip_hash: ipHash,
    provider: geo.provider,
    country: geo.country,
    region: geo.region,
    city: geo.city,
    timezone: geo.timezone,
    latitude: geo.latitude,
    longitude: geo.longitude,
    isp: geo.isp,
    org: geo.org,
    raw: settings.storeRaw ? (geo.raw || {}) : {},
    updated_at: new Date().toISOString(),
    expires_at: expiresAt
  };

  const { error } = await supabase
    .from('geo_ip_cache')
    .upsert(row, { onConflict: 'ip_hash' });

  if (error) {
    logger.warn({ error: error.message }, 'Geo cache save failed');
  }
}

async function enrichGeoFromIp({ ip, ipHash, settings = {} } = {}) {
  if (!settings.enabled) return null;
  if (!ip || !ipHash) return null;
  if (settings.skipPrivateIps !== false && isPrivateIp(ip)) return null;

  const cached = await getCachedGeo(ipHash);
  if (cached) {
    return {
      provider: cached.provider,
      country: cached.country,
      region: cached.region,
      city: cached.city,
      timezone: cached.timezone,
      latitude: cached.latitude,
      longitude: cached.longitude,
      isp: cached.isp,
      org: cached.org
    };
  }

  const fetched = await fetchIpGeo(ip, settings);
  if (!fetched.success) {
    logger.warn({ reason: fetched.reason, provider: settings.provider }, 'IP geo fetch failed');
    return null;
  }

  await saveGeoCache(ipHash, fetched.geo, settings);
  return fetched.geo;
}

module.exports = {
  enrichGeoFromIp,
  fetchIpGeo,
  isPrivateIp
};
EOF

python3 <<'PY'
from pathlib import Path

p = Path("src/services/qrEngine/qrRegistry.js")
s = p.read_text()

if "function clientIp" not in s:
    s = s.replace(
"""function ipHash(ip = '') {
  return crypto.createHash('sha256').update(String(ip || '')).digest('hex').slice(0, 32);
}
""",
"""function ipHash(ip = '') {
  return crypto.createHash('sha256').update(String(ip || '')).digest('hex').slice(0, 32);
}

function clientIp(req = {}) {
  const forwarded = String(req?.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
  return forwarded || req?.ip || req?.connection?.remoteAddress || '';
}
"""
    )

s = s.replace(
"""  const scanInput = {
    qrCodeId: qr.id,
    code: qr.code,
    userAgent: req?.headers?.['user-agent'] || null,
    ipHash: ipHash(req?.ip || req?.connection?.remoteAddress || ''),
""",
"""  const rawIp = clientIp(req);

  const scanInput = {
    qrCodeId: qr.id,
    code: qr.code,
    userAgent: req?.headers?.['user-agent'] || null,
    ipAddress: rawIp,
    ipHash: ipHash(rawIp),
"""
)

p.write_text(s)
print("✅ qrRegistry now passes raw IP transiently for geo enrichment")
PY

python3 <<'PY'
from pathlib import Path

p = Path("src/services/growthIntelligence/growthEventService.js")
s = p.read_text()

if "ipGeoService" not in s:
    s = s.replace(
        "const { enrichScanEvent } = require('./scanEnrichment');",
        "const { enrichScanEvent } = require('./scanEnrichment');\nconst { enrichGeoFromIp } = require('./ipGeoService');"
    )

s = s.replace(
"""  const query = scan.metadata?.query || {};
  const occurredAt = event.timestamp || new Date().toISOString();
""",
"""  const query = scan.metadata?.query || {};

  const geo = await enrichGeoFromIp({
    ip: scan.ipAddress,
    ipHash: scan.ipHash,
    settings: settings.geo || {}
  });

  if (geo) {
    scan.metadata = {
      ...(scan.metadata || {}),
      geo
    };
  }

  const occurredAt = event.timestamp || new Date().toISOString();
"""
)

s = s.replace(
"""      timezone: enrichment.timezone,
""",
"""      timezone: enrichment.timezone,
      latitude: geo?.latitude || null,
      longitude: geo?.longitude || null,
      isp: geo?.isp || null,
      org: geo?.org || null,
      geo_provider: geo?.provider || null,
"""
)

s = s.replace(
"""        enrichment
""",
"""        enrichment,
        geoProvider: geo?.provider || null
"""
)

p.write_text(s)
print("✅ growth events now enrich IP geo before insert")
PY

node -c src/services/growthIntelligence/ipGeoService.js
node -c src/services/growthIntelligence/growthEventService.js
node -c src/services/qrEngine/qrRegistry.js

node - <<'NODE'
const { fetchIpGeo } = require('./src/services/growthIntelligence/ipGeoService');

(async () => {
  const r = await fetchIpGeo('8.8.8.8', { provider: 'ipwhois', timeoutMs: 3000 });
  console.log(JSON.stringify(r, null, 2));
})();
NODE

echo "✅ Module 27A passed."
