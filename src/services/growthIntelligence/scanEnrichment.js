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
