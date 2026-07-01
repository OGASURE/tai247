#!/usr/bin/env bash
set -euo pipefail

echo "🌐 05_qr_api"

mkdir -p src/services/qrPlatform/auth src/routes

###############################################################################
# authenticateApi.js
###############################################################################

cat > src/services/qrPlatform/auth/authenticateApi.js <<'EOF'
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
EOF

###############################################################################
# qrApi.js
###############################################################################

cat > src/routes/qrApi.js <<'EOF'
const express = require('express');

const QR = require('../services/qrPlatform');
const manifest = require('../services/qrPlatform/manifest');
const { getSettings } = require('../services/qrPlatform/platformSettings');
const { QR_TYPES } = require('../services/qrPlatform/constants');
const { QR_SOURCE_OPTIONS, QR_TYPE_OPTIONS } = require('../services/qrPlatform/qrMenu');
const { authenticateQrApi } = require('../services/qrPlatform/auth/authenticateApi');

const router = express.Router();

function apiUser(req) {
  return {
    id:
      req.body.userId ||
      req.query.userId ||
      req.headers['x-tai-user-id'] ||
      null
  };
}

function asyncRoute(fn) {
  return async function wrapped(req, res, next) {
    try {
      await fn(req, res, next);
    } catch (error) {
      next(error);
    }
  };
}

router.use(authenticateQrApi);

router.get('/health', asyncRoute(async (req, res) => {
  res.json({
    success: true,
    status: 'ok',
    product: manifest.name,
    version: manifest.version,
    apiVersion: manifest.apiVersion
  });
}));

router.get('/version', asyncRoute(async (req, res) => {
  res.json({
    success: true,
    data: {
      product: manifest.name,
      version: manifest.version,
      apiVersion: manifest.apiVersion,
      status: manifest.status
    }
  });
}));

router.get('/platform', asyncRoute(async (req, res) => {
  const settings = await getSettings();

  res.json({
    success: true,
    data: {
      manifest,
      settings: {
        platformName: settings.platformName,
        enabled: settings.enabled,
        publicApiEnabled: settings.publicApiEnabled,
        defaultChannel: settings.defaults.channel,
        defaultCountryCode: settings.defaults.countryCode,
        defaultExpiryHours: settings.defaults.expiryHours,
        branding: settings.branding,
        plans: settings.plans,
        pricing: settings.pricing
      },
      supportedTypes: QR_TYPE_OPTIONS,
      supportedSources: QR_SOURCE_OPTIONS
    }
  });
}));

router.get('/types', asyncRoute(async (req, res) => {
  res.json({
    success: true,
    data: {
      types: QR_TYPES,
      options: QR_TYPE_OPTIONS
    }
  });
}));

router.get('/sources', asyncRoute(async (req, res) => {
  res.json({
    success: true,
    data: QR_SOURCE_OPTIONS
  });
}));

router.get('/plans', asyncRoute(async (req, res) => {
  const settings = await getSettings();

  res.json({
    success: true,
    data: {
      plans: settings.plans,
      pricing: settings.pricing
    }
  });
}));

router.post('/create', asyncRoute(async (req, res) => {
  const result = await QR.create({
    user: apiUser(req),
    input: req.body,
    channel: req.body.channel || 'api'
  });

  res.json(result);
}));

router.post('/preview', asyncRoute(async (req, res) => {
  const result = await QR.createStaticPreview({
    input: req.body,
    branded: req.body.branded !== false
  });

  res.json({
    success: true,
    payload: result.payload,
    asset: result.asset
  });
}));

router.get('/list', asyncRoute(async (req, res) => {
  const rows = await QR.list({
    user: apiUser(req),
    limit: Number(req.query.limit || 20)
  });

  res.json({
    success: true,
    data: rows
  });
}));

router.get('/:code/stats', asyncRoute(async (req, res) => {
  const stats = await QR.stats({
    code: req.params.code,
    user: apiUser(req)
  });

  if (!stats) {
    return res.status(404).json({
      success: false,
      error: 'QR not found'
    });
  }

  res.json({
    success: true,
    data: stats
  });
}));

router.post('/:code/pause', asyncRoute(async (req, res) => {
  const qr = await QR.pause({
    code: req.params.code,
    user: apiUser(req)
  });

  res.json({
    success: true,
    data: qr
  });
}));

router.post('/:code/activate', asyncRoute(async (req, res) => {
  const qr = await QR.activate({
    code: req.params.code,
    user: apiUser(req)
  });

  res.json({
    success: true,
    data: qr
  });
}));

router.get('/:code/download', asyncRoute(async (req, res) => {
  const result = await QR.download({
    code: req.params.code,
    user: apiUser(req),
    branded: req.query.branded !== 'false'
  });

  if (!result) {
    return res.status(404).json({
      success: false,
      error: 'QR not found'
    });
  }

  res.json(result);
}));

router.get('/:code', asyncRoute(async (req, res) => {
  const qr = await QR.get({
    code: req.params.code,
    user: apiUser(req)
  });

  if (!qr) {
    return res.status(404).json({
      success: false,
      error: 'QR not found'
    });
  }

  res.json({
    success: true,
    data: qr
  });
}));

router.patch('/:code', asyncRoute(async (req, res) => {
  const qr = await QR.update({
    code: req.params.code,
    user: apiUser(req),
    updates: req.body
  });

  res.json({
    success: true,
    data: qr
  });
}));

router.delete('/:code', asyncRoute(async (req, res) => {
  const qr = await QR.delete({
    code: req.params.code,
    user: apiUser(req)
  });

  res.json({
    success: true,
    data: qr
  });
}));

module.exports = router;
EOF

node -c src/services/qrPlatform/auth/authenticateApi.js
node -c src/routes/qrApi.js

echo "✅ Module 05 passed."
