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

async function stats({ code, user = null } = {}) {
  const qr = await get({ code, user });
  if (!qr) return null;

  return {
    code: qr.code,
    title: qr.title,
    status: qr.status,
    scanCount: qr.scan_count || 0,
    lastScanAt: qr.last_scan_at || null,
    createdAt: qr.created_at,
    expiresAt: qr.expires_at,
    isPermanent: qr.is_permanent,
    dynamicUrl: qr.dynamic_url,
    destinationUrl: qr.destination_url
  };
}

async function download({ code, user = null, branded = true } = {}) {
  const qr = await get({ code, user });
  if (!qr) return null;

  const settings = await getSettings();
  const url = qr.dynamic_url || qr.destination_url;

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
