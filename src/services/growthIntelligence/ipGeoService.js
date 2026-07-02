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
