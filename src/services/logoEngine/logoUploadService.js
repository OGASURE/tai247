const sharp = require('sharp');
const { downloadWhatsAppMedia } = require('../groqClient');
const { saveArtifact } = require('../artifactService');
const { getIdentity, saveIdentity } = require('../identityEngine');
const { sendBusinessCardPreview } = require('../identityEngine/businessCardPreviewService');
const logger = require('../../utils/logger');
const { createReference, initializePaystackTransaction } = require('../paystackClient');

const ALLOWED = ['image/jpeg', 'image/png', 'image/webp'];

async function saveWhatsAppLogoForUser({ user, from, mediaId }) {
  if (!user?.id || !from || !mediaId) {
    return { success: false, message: 'Logo upload failed. Missing user or image.' };
  }

  try {
    const media = await downloadWhatsAppMedia(mediaId);

    if (!ALLOWED.includes(media.mimeType)) {
      return { success: false, message: 'Please upload a PNG, JPG, or WEBP logo image.' };
    }

    const buffer = await sharp(media.buffer)
      .resize(512, 512, { fit: 'inside', withoutEnlargement: true })
      .png()
      .toBuffer();

    const artifact = await saveArtifact({
      buffer,
      agent: 'logo',
      type: 'png',
      ext: 'png'
    });

    const identity = await getIdentity(user.id);
    await saveIdentity(user.id, {
      logoUrl: artifact.url,
      data: {
        ...(identity?.data || {}),
        logo_uploaded_at: new Date().toISOString()
      }
    });

    const updated = await getIdentity(user.id);

    // Send preview in background so success message does not hang.
    sendBusinessCardPreview(
      from,
      updated,
      '🎉 Logo added!\n\nYour branded business card is now more professional.',
      {
        changedKey: 'logoUrl',
        nextLabel: 'Business Card Ready'
      }
    ).catch(error =>
      logger.error({ error: error.message }, 'LOGO_CARD_PREVIEW_FAILED')
    );

    const amount = Number(process.env.PRICE_BUSINESS_CARD_CLEAN || 500);
    const reference = createReference('bizcard');

    const payment = await initializePaystackTransaction({
      email: user.email || updated.email || null,
      amount,
      reference,
      metadata: {
        service: 'business_card_branding_removal',
        user_id: user.id,
        phone: from,
        amount,
        source: 'whatsapp_logo_upload'
      }
    });

    return {
      success: true,
      message:
        '✅ Logo saved.\n\nYour free card is ready with TAI branding.\n\n' +
        `Remove TAI branding for ₦${amount.toLocaleString()}:\n${payment.authorization_url}`
    };
  } catch (error) {
    logger.error({ error: error.message, stack: error.stack }, 'LOGO_UPLOAD_FAILED');
    return { success: false, message: 'Logo upload failed. Please try another image.' };
  }
}

module.exports = { saveWhatsAppLogoForUser };
