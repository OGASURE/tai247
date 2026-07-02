const logger = require('../../utils/logger');
const { supabase } = require('../../config/database');

const FALLBACK = {
  defaults: {
    unknownLabel: 'Unknown',
    defaultChannel: 'qr',
    defaultSource: 'qr',
    defaultMedium: 'qr',
    defaultProduct: 'qr',
    defaultService: 'qr',
    defaultCurrency: 'NGN'
  },
  hashing: {
    visitorHashLength: 40,
    sessionHashLength: 40
  },
  session: {
    mode: 'daily_source_campaign',
    timezone: 'UTC'
  },
  geo: {
    enabled: false,
    provider: null,
    storeCity: true,
    storeRegion: true,
    storeCountry: true
  },
  attribution: {
    utmPriority: true,
    captureReferer: true,
    captureEntryPoint: true
  }
};

let cache = null;
let cacheAt = 0;
const CACHE_MS = Number(process.env.GROWTH_SETTINGS_CACHE_MS || 60000);

function mergeSettings(rows = []) {
  const merged = JSON.parse(JSON.stringify(FALLBACK));
  for (const row of rows || []) {
    if (!row?.key || typeof row.value !== 'object') continue;
    merged[row.key] = {
      ...(merged[row.key] || {}),
      ...row.value
    };
  }
  return merged;
}

async function getGrowthSettings({ force = false } = {}) {
  const now = Date.now();
  if (!force && cache && now - cacheAt < CACHE_MS) return cache;

  const { data, error } = await supabase
    .from('growth_settings')
    .select('key,value');

  if (error) {
    logger.warn({ error: error.message }, 'Growth settings load failed; using fallback');
    cache = FALLBACK;
    cacheAt = now;
    return cache;
  }

  cache = mergeSettings(data);
  cacheAt = now;
  return cache;
}

module.exports = {
  FALLBACK,
  getGrowthSettings
};
