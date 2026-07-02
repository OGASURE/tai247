#!/usr/bin/env bash
set -euo pipefail

echo "🧠 24_growth_intelligence_config"

mkdir -p backups supabase/migrations src/services/growthIntelligence

cp src/services/growthIntelligence/growthEventService.js \
  "backups/growthEventService.before-config.$(date +%Y%m%d_%H%M%S).js"

cat > supabase/migrations/005_growth_settings.sql <<'SQL'
create table if not exists growth_settings (
  key text primary key,
  value jsonb not null,
  description text,
  updated_at timestamptz not null default now()
);

insert into growth_settings (key, value, description)
values
('defaults', '{
  "unknownLabel": "Unknown",
  "defaultChannel": "qr",
  "defaultSource": "qr",
  "defaultMedium": "qr",
  "defaultProduct": "qr",
  "defaultService": "qr",
  "defaultCurrency": "NGN"
}'::jsonb, 'Default labels and fallback values for Growth Intelligence'),

('hashing', '{
  "visitorHashLength": 40,
  "sessionHashLength": 40
}'::jsonb, 'Hash length controls'),

('session', '{
  "mode": "daily_source_campaign",
  "timezone": "UTC"
}'::jsonb, 'Session grouping rules'),

('geo', '{
  "enabled": false,
  "provider": null,
  "storeCity": true,
  "storeRegion": true,
  "storeCountry": true
}'::jsonb, 'Location enrichment settings'),

('attribution', '{
  "utmPriority": true,
  "captureReferer": true,
  "captureEntryPoint": true
}'::jsonb, 'Attribution rules')
on conflict (key) do nothing;
SQL

cat > src/services/growthIntelligence/growthConfig.js <<'EOF'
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
EOF

python3 <<'PY'
from pathlib import Path

p = Path("src/services/growthIntelligence/growthEventService.js")
s = p.read_text()

if "getGrowthSettings" not in s:
    s = s.replace(
        "const { supabase } = require('../../config/database');",
        "const { supabase } = require('../../config/database');\nconst { getGrowthSettings } = require('./growthConfig');"
    )

# Replace hash helper to accept length
s = s.replace(
"""function hash(value = '') {
  return crypto.createHash('sha256').update(String(value || '')).digest('hex').slice(0, 40);
}
""",
"""function hash(value = '', length = 40) {
  return crypto.createHash('sha256').update(String(value || '')).digest('hex').slice(0, Number(length || 40));
}
"""
)

# Replace sync builder with config-driven async builder
s = s.replace(
"function buildGrowthEventFromQrScan(event = {}) {",
"async function buildGrowthEventFromQrScan(event = {}) {\n  const settings = await getGrowthSettings();\n  const defaults = settings.defaults || {};\n  const hashing = settings.hashing || {};"
)

s = s.replace(
"  if (!ua) return 'Unknown';",
"  if (!ua) return 'Unknown';"
)

s = s.replace(
"  const visitorHash = scan.ipHash || hash(`${ua}:${scan.referer || ''}`);",
"  const visitorHash = scan.ipHash || hash(`${ua}:${scan.referer || ''}`, hashing.visitorHashLength);"
)

s = s.replace(
"  const source = pick(query.utm_source, meta.source, input.source, input.purpose, qr.qr_type, 'qr');",
"  const source = pick(query.utm_source, meta.source, input.source, input.purpose, qr.qr_type, defaults.defaultSource);"
)

s = s.replace(
"  const medium = pick(query.utm_medium, meta.medium, 'qr');",
"  const medium = pick(query.utm_medium, meta.medium, defaults.defaultMedium);"
)

s = s.replace(
"    channel: pick(scan.channel, meta.channel, input.channel, 'qr'),",
"    channel: pick(scan.channel, meta.channel, input.channel, defaults.defaultChannel),"
)

s = s.replace(
"    product: pick(input.product, meta.product, 'qr'),",
"    product: pick(input.product, meta.product, defaults.defaultProduct),"
)

s = s.replace(
"    service: pick(input.purpose, qr.qr_type, 'qr'),",
"    service: pick(input.purpose, qr.qr_type, defaults.defaultService),"
)

s = s.replace(
"    session_id: hash(`${visitorHash}:${new Date(occurredAt).toISOString().slice(0, 10)}:${source}:${campaign || ''}`),",
"    session_id: hash(`${visitorHash}:${new Date(occurredAt).toISOString().slice(0, 10)}:${source}:${campaign || ''}`, hashing.sessionHashLength),"
)

s = s.replace(
"""  const row = buildGrowthEventFromQrScan(event);
  return recordGrowthEvent(row);
""",
"""  const row = await buildGrowthEventFromQrScan(event);
  return recordGrowthEvent(row);
"""
)

p.write_text(s)
print("✅ growthEventService moved to configurable defaults")
PY

node -c src/services/growthIntelligence/growthConfig.js
node -c src/services/growthIntelligence/growthEventService.js

node - <<'NODE'
const { getGrowthSettings } = require('./src/services/growthIntelligence/growthConfig');
const { buildGrowthEventFromQrScan } = require('./src/services/growthIntelligence/growthEventService');

(async () => {
  const settings = await getGrowthSettings({ force: true });
  console.log('SETTINGS:', JSON.stringify(settings.defaults, null, 2));

  const row = await buildGrowthEventFromQrScan({
    type: 'qr.scan',
    qr: { code: 'QR-CONFIG-TEST', metadata: {} },
    scan: { userAgent: 'Mozilla/5.0 Android Chrome/120 Mobile', metadata: { query: {} } },
    request: { path: '/q/QR-CONFIG-TEST' }
  });

  console.log('ROW:', JSON.stringify({
    channel: row.channel,
    source: row.source,
    medium: row.medium,
    product: row.product,
    service: row.service,
    visitorHashLength: row.visitor_hash.length,
    sessionHashLength: row.session_id.length
  }, null, 2));
})();
NODE

echo "✅ Module 24 passed."
