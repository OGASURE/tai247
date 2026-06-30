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
    '🌍 TAI Workspace\n\nReply with the option letter.\n\nSend TAITAI anytime to return to TAI Workspace.'
  );
}

async function sendBusinessMenu(from) {
  return sendImageAsset(
    from,
    'menu.business',
    '🏢 My Business\n\nReply with the option letter.\n\nSend TAITAI anytime to return to TAI Workspace.',
    'menu.main'
  );
}

async function sendMyBizDemo(from) {
  return sendImageAsset(
    from,
    'menu.mybiz_demo',
    '🎁 Sample business card\n\nWhen you complete these steps, you get a business card like the above for free, and you can share it unlimitedly!\n\nReply with your business name to begin.\n\nExample: Oga Sure Auto Parts',
    'menu.main'
  );
}

module.exports = {
  sendMainMenu,
  sendBusinessMenu,
  sendMyBizDemo,
  sendImageAsset
};
