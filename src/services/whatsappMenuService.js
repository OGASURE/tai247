const fs = require('fs');
const { saveArtifact } = require('./artifactService');
const { sendWhatsAppImage } = require('./whatsappSender');
const { getBrandAssetPath } = require('./brandEngine/assetService');

async function sendImageAsset(from, assetKey, caption, fallbackKey = 'menu.main') {
  const filePath = getBrandAssetPath(assetKey, fallbackKey);

  if (!filePath) {
    throw new Error(`Brand asset not found: ${assetKey}`);
  }

  const buffer = fs.readFileSync(filePath);

  const artifact = await saveArtifact({
    buffer,
    agent: 'menu',
    type: 'png',
    ext: 'png'
  });

  await sendWhatsAppImage(from, artifact.url, caption);

  return { success: true, message: 'Menu sent.', assetKey };
}

async function sendMainMenu(from) {
  return sendImageAsset(
    from,
    'menu.main',
    '🌍 TAI247 Main Menu\n\nReply with the option letter.\n\nSend TAITAI anytime to return here.'
  );
}

async function sendBusinessMenu(from) {
  return sendImageAsset(
    from,
    'menu.business',
    '🏢 My Business\n\nReply with the option letter.\n\nSend TAITAI anytime to return to main menu.',
    'menu.main'
  );
}

async function sendMyBizDemo(from) {
  return sendImageAsset(
    from,
    'menu.mybiz_demo',
    '🎁 This is a sample. Complete your details and TAITAI will create your personalized business card.',
    'menu.main'
  );
}

module.exports = {
  sendMainMenu,
  sendBusinessMenu,
  sendMyBizDemo,
  sendImageAsset
};
