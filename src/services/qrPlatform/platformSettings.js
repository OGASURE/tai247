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
