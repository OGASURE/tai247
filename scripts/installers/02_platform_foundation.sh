#!/usr/bin/env bash
set -euo pipefail

echo "⚙️ 02_platform_foundation"

mkdir -p src/services/qrPlatform

###############################################################################
# platformSettings.js
###############################################################################

cat > src/services/qrPlatform/platformSettings.js <<'EOF'
function envBool(name, fallback = false) {
  const value = process.env[name];
  if (value === undefined || value === null || value === '') {
    return fallback;
  }
  return /^(1|true|yes|on)$/i.test(String(value));
}

function envNumber(name, fallback) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) ? value : fallback;
}

/**
 * Central QR Platform settings.
 *
 * Today:
 *   Environment variables.
 *
 * Future:
 *   Grand Admin Dashboard
 *   Database
 *   Admin API
 */
async function getSettings() {
  return {

    platformName:
      process.env.QR_PLATFORM_NAME ||
      'TAI QR',

    enabled:
      envBool('QR_PLATFORM_ENABLED', true),

    publicApiEnabled:
      envBool('QR_PUBLIC_API_ENABLED', true),

    requireApiKey:
      envBool('QR_API_REQUIRE_KEY', true),

    apiKey:
      process.env.TAI_QR_API_KEY ||
      process.env.INTERNAL_API_KEY ||
      '',

    publicBaseUrl:
      process.env.QR_PUBLIC_BASE_URL ||
      process.env.PUBLIC_BASE_URL ||
      'https://tai247.com',

    assetBaseUrl:
      process.env.QR_ASSET_BASE_URL ||
      process.env.ARTIFACT_PUBLIC_BASE_URL ||
      'https://whats.workpent.com',

    defaults: {

      channel:
        process.env.QR_DEFAULT_CHANNEL ||
        'whatsapp',

      countryCode:
        process.env.QR_DEFAULT_COUNTRY_CODE ||
        '234',

      expiryHours:
        envNumber(
          'QR_DEFAULT_EXPIRY_HOURS',
          24
        )
    },

    branding: {

      branded:
        envBool(
          'QR_DEFAULT_BRANDED',
          true
        ),

      topText:
        process.env.QR_BRAND_TOP_TEXT ||
        'SCAN ME',

      centerText:
        process.env.QR_BRAND_CENTER_TEXT ||
        'TAI',

      bottomText:
        process.env.QR_BRAND_BOTTOM_TEXT ||
        'Powered by TAI',

      accent:
        process.env.QR_BRAND_ACCENT ||
        '#14b8a6'
    },

    plans: {

      free: {

        maxQr:
          envNumber(
            'QR_FREE_MAX_ACTIVE',
            3
          ),

        permanent:
          envBool(
            'QR_FREE_ALLOW_PERMANENT',
            false
          ),

        brandingRemoval:
          envBool(
            'QR_FREE_ALLOW_BRAND_REMOVAL',
            false
          )
      },

      pro: {

        permanent: true,

        brandingRemoval: true
      }
    },

    pricing: {

      permanentQr:

        envNumber(
          'QR_PRICE_PERMANENT_NGN',
          500
        ),

      removeBranding:

        envNumber(
          'QR_PRICE_REMOVE_BRANDING_NGN',
          500
        ),

      monthly:

        envNumber(
          'QR_PRICE_PRO_MONTHLY_NGN',
          2000
        )
    }
  };
}

module.exports = {
  getSettings
};
EOF

###############################################################################
# constants.js
###############################################################################

cat > src/services/qrPlatform/constants.js <<'EOF'
const QR_STATE = 'qr_platform_wizard';

const QR_TYPES = Object.freeze({
  WHATSAPP: 'whatsapp',
  WEBSITE: 'website',
  PHONE: 'phone',
  EMAIL: 'email',
  SMS: 'sms',
  TEXT: 'text',
  TELEGRAM: 'telegram',
  VCARD: 'vcard',
  MAPS: 'maps',
  INVENTORY: 'inventory',
  CUSTOM: 'custom'
});

const QR_COMMANDS = Object.freeze([
  'QR',
  'QRCODE',
  'CREATE QR',
  'MAKE QR',
  'MY QR',
  'MY QRCODES',
  'DOWNLOAD QR',
  'EDIT QR',
  'DELETE QR',
  'PAUSE QR',
  'ACTIVATE QR',
  'QR STATS'
]);

function isQrCommand(text='') {
  const clean =
    String(text)
      .trim()
      .toUpperCase();

  if (QR_COMMANDS.includes(clean)) {
    return true;
  }

  return /^(QR|QRCODE)\b/i.test(clean);
}

module.exports = {
  QR_STATE,
  QR_TYPES,
  QR_COMMANDS,
  isQrCommand
};
EOF

###############################################################################
# qrAssets.js
###############################################################################

cat > src/services/qrPlatform/qrAssets.js <<'EOF'
const fs = require('fs');
const path = require('path');

const {
  getSettings
} = require('./platformSettings');

async function saveQrPng({
  buffer,
  code='qr'
}) {

  if (!buffer) {
    return null;
  }

  const settings =
    await getSettings();

  const dir =
    path.join(
      process.cwd(),
      'public',
      'qrcodes'
    );

  fs.mkdirSync(
    dir,
    { recursive:true }
  );

  const safeCode =
    String(code)
      .replace(
        /[^a-zA-Z0-9_-]/g,
        ''
      );

  const filename =
    `${safeCode}-${Date.now()}.png`;

  const filepath =
    path.join(
      dir,
      filename
    );

  fs.writeFileSync(
    filepath,
    buffer
  );

  return {

    filename,

    filepath,

    url:
      settings.assetBaseUrl.replace(/\/$/,'') +
      '/qrcodes/' +
      filename
  };
}

module.exports = {
  saveQrPng
};
EOF

###############################################################################
# index.js
###############################################################################

cat > src/services/qrPlatform/index.js <<'EOF'
module.exports = {};
EOF

echo "✅ Platform foundation installed."

node -c src/services/qrPlatform/platformSettings.js
node -c src/services/qrPlatform/constants.js
node -c src/services/qrPlatform/qrAssets.js
node -c src/services/qrPlatform/index.js

echo "✅ Module 02 passed."
