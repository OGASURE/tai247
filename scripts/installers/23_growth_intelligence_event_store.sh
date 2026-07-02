#!/usr/bin/env bash
set -euo pipefail

echo "🧠 23_growth_intelligence_event_store"

mkdir -p backups supabase/migrations src/services/growthIntelligence
cp src/services/qrEngine/events/index.js "backups/qrEventsIndex.before-growth-intel.$(date +%Y%m%d_%H%M%S).js"

cat > supabase/migrations/004_growth_intelligence.sql <<'SQL'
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
SQL

cat > src/services/growthIntelligence/growthEventService.js <<'EOF'
const crypto = require('crypto');
const logger = require('../../utils/logger');
const { supabase } = require('../../config/database');

function pick(...values) {
  return values.find(v => v !== undefined && v !== null && String(v).trim() !== '');
}

function hash(value = '') {
  return crypto.createHash('sha256').update(String(value || '')).digest('hex').slice(0, 40);
}

function detectDevice(userAgent = '') {
  const ua = String(userAgent || '').toLowerCase();
  if (!ua) return 'Unknown';
  if (ua.includes('ipad') || ua.includes('tablet')) return 'Tablet';
  if (ua.includes('mobile') || ua.includes('android') || ua.includes('iphone')) return 'Mobile';
  return 'Desktop';
}

function detectOS(userAgent = '') {
  const ua = String(userAgent || '').toLowerCase();
  if (!ua) return 'Unknown';
  if (ua.includes('android')) return 'Android';
  if (ua.includes('iphone') || ua.includes('ipad')) return 'iOS';
  if (ua.includes('windows')) return 'Windows';
  if (ua.includes('mac os') || ua.includes('macintosh')) return 'macOS';
  if (ua.includes('linux')) return 'Linux';
  return 'Other';
}

function detectBrowser(userAgent = '') {
  const ua = String(userAgent || '').toLowerCase();
  if (!ua) return 'Unknown';
  if (ua.includes('edg/')) return 'Edge';
  if (ua.includes('opr/') || ua.includes('opera')) return 'Opera';
  if (ua.includes('chrome/') && !ua.includes('edg/')) return 'Chrome';
  if (ua.includes('safari/') && !ua.includes('chrome/')) return 'Safari';
  if (ua.includes('firefox/')) return 'Firefox';
  return 'Other';
}

function timeParts(date = new Date()) {
  const d = new Date(date);
  const day = d.toISOString().slice(0, 10);
  const month = d.toISOString().slice(0, 7);
  return {
    hour_utc: d.getUTCHours(),
    day_of_week: d.getUTCDay(),
    day,
    week: `${d.getUTCFullYear()}-W${String(Math.ceil((((d - new Date(Date.UTC(d.getUTCFullYear(),0,1))) / 86400000) + 1) / 7)).padStart(2, '0')}`,
    month,
    year: d.getUTCFullYear()
  };
}

function buildGrowthEventFromQrScan(event = {}) {
  const qr = event.qr || {};
  const scan = event.scan || {};
  const req = event.request || {};
  const input = qr.metadata?.original_input || {};
  const meta = input.metadata || {};
  const query = scan.metadata?.query || {};

  const occurredAt = event.timestamp || new Date().toISOString();
  const ua = scan.userAgent || req.userAgent || '';

  const visitorHash = scan.ipHash || hash(`${ua}:${scan.referer || ''}`);
  const campaign = pick(query.utm_campaign, input.campaignName, meta.campaignName, input.title, qr.title);
  const source = pick(query.utm_source, meta.source, input.source, input.purpose, qr.qr_type, 'qr');
  const medium = pick(query.utm_medium, meta.medium, 'qr');
  const content = pick(query.utm_content, meta.content, input.designMode);
  const term = pick(query.utm_term, meta.term);

  return {
    event_type: 'qr.scan',
    occurred_at: occurredAt,

    channel: pick(scan.channel, meta.channel, input.channel, 'qr'),
    entry_point: pick(req.path, qr.payload),
    source,
    medium,
    campaign,
    content,
    term,

    product: pick(input.product, meta.product, 'qr'),
    service: pick(input.purpose, qr.qr_type, 'qr'),

    visitor_hash: visitorHash,
    session_id: hash(`${visitorHash}:${new Date(occurredAt).toISOString().slice(0, 10)}:${source}:${campaign || ''}`),

    device: detectDevice(ua),
    os: detectOS(ua),
    browser: detectBrowser(ua),
    user_agent: ua || null,
    referer: scan.referer || req.referer || null,

    country: pick(scan.metadata?.geo?.country, query.country),
    region: pick(scan.metadata?.geo?.region, query.region, query.state),
    city: pick(scan.metadata?.geo?.city, query.city),
    timezone: pick(scan.metadata?.geo?.timezone),

    qr_code_id: qr.id || null,
    qr_code: qr.code || scan.code || null,

    ...timeParts(occurredAt),

    metadata: {
      qrTitle: qr.title,
      destinationUrl: qr.destination_url,
      payload: qr.payload,
      query,
      originalInput: input
    }
  };
}

