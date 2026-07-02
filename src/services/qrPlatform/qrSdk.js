const {
  createRegisteredQR,
  getQRCodeByCode,
  getUserQRCodes,
  updateQRCodeByCode
} = require('../qrEngine/qrRegistry');

const {
  createQrPngBuffer,
  createBrandedQrPngBuffer,
  buildQrPayload
} = require('../qrEngine/qrGenerator');

const { saveQrPng } = require('./qrAssets');
const { saveArtifact } = require('../artifactService');
const { getSettings } = require('./platformSettings');
const { supabase } = require('../../config/database');

function userIdOf(userOrId) {
  if (!userOrId) return null;
  if (typeof userOrId === 'string') return userOrId;
  return userOrId.id || userOrId.user_id || null;
}

function assertOwner(qr, userOrId) {
  const userId = userIdOf(userOrId);

  if (userId && qr?.user_id && qr.user_id !== userId) {
    const err = new Error('QR code not found for this user.');
    err.statusCode = 404;
    throw err;
  }
}

function normalizeType(type = '') {
  const clean = String(type || '').trim().toLowerCase();

  if (clean === 'url' || clean === 'link') return 'website';
  if (clean === 'product' || clean === 'asset') return 'inventory';
  if (clean === 'custom link') return 'custom';

  return clean || 'website';
}

function normalizeInput(input = {}) {
  const type = normalizeType(input.type || input.kind);

  return {
    ...input,
    type,
    kind: type,
    title: input.title || `${type.toUpperCase()} QR`,
    source: input.source || 'qr_platform',
    dynamic: input.dynamic !== false,
    isPermanent: Boolean(input.isPermanent || input.is_permanent),
    branded: input.branded !== false
  };
}

async function create({ user, input = {}, businessProfileId = null, channel = null } = {}) {
  const settings = await getSettings();

  const finalInput = normalizeInput({
    defaultCountryCode: settings.defaults.countryCode,
    ...input
  });

  let result;
  try {
    result = await createRegisteredQR({
      user,
      input: finalInput,
      businessProfileId,
      channel: channel || settings.defaults.channel
    });
  } catch (error) {
    const msg = String(error.message || '');
    if (!msg.includes('qr_codes_user_id_fkey')) {
      throw error;
    }

    console.warn('QR_CREATE_USER_FK_RETRY_ANONYMOUS', {
      userId: user?.id || user?.user_id || null,
      reason: msg
    });

    result = await createRegisteredQR({
      user: null,
      input: {
        ...finalInput,
        metadata: {
          ...(finalInput.metadata || {}),
          originalUserId: user?.id || user?.user_id || null,
          userFkRetryAnonymous: true
        }
      },
      businessProfileId,
      channel: channel || settings.defaults.channel
    });
  }

  const code = result?.qr?.code || result?.code || finalInput.code || 'qr';

  const asset = result.artifact || await saveQrPng({
    buffer: result.pngBuffer || result.buffer,
    code
  });

  return {
    success: true,
    qr: result.qr,
    code,
    dynamicUrl: result.dynamicUrl,
    destinationUrl: result.destinationUrl,
    asset,
    artifact: result.artifact || null,
    expiresAt: result?.qr?.expires_at || null
  };
}

async function get({ code, user = null } = {}) {
  const qr = await getQRCodeByCode(code);
  if (!qr) return null;

  assertOwner(qr, user);
  return qr;
}

async function list({ user, limit = 20 } = {}) {
  const userId = userIdOf(user);
  if (!userId) return [];

  return getUserQRCodes(userId, limit);
}

