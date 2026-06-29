const { getSettings } = require('../platformSettings');

function extractBearer(req) {
  const value = req.headers.authorization || '';
  return value.replace(/^Bearer\s+/i, '').trim();
}

async function authenticateQrApi(req, res, next) {
  const settings = await getSettings();

  if (!settings.publicApiEnabled) {
    return res.status(403).json({
      success: false,
      error: 'QR API disabled'
    });
  }

  if (!settings.requireApiKey) {
    req.qrApiClient = {
      type: 'anonymous',
      plan: 'internal'
    };
    return next();
  }

  const supplied =
    extractBearer(req) ||
    req.headers['x-tai-api-key'] ||
    '';

  if (!settings.apiKey || supplied !== settings.apiKey) {
    return res.status(401).json({
      success: false,
      error: 'Invalid or missing QR API key'
    });
  }

  req.qrApiClient = {
    type: 'api_key',
    plan: 'internal',
    keyPreview: String(supplied).slice(0, 6) + '...'
  };

  return next();
}

module.exports = {
  authenticateQrApi
};
