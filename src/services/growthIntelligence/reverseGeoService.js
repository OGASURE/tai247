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