async function update({ code, user = null, updates = {} } = {}) {
  const existing = await get({ code, user });
  if (!existing) return null;

  const allowed = {};

  if (updates.title !== undefined) allowed.title = updates.title;
  if (updates.destination_url !== undefined) allowed.destination_url = updates.destination_url;
  if (updates.destinationUrl !== undefined) allowed.destination_url = updates.destinationUrl;
  if (updates.metadata !== undefined) allowed.metadata = updates.metadata;
  if (updates.expires_at !== undefined) allowed.expires_at = updates.expires_at;
  if (updates.expiresAt !== undefined) allowed.expires_at = updates.expiresAt;
  if (updates.is_permanent !== undefined) allowed.is_permanent = updates.is_permanent;
  if (updates.isPermanent !== undefined) allowed.is_permanent = updates.isPermanent;

  return updateQRCodeByCode(code, allowed);
}

async function pause({ code, user = null } = {}) {
  await get({ code, user });
  return updateQRCodeByCode(code, { status: 'paused' });
}

async function activate({ code, user = null } = {}) {
  await get({ code, user });
  return updateQRCodeByCode(code, { status: 'active' });
}

async function remove({ code, user = null } = {}) {
  await get({ code, user });
  return updateQRCodeByCode(code, { status: 'deleted' });
}


function detectDevice(userAgent = '') {
  const ua = String(userAgent || '').toLowerCase();
  if (!ua) return 'Unknown';
  if (ua.includes('tablet') || ua.includes('ipad')) return 'Tablet';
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

function bucketDate(value, mode = 'day') {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return 'unknown';

  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  const h = String(d.getUTCHours()).padStart(2, '0');

  if (mode === 'hour') return `${y}-${m}-${day} ${h}:00`;
  if (mode === 'month') return `${y}-${m}`;
  if (mode === 'week') {
    const copy = new Date(Date.UTC(y, d.getUTCMonth(), d.getUTCDate()));
    const weekStart = new Date(copy);
    weekStart.setUTCDate(copy.getUTCDate() - copy.getUTCDay());
    return weekStart.toISOString().slice(0, 10);
  }
  return `${y}-${m}-${day}`;
}

function countBy(items, keyFn) {
  const out = {};
  for (const item of items || []) {
    const k = keyFn(item) || '-';
    out[k] = (out[k] || 0) + 1;
  }
  return out;
}


async function growthLocationSummary(code) {
  const { data, error } = await supabase
    .from('growth_events')
    .select('country,region,city,location_accuracy,geo_provider')
    .eq('qr_code', code)
    .order('created_at', { ascending: false })
    .limit(500);

  if (error || !data?.length) {
    return {
      countries: {},
      regions: {},
      cities: {},
      accuracy: null,
      provider: null
    };
  }

  const count = (field) => data.reduce((acc, row) => {
    const key = row[field];
    if (key) acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});

  return {
    countries: count('country'),
    regions: count('region'),
    cities: count('city'),
    accuracy: data.find(r => r.location_accuracy)?.location_accuracy || 'ip_approx',
    provider: data.find(r => r.geo_provider)?.geo_provider || null
  };
}

function topEntries(obj = {}, limit = 5) {
  return Object.entries(obj)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([name, count]) => ({ name, count }));
}

