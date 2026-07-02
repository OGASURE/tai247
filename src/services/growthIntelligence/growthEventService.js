const crypto = require('crypto');
const logger = require('../../utils/logger');
const { supabase } = require('../../config/database');
const { getGrowthSettings } = require('./growthConfig');

function pick(...values) {
  return values.find(v => v !== undefined && v !== null && String(v).trim() !== '');
}

function hash(value = '', length = 40) {
  return crypto.createHash('sha256').update(String(value || '')).digest('hex').slice(0, Number(length || 40));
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

  const occurredAt = event.timestamp || new Date().toISOString();
  const ua = scan.userAgent || req.userAgent || '';

  const visitorHash = scan.ipHash || hash(`${ua}:${scan.referer || ''}`, hashing.visitorHashLength);
  const campaign = pick(query.utm_campaign, input.campaignName, meta.campaignName, input.title, qr.title);
  const source = pick(query.utm_source, meta.source, input.source, input.purpose, qr.qr_type, defaults.defaultSource);
  const medium = pick(query.utm_medium, meta.medium, defaults.defaultMedium);
  const content = pick(query.utm_content, meta.content, input.designMode);
  const term = pick(query.utm_term, meta.term);

  return {
    event_type: 'qr.scan',
    occurred_at: occurredAt,

    channel: pick(scan.channel, meta.channel, input.channel, defaults.defaultChannel),
    entry_point: pick(req.path, qr.payload),
    source,
    medium,
    campaign,
    content,
    term,

    product: pick(input.product, meta.product, defaults.defaultProduct),
    service: pick(input.purpose, qr.qr_type, defaults.defaultService),

    visitor_hash: visitorHash,
    session_id: hash(`${visitorHash}:${new Date(occurredAt).toISOString().slice(0, 10)}:${source}:${campaign || ''}`, hashing.sessionHashLength),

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
  const row = await buildGrowthEventFromQrScan(event);
  return recordGrowthEvent(row);
}

module.exports = {
  buildGrowthEventFromQrScan,
  recordGrowthEvent,
  handleQrScanGrowthEvent
};
