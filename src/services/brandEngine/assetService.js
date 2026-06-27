const fs = require('fs');
const path = require('path');

const BRANDING_ROOT = path.join(process.cwd(), 'public', 'branding');

const ASSET_MAP = {
  'menu.main': 'menus/main.png',
  'menu.business': 'menus/business.png',
  'menu.mybiz_demo': 'menus/mybiz-demo.png',
  'menu.ledger': 'menus/ledger.png',
  'menu.receipts': 'menus/receipts.png',
  'menu.cv': 'menus/cv.png',
  'menu.reports': 'menus/reports.png',
  'menu.help': 'menus/help.png',
  'logo.default': 'logos/default.png'
};

function getBrandAssetPath(key, fallbackKey = null) {
  const relative = ASSET_MAP[key];
  if (relative) {
    const fullPath = path.join(BRANDING_ROOT, relative);
    if (fs.existsSync(fullPath)) return fullPath;
  }

  if (fallbackKey && ASSET_MAP[fallbackKey]) {
    const fallbackPath = path.join(BRANDING_ROOT, ASSET_MAP[fallbackKey]);
    if (fs.existsSync(fallbackPath)) return fallbackPath;
  }

  return null;
}

function listBrandAssets() {
  const result = {};

  for (const [key, relative] of Object.entries(ASSET_MAP)) {
    const fullPath = path.join(BRANDING_ROOT, relative);
    result[key] = {
      relative,
      exists: fs.existsSync(fullPath),
      path: fullPath
    };
  }

  return result;
}

module.exports = {
  getBrandAssetPath,
  listBrandAssets
};