async function recordGrowthEvent(row = {}) {
  const { data, error } = await supabase
    .from('growth_events')
    .insert(row)
    .select('id')
    .maybeSingle();

  if (error) {
    logger.warn({ error: error.message, eventType: row.event_type }, 'Growth event insert failed');
    return { success: false, error: error.message };
  }

  return { success: true, id: data?.id };
}

async function handleQrScanGrowthEvent(event = {}) {
  if (event.type !== 'qr.scan') return { ignored: true };
  const row = buildGrowthEventFromQrScan(event);
  return recordGrowthEvent(row);
}

module.exports = {
  buildGrowthEventFromQrScan,
  recordGrowthEvent,
  handleQrScanGrowthEvent
};
EOF

python3 <<'PY'
from pathlib import Path

p = Path("src/services/qrEngine/events/index.js")
s = p.read_text()

if "handleQrScanGrowthEvent" not in s:
    s = s.replace(
        "const { handleScanAlert } = require('./alertSubscriber');",
        "const { handleScanAlert } = require('./alertSubscriber');\nconst { handleQrScanGrowthEvent } = require('../../growthIntelligence/growthEventService');"
    )

    s = s.replace(
        "subscribeScanEvent('whatsapp-alerts', handleScanAlert);\n}",
        "subscribeScanEvent('whatsapp-alerts', handleScanAlert);\n}\n\nif (!getScanSubscribers().includes('growth-intelligence')) {\n  subscribeScanEvent('growth-intelligence', handleQrScanGrowthEvent);\n}"
    )

p.write_text(s)
print("✅ Growth Intelligence subscriber wired")
PY

node -c src/services/growthIntelligence/growthEventService.js
node -c src/services/qrEngine/events/index.js

echo "=== Migration note ==="
echo "Run this SQL in Supabase if not already applied:"
echo "supabase/migrations/004_growth_intelligence.sql"

node - <<'NODE'
const { buildGrowthEventFromQrScan } = require('./src/services/growthIntelligence/growthEventService');

const row = buildGrowthEventFromQrScan({
  type: 'qr.scan',
  timestamp: new Date().toISOString(),
  qr: {
    id: '00000000-0000-0000-0000-000000000000',
    code: 'QR-TEST',
    title: 'CV Launch Flyer',
    qr_type: 'sales_tracking',
    payload: 'https://tai247.com/q/QR-TEST',
    destination_url: 'https://wa.me/2348023862081',
    metadata: {
      original_input: {
        purpose: 'cv',
        campaignName: 'CV July Launch',
        metadata: {
          source: 'flyer_lagos',
          medium: 'offline',
          content: 'shop_front'
        }
      }
    }
  },
  scan: {
    code: 'QR-TEST',
    channel: 'whatsapp',
    ipHash: 'abc123',
    userAgent: 'Mozilla/5.0 (Linux; Android 12) Chrome/120 Mobile',
    referer: 'android-app://com.google.android.googlequicksearchbox/',
    metadata: { query: { utm_source: 'flyer_lagos' } }
  },
  request: { path: '/q/QR-TEST' }
});

console.log(JSON.stringify(row, null, 2));
NODE

echo "✅ Module 23 passed."
