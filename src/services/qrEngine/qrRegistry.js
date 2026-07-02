const crypto = require('crypto');
const {
  randomQrCode,
  buildQrPayload,
  createDynamicQrUrl,
  createQrPngBuffer,
  createBrandedQrPngBuffer
} = require('./qrGenerator');
const { dispatchScanEvent } = require('./events');
const { saveArtifact } = require('../artifactService');
const {
  createQRCodeRecord,
  getQRCodeByCode,
  getUserQRCodes,
  updateQRCodeByCode,
  recordQRScan
} = require('../../config/database');

function publicBaseUrl() {
  return String(process.env.PUBLIC_BASE_URL || process.env.TAI_PUBLIC_BASE_URL || 'https://tai247.com').replace(/\/+$/, '');
}

function ipHash(ip = '') {
  return crypto.createHash('sha256').update(String(ip || '')).digest('hex').slice(0, 32);
}

function randomShortAlias(length = 5) {
  const alphabet = '23456789abcdefghjkmnpqrstuvwxyz';
  let out = '';
  for (let i = 0; i < length; i++) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

function clientIp(req = {}) {
  const h = req?.headers || {};

  const cf = String(h['cf-connecting-ip'] || '').trim();
  if (cf) return cf;

  const real = String(h['x-real-ip'] || '').trim();
  if (real) return real;

  const forwarded = String(h['x-forwarded-for'] || '').split(',')[0].trim();
  if (forwarded) return forwarded;

  return req?.ip || req?.connection?.remoteAddress || '';
}


function normalizeRedirectUrl(value = '') {
  let raw = String(value || '').trim();

  raw = raw.replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200D\uFEFF]/g, '');

  if (!raw) throw new Error('Empty redirect URL');
  if (raw.length > 2048) throw new Error('Redirect URL too long');

  const lower = raw.toLowerCase();

  const simpleSchemes = ['mailto:', 'tel:', 'sms:', 'whatsapp://', 'tg://'];

  if (simpleSchemes.some(prefix => lower.startsWith(prefix))) {
    return raw;
  }

  const parsed = new URL(raw);

  if (parsed.username || parsed.password) {
    throw new Error('Embedded credentials are not allowed');
  }

  parsed.protocol = parsed.protocol.toLowerCase();

  if (
    (parsed.protocol === 'https:' && parsed.port === '443') ||
    (parsed.protocol === 'http:' && parsed.port === '80')
  ) {
    parsed.port = '';
  }

  return parsed.toString();
}

function validateRedirectUrl(url = '') {
  let raw;

  try {
    raw = normalizeRedirectUrl(url);
  } catch (_) {
    return { ok: false, reason: 'malformed_destination' };
  }

  const lower = raw.toLowerCase();

  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('file:') ||
    lower.startsWith('vbscript:')
  ) {
    return { ok: false, reason: 'blocked_scheme' };
  }

  const allowed = [
    'http://',
    'https://',
    'mailto:',
    'tel:',
    'sms:',
    'whatsapp://',
    'tg://'
  ];

  if (!allowed.some(prefix => lower.startsWith(prefix))) {
    return { ok: false, reason: 'unsupported_scheme' };
  }

  return { ok: true, url: raw };
}

function defaultExpiryHours(isPermanent) {
  return isPermanent ? null : 24;
}

function expiryDate(hours) {
  if (!hours) return null;
  return new Date(Date.now() + Number(hours) * 3600 * 1000).toISOString();
}