async function stats({ code, user = null } = {}) {
  const qr = await get({ code, user });
  if (!qr) return null;

  const { data: scans, error } = await supabase
    .from('qr_scans')
    .select('id, created_at, user_agent, ip_hash, referer, channel, metadata')
    .eq('qr_code_id', qr.id)
    .order('created_at', { ascending: false })
    .limit(500);

  if (error) throw new Error(`Failed to fetch QR scans: ${error.message}`);

  const rows = scans || [];
  const uniqueIps = new Set(rows.map(s => s.ip_hash).filter(Boolean));

  const enriched = rows.map((scan) => ({
    id: scan.id,
    createdAt: scan.created_at,
    channel: scan.channel || 'unknown',
    referer: scan.referer || 'Direct',
    device: detectDevice(scan.user_agent),
    os: detectOS(scan.user_agent),
    browser: detectBrowser(scan.user_agent),
    malformed: !scan.user_agent || !scan.ip_hash,
    metadata: scan.metadata || {}
  }));

  const input = qr.metadata?.original_input || {};
  const meta = input.metadata || qr.metadata || {};
  const access = meta.accessControl || {};
  const design = meta.design || {};
  const analytics = meta.analytics || {};

  const locationSummary = await growthLocationSummary(qr.code);

  return {
    code: qr.code,
    title: qr.title,
    status: qr.status,
    scanCount: qr.scan_count || rows.length || 0,
    countedRows: rows.length,
    uniqueScans: uniqueIps.size,
    malformedScans: enriched.filter(s => s.malformed).length,
    firstScanAt: rows.length ? rows[rows.length - 1].created_at : null,
    lastScanAt: qr.last_scan_at || (rows[0]?.created_at || null),
    createdAt: qr.created_at,
    expiresAt: qr.expires_at,
    isPermanent: qr.is_permanent,
    destinationUrl: qr.destination_url,

    purpose: input.purpose || meta.purpose || qr.qr_type || '-',
    campaignName: input.campaignName || meta.campaignName || '-',
    callToAction: input.callToAction || meta.callToAction || '-',
    trackingEnabled: meta.trackingEnabled !== false,
    alertChannel: input.alertChannel || meta.alertChannel || 'none',
    accessMode: access.mode || (input.passwordProtected ? 'password' : 'open'),
    designMode: input.designMode || design.mode || '-',
    customBrandDetails: input.customBrandDetails || design.customBrandDetails || '',
    analyticsFlags: analytics,

    byChannel: countBy(enriched, s => s.channel),
    byDevice: countBy(enriched, s => s.device),
    byOS: countBy(enriched, s => s.os),
    byBrowser: countBy(enriched, s => s.browser),
    byReferrer: countBy(enriched, s => s.referer),
    timelineHourly: countBy(enriched, s => bucketDate(s.createdAt, 'hour')),
    timelineDaily: countBy(enriched, s => bucketDate(s.createdAt, 'day')),
    timelineWeekly: countBy(enriched, s => bucketDate(s.createdAt, 'week')),
    timelineMonthly: countBy(enriched, s => bucketDate(s.createdAt, 'month')),

    topChannels: topEntries(countBy(enriched, s => s.channel)),
    topDevices: topEntries(countBy(enriched, s => s.device)),
    topOS: topEntries(countBy(enriched, s => s.os)),
    topBrowsers: topEntries(countBy(enriched, s => s.browser)),
    topReferrers: topEntries(countBy(enriched, s => s.referer)),
    locationSummary,
    recentScans: enriched.slice(0, 10)
  };
}

async function download({ code, user = null, branded = true } = {}) {
  const qr = await get({ code, user });
  if (!qr) return null;

  const settings = await getSettings();
  const url = qr.payload || qr.dynamic_url || qr.destination_url;

  const buffer = branded
    ? await createBrandedQrPngBuffer(url, {
        topText: qr.metadata?.topText || settings.branding.topText,
        bottomText: qr.metadata?.bottomText || settings.branding.bottomText,
        centerText: qr.metadata?.centerText || settings.branding.centerText,
        accent: qr.metadata?.accent || settings.branding.accent
      })
    : await createQrPngBuffer(url, { width: 1000 });

  const asset = await saveArtifact({
    buffer,
    agent: 'qr',
    type: 'png',
    ext: 'png'
  });

  return {
    success: true,
    qr,
    asset,
    filename: `${qr.code}.png`,
    regenerated: true
  };
}

async function createStaticPreview({ input = {}, branded = true } = {}) {
  const settings = await getSettings();

  const payload = buildQrPayload({
    defaultCountryCode: settings.defaults.countryCode,
    ...input
  });

  const buffer = branded
    ? await createBrandedQrPngBuffer(payload, settings.branding)
    : await createQrPngBuffer(payload, { width: input.size || 1000 });

  const asset = await saveQrPng({
    buffer,
    code: input.code || 'static-qr'
  });

  return {
    success: true,
    payload,
    buffer,
    asset
  };
}

module.exports = {
  create,
  createStaticPreview,
  get,
  list,
  update,
  pause,
  activate,
  delete: remove,
  remove,
  stats,
  download
};
