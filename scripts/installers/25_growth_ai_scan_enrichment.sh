#!/usr/bin/env bash
set -euo pipefail

echo "🧠 25_growth_ai_scan_enrichment"

mkdir -p backups supabase/migrations src/services/growthIntelligence

cp src/services/growthIntelligence/growthEventService.js "backups/growthEventService.before-ai-enrichment.$(date +%Y%m%d_%H%M%S).js"
cp src/services/qrEngine/events/alertSubscriber.js "backups/alertSubscriber.before-ai-enrichment.$(date +%Y%m%d_%H%M%S).js"

cat > supabase/migrations/006_ai_insight_queue.sql <<'SQL'
create table if not exists ai_insight_queue (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references growth_events(id) on delete set null,
  event_type text not null,
  priority int not null default 5,
  status text not null default 'pending',
  insight_type text not null default 'marketing_scan',
  payload jsonb not null default '{}'::jsonb,
  result jsonb,
  error text,
  run_after timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_ai_insight_queue_status on ai_insight_queue(status, run_after, priority);
create index if not exists idx_ai_insight_queue_event on ai_insight_queue(event_id);
SQL

cat > src/services/growthIntelligence/scanEnrichment.js <<'EOF'
function pick(...values) {
  return values.find(v => v !== undefined && v !== null && String(v).trim() !== '');
}

function detectDevice(userAgent = '', unknown = 'Unknown') {
  const ua = String(userAgent || '').toLowerCase();
  if (!ua) return unknown;
  if (ua.includes('ipad') || ua.includes('tablet')) return 'Tablet';
  if (ua.includes('mobile') || ua.includes('android') || ua.includes('iphone')) return 'Mobile';
  return 'Desktop';
}

function detectOS(userAgent = '', unknown = 'Unknown') {
  const ua = String(userAgent || '').toLowerCase();
  if (!ua) return unknown;
  if (ua.includes('android')) return 'Android';
  if (ua.includes('iphone') || ua.includes('ipad')) return 'iOS';
  if (ua.includes('windows')) return 'Windows';
  if (ua.includes('mac os') || ua.includes('macintosh')) return 'macOS';
  if (ua.includes('linux')) return 'Linux';
  return 'Other';
}

function detectBrowser(userAgent = '', unknown = 'Unknown') {
  const ua = String(userAgent || '').toLowerCase();
  if (!ua) return unknown;
  if (ua.includes('edg/')) return 'Edge';
  if (ua.includes('opr/') || ua.includes('opera')) return 'Opera';
  if (ua.includes('chrome/') && !ua.includes('edg/')) return 'Chrome';
  if (ua.includes('safari/') && !ua.includes('chrome/')) return 'Safari';
  if (ua.includes('firefox/')) return 'Firefox';
  return 'Other';
}

function timeParts(value = new Date()) {
  const d = new Date(value);
  const day = d.toISOString().slice(0, 10);
  const month = d.toISOString().slice(0, 7);
  return {
    hourUtc: d.getUTCHours(),
    dayOfWeek: d.getUTCDay(),
    day,
    week: `${d.getUTCFullYear()}-W${String(Math.ceil((((d - new Date(Date.UTC(d.getUTCFullYear(), 0, 1))) / 86400000) + 1) / 7)).padStart(2, '0')}`,
    month,
    year: d.getUTCFullYear()
  };
}

function enrichScanEvent(event = {}, settings = {}) {
  const defaults = settings.defaults || {};
  const unknown = defaults.unknownLabel || 'Unknown';

  const qr = event.qr || {};
  const scan = event.scan || {};
  const req = event.request || {};
  const input = qr.metadata?.original_input || {};
  const meta = input.metadata || {};
  const query = scan.metadata?.query || {};
  const ua = scan.userAgent || req.userAgent || '';
  const occurredAt = event.timestamp || new Date().toISOString();

  return {
    occurredAt,
    device: detectDevice(ua, unknown),
    os: detectOS(ua, unknown),
    browser: detectBrowser(ua, unknown),
    time: timeParts(occurredAt),

    source: pick(query.utm_source, meta.source, input.source, input.purpose, qr.qr_type, defaults.defaultSource),
    medium: pick(query.utm_medium, meta.medium, defaults.defaultMedium),
    campaign: pick(query.utm_campaign, input.campaignName, meta.campaignName, input.title, qr.title),
    content: pick(query.utm_content, meta.content, input.designMode),
    term: pick(query.utm_term, meta.term),

    country: pick(scan.metadata?.geo?.country, query.country),
    region: pick(scan.metadata?.geo?.region, query.region, query.state),
    city: pick(scan.metadata?.geo?.city, query.city),
    timezone: pick(scan.metadata?.geo?.timezone),

    channel: pick(scan.channel, meta.channel, input.channel, defaults.defaultChannel),
    product: pick(input.product, meta.product, defaults.defaultProduct),
    service: pick(input.purpose, qr.qr_type, defaults.defaultService),
    referer: scan.referer || req.referer || null,
    userAgent: ua || null
  };
}

module.exports = {
  enrichScanEvent,
  detectDevice,
  detectOS,
  detectBrowser,
  timeParts
};
EOF

python3 <<'PY'
from pathlib import Path

p = Path("src/services/growthIntelligence/growthEventService.js")
s = p.read_text()

s = s.replace("const crypto = require('crypto');\n", "const crypto = require('crypto');\n")
if "scanEnrichment" not in s:
    s = s.replace(
        "const { getGrowthSettings } = require('./growthConfig');",
        "const { getGrowthSettings } = require('./growthConfig');\nconst { enrichScanEvent } = require('./scanEnrichment');"
    )

start = s.find("function detectDevice(")
end = s.find("function timeParts(", start)
if start != -1 and end != -1:
    s = s[:start] + s[end:]

s = s.replace(
"""  const campaign = pick(query.utm_campaign, input.campaignName, meta.campaignName, input.title, qr.title);
  const source = pick(query.utm_source, meta.source, input.source, input.purpose, qr.qr_type, defaults.defaultSource);
  const medium = pick(query.utm_medium, meta.medium, defaults.defaultMedium);
  const content = pick(query.utm_content, meta.content, input.designMode);
  const term = pick(query.utm_term, meta.term);
""",
"""  const enrichment = enrichScanEvent(event, settings);
  const campaign = enrichment.campaign;
  const source = enrichment.source;
  const medium = enrichment.medium;
  const content = enrichment.content;
  const term = enrichment.term;
"""
)

s = s.replace("    channel: pick(scan.channel, meta.channel, input.channel, defaults.defaultChannel),", "    channel: enrichment.channel,")
s = s.replace("    product: pick(input.product, meta.product, defaults.defaultProduct),", "    product: enrichment.product,")
s = s.replace("    service: pick(input.purpose, qr.qr_type, defaults.defaultService),", "    service: enrichment.service,")
s = s.replace("    device: detectDevice(ua),", "    device: enrichment.device,")
s = s.replace("    os: detectOS(ua),", "    os: enrichment.os,")
s = s.replace("    browser: detectBrowser(ua),", "    browser: enrichment.browser,")
s = s.replace("    referer: scan.referer || req.referer || null,", "    referer: enrichment.referer,")
s = s.replace("    country: pick(scan.metadata?.geo?.country, query.country),", "    country: enrichment.country,")
s = s.replace("    region: pick(scan.metadata?.geo?.region, query.region, query.state),", "    region: enrichment.region,")
s = s.replace("    city: pick(scan.metadata?.geo?.city, query.city),", "    city: enrichment.city,")
s = s.replace("    timezone: pick(scan.metadata?.geo?.timezone),", "    timezone: enrichment.timezone,")
s = s.replace("      ...timeParts(occurredAt),", """      hour_utc: enrichment.time.hourUtc,
      day_of_week: enrichment.time.dayOfWeek,
      day: enrichment.time.day,
      week: enrichment.time.week,
      month: enrichment.time.month,
      year: enrichment.time.year,""")

s = s.replace(
"""      originalInput: input
    }
  };
}
""",
"""      originalInput: input,
      enrichment
    }
  };
}
"""
)

s = s.replace(
"""  return { success: true, id: data?.id };
}
""",
"""  return { success: true, id: data?.id };
}

async function queueAiInsight({ eventId = null, row = {}, priority = 5 } = {}) {
  const payload = {
    summary: {
      eventType: row.event_type,
      qrCode: row.qr_code,
      source: row.source,
      medium: row.medium,
      campaign: row.campaign,
      content: row.content,
      product: row.product,
      service: row.service,
      device: row.device,
      os: row.os,
      browser: row.browser,
      country: row.country,
      region: row.region,
      city: row.city,
      day: row.day,
      hourUtc: row.hour_utc
    },
    metadata: row.metadata || {}
  };

  const { error } = await supabase
    .from('ai_insight_queue')
    .insert({
      event_id: eventId,
      event_type: row.event_type,
      priority,
      insight_type: 'marketing_scan',
      payload
    });

  if (error) {
    logger.warn({ error: error.message, eventType: row.event_type }, 'AI insight queue insert failed');
    return { queued: false, error: error.message };
  }

  return { queued: true };
}
"""
)

s = s.replace(
"""  const row = await buildGrowthEventFromQrScan(event);
  return recordGrowthEvent(row);
}
""",
"""  const row = await buildGrowthEventFromQrScan(event);
  const recorded = await recordGrowthEvent(row);
  if (recorded.success) {
    const ai = await queueAiInsight({ eventId: recorded.id, row });
    return { ...recorded, ai };
  }
  return recorded;
}
"""
)

s = s.replace(
"""  recordGrowthEvent,
  handleQrScanGrowthEvent
""",
"""  recordGrowthEvent,
  queueAiInsight,
  handleQrScanGrowthEvent
"""
)

p.write_text(s)
print("✅ growth event service now enriches scans and queues AI insights")
PY

python3 <<'PY'
from pathlib import Path

p = Path("src/services/qrEngine/events/alertSubscriber.js")
s = p.read_text()

if "scanEnrichment" not in s:
    s = s.replace(
        "const { safeSendMessage } = require('../../../utils/messageHelpers');",
        "const { safeSendMessage } = require('../../../utils/messageHelpers');\nconst { enrichScanEvent } = require('../../growthIntelligence/scanEnrichment');\nconst { getGrowthSettings } = require('../../growthIntelligence/growthConfig');"
    )

start = s.find("function detectDevice(")
end = s.find("function renderAlert(", start)
if start != -1 and end != -1:
    s = s[:start] + s[end:]

s = s.replace(
"function renderAlert(event, meta) {",
"async function renderAlert(event, meta) {\n  const settings = await getGrowthSettings();\n  const enrichment = enrichScanEvent(event, settings);"
)

s = s.replace("  const ua = scan.userAgent || event.request?.userAgent || '';\n\n", "")

s = s.replace(".replaceAll('{{device}}', detectDevice(ua))\n        .replaceAll('{{browser}}', detectBrowser(ua));",
""".replaceAll('{{device}}', enrichment.device)
        .replaceAll('{{os}}', enrichment.os)
        .replaceAll('{{browser}}', enrichment.browser)
        .replaceAll('{{city}}', enrichment.city || '')
        .replaceAll('{{source}}', enrichment.source || '')
        .replaceAll('{{campaign}}', enrichment.campaign || '');""")

s = s.replace("      `Device: ${detectDevice(ua)} / ${detectOS(ua)} / ${detectBrowser(ua)}`,", "      `Device: ${enrichment.device} / ${enrichment.os} / ${enrichment.browser}`,")
s = s.replace("      `Referrer: ${scan.referer || 'Direct'}`,", "      `Source: ${enrichment.source || '-'} / ${enrichment.medium || '-'} / ${enrichment.campaign || '-'}`,\n      `Location: ${[enrichment.city, enrichment.region, enrichment.country].filter(Boolean).join(', ') || 'Unknown'}`,\n      `Referrer: ${enrichment.referer || 'Direct'}`,")
s = s.replace("      `Channel: ${scan.channel || 'unknown'}`,", "      `Channel: ${enrichment.channel || 'unknown'}`,\n      `Time bucket: ${enrichment.time.day} ${String(enrichment.time.hourUtc).padStart(2, '0')}:00 UTC`,")

s = s.replace("    const message = renderAlert(event, meta);", "    const message = await renderAlert(event, meta);")

p.write_text(s)
print("✅ alert messages now use shared scan enrichment")
PY

node -c src/services/growthIntelligence/scanEnrichment.js
node -c src/services/growthIntelligence/growthEventService.js
node -c src/services/qrEngine/events/alertSubscriber.js

echo "✅ Module 25 passed."