async function createRegisteredQR({ user, input = {}, businessProfileId = null, channel = 'whatsapp' }) {
  const code = input.code || randomQrCode('QR');
  const shortAlias = String(input.shortAlias || randomShortAlias()).toLowerCase();
  const isDynamic = input.isDynamic !== false;
  const isPermanent = !!input.isPermanent;

  const finalDestination = buildQrPayload(input);
  const dynamicUrl = isDynamic
    ? createDynamicQrUrl({ baseUrl: publicBaseUrl(), code })
    : finalDestination;

  const qrRecord = await createQRCodeRecord({
    code,
    userId: user?.id || input.userId || null,
    businessProfileId,
    title: input.title || `${input.type || 'QR'} code`,
    qrType: input.type || input.kind || 'url',
    destinationUrl: finalDestination,
    payload: dynamicUrl,
    isDynamic,
    isPermanent,
    expiresAt: expiryDate(input.expiresInHours ?? defaultExpiryHours(isPermanent)),
    metadata: {
      channel,
      source: input.source || 'qr_engine',
      short_alias: shortAlias,
      short_url: `${publicBaseUrl()}/q/${shortAlias}`,
      original_input: input
    }
  });

  {
    const { supabase } = require('../../config/database');
    await supabase
      .from('qr_codes')
      .update({
        short_alias: shortAlias,
        metadata: {
          ...(qrRecord.metadata || {}),
          short_alias: shortAlias,
          short_url: `${publicBaseUrl()}/q/${shortAlias}`
        },
        updated_at: new Date().toISOString()
      })
      .eq('id', qrRecord.id);
  }

  const buffer = input.branded
    ? await createBrandedQrPngBuffer(dynamicUrl, {
        title: input.topText || input.title || 'SCAN TO CONNECT',
        caption: input.bottomText || 'Powered by TAI',
        centerText: input.centerText || 'TAI',
        accent: input.accent || '#14b8a6',
        size: input.size || 1000
      })
    : await createQrPngBuffer(dynamicUrl, { width: input.size || 1000 });

  const artifact = await saveArtifact({
    buffer,
    agent: 'qr',
    type: 'png',
    ext: 'png'
  });

  return {
    success: true,
    qr: qrRecord,
    artifact,
    dynamicUrl,
    shortAlias,
    shortUrl: `${publicBaseUrl()}/q/${shortAlias}`,
    destinationUrl: finalDestination
  };
}

async function getQRCodeByCodeOrAlias(value) {
  const { supabase } = require('../../config/database');
  const raw = String(value || '').trim();
  if (!raw) return null;

  const { data, error } = await supabase
    .from('qr_codes')
    .select('*')
    .or(`code.eq.${raw.toUpperCase()},short_alias.eq.${raw.toLowerCase()}`)
    .maybeSingle();

  if (error) return null;
  return data || null;
}

async function resolveQRCode({ code, req = null }) {
  const qr = await getQRCodeByCodeOrAlias(code);
  if (!qr) return { found: false, status: 'not_found' };

  const now = Date.now();

  if (qr.status !== 'active') {
    return { found: true, qr, status: qr.status };
  }

  if (qr.expires_at && new Date(qr.expires_at).getTime() < now && !qr.is_permanent) {
    return { found: true, qr, status: 'expired' };
  }

  const redirect = validateRedirectUrl(qr.destination_url);
  if (!redirect.ok) {
    return {
      found: true,
      qr,
      status: 'invalid_destination',
      reason: redirect.reason
    };
  }

  const rawIp = clientIp(req);

  const scanInput = {
    qrCodeId: qr.id,
    code: qr.code,
    userAgent: req?.headers?.['user-agent'] || null,
    ipAddress: rawIp,
    ipHash: ipHash(rawIp),
    referer: req?.headers?.referer || null,
    channel: req?.query?.ch || qr.metadata?.channel || null,
    metadata: {
      query: req?.query || {}
    }
  };

  console.log('QR_SCAN_BEFORE_RECORD', {
    code: qr.code,
    ipAddress: scanInput.ipAddress,
    ipHash: scanInput.ipHash,
    cfConnectingIp: req?.headers?.['cf-connecting-ip'] || null,
    xForwardedFor: req?.headers?.['x-forwarded-for'] || null,
    xRealIp: req?.headers?.['x-real-ip'] || null,
    channel: scanInput.channel,
    referer: scanInput.referer,
    ua: scanInput.userAgent
  });

  await recordQRScan(scanInput)
    .then(() => console.log('QR_SCAN_AFTER_RECORD', { code: qr.code }))
    .catch((error) => console.error('QR_SCAN_RECORD_FAILED', { code: qr.code, error: error.message }));

  console.log('QR_SCAN_BEFORE_DISPATCH', { code: qr.code });

  dispatchScanEvent({
    type: 'qr.scan',
    timestamp: new Date().toISOString(),
    qr,
    scan: scanInput,
    request: {
      method: req?.method || null,
      path: req?.originalUrl || req?.url || null,
      userAgent: scanInput.userAgent,
      referer: scanInput.referer,
      channel: scanInput.channel
    }
  })
    .then((results) => console.log('QR_SCAN_AFTER_DISPATCH', { code: qr.code, results }))
    .catch((error) => console.error('QR_SCAN_DISPATCH_FAILED', { code: qr.code, error: error.message }));

  return {
    found: true,
    qr,
    status: 'active',
    redirectUrl: redirect.url
  };
}

module.exports = {
  publicBaseUrl,
  normalizeRedirectUrl,
  validateRedirectUrl,
  createRegisteredQR,
  resolveQRCode,
  getQRCodeByCode,
  getQRCodeByCodeOrAlias,
  getUserQRCodes,
  updateQRCodeByCode
};
