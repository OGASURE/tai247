const crypto = require('crypto');
const logger = require('../../utils/logger');
const { supabase } = require('../../config/database');
const { getGrowthSettings } = require('./growthConfig');
const { enrichScanEvent } = require('./scanEnrichment');
const { enrichGeoFromIp } = require('./ipGeoService');
const { reverseGeocode } = require('./reverseGeoService');

function pick(...values) {
  return values.find(v => v !== undefined && v !== null && String(v).trim() !== '');
}

function hash(value = '', length = 40) {
  return crypto.createHash('sha256').update(String(value || '')).digest('hex').slice(0, Number(length || 40));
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

async function buildGrowthEventFromQrScan(event = {}) {
  const settings = await getGrowthSettings();
  const defaults = settings.defaults || {};
  const hashing = settings.hashing || {};
  const qr = event.qr || {};
  const scan = event.scan || {};
  const req = event.request || {};
  const input = qr.metadata?.original_input || {};
  const meta = input.metadata || {};
  const query = scan.metadata?.query || {};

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

  const reverseGeo = geo
    ? await reverseGeocode({
        latitude: geo.latitude,
        longitude: geo.longitude,
        settings: settings.geo?.reverseGeocode || {}
      })
    : null;

  const occurredAt = event.timestamp || new Date().toISOString();
  const ua = scan.userAgent || req.userAgent || '';

  const visitorHash = scan.ipHash || hash(`${ua}:${scan.referer || ''}`, hashing.visitorHashLength);
  const enrichment = enrichScanEvent(event, settings);
  const campaign = enrichment.campaign;
  const source = enrichment.source;
  const medium = enrichment.medium;
  const content = enrichment.content;
  const term = enrichment.term;

  return {
    event_type: 'qr.scan',
    occurred_at: occurredAt,

    channel: enrichment.channel,
    entry_point: pick(req.path, qr.payload),
    source,
    medium,
    campaign,
    content,
    term,

    product: enrichment.product,
    service: enrichment.service,

    visitor_hash: visitorHash,
    session_id: hash(`${visitorHash}:${new Date(occurredAt).toISOString().slice(0, 10)}:${source}:${campaign || ''}`, hashing.sessionHashLength),

    device: enrichment.device,
    os: enrichment.os,
    browser: enrichment.browser,
    user_agent: ua || null,
    referer: enrichment.referer,

    country: enrichment.country,
    region: enrichment.region,
    city: enrichment.city,
    timezone: enrichment.timezone,
    latitude: geo?.latitude || null,
    longitude: geo?.longitude || null,
    isp: geo?.isp || null,
    org: geo?.org || null,
    geo_provider: geo?.provider || null,
    street_address: reverseGeo?.street_address || null,
    street: reverseGeo?.street || null,
    district: reverseGeo?.district || null,
    postal_code: reverseGeo?.postal_code || null,
    landmark: reverseGeo?.landmark || null,
    formatted_address: reverseGeo?.formatted_address || null,
    location_accuracy: reverseGeo?.location_accuracy || null,
    reverse_geocode_provider: reverseGeo?.provider || null,

    qr_code_id: qr.id || null,
    qr_code: qr.code || scan.code || null,

    ...timeParts(occurredAt),

    metadata: {
      qrTitle: qr.title,
      destinationUrl: qr.destination_url,
      payload: qr.payload,
      query,
      originalInput: input,
      enrichment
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

async function handleQrScanGrowthEvent(event = {}) {
  if (event.type !== 'qr.scan') return { ignored: true };
  const row = await buildGrowthEventFromQrScan(event);
  const recorded = await recordGrowthEvent(row);
  if (recorded.success) {
    const ai = await queueAiInsight({ eventId: recorded.id, row });
    return { ...recorded, ai };
  }
  return recorded;
}

module.exports = {
  buildGrowthEventFromQrScan,
  recordGrowthEvent,
  queueAiInsight,
  handleQrScanGrowthEvent
};
