const { getUserState } = require('../../config/redis');
const { saveWhatsAppLogoForUser } = require('../logoEngine/logoUploadService');

function phoneStateCandidates(from = '') {
  const clean = String(from || '').replace(/\D/g, '');
  return [
    clean,
    clean.replace(/^234/, ''),
    clean.slice(-6)
  ].filter(Boolean);
}

async function findActiveState(from) {
  for (const candidate of phoneStateCandidates(from)) {
    const state = await getUserState(candidate);
    if (state?.state === 'active_wizard') return state;
  }
  return null;
}

async function handleIncomingImage({ user, from, message, safeSendMessage }) {
  const state = await findActiveState(from);
  const stepIndex = Number(state?.data?.stepIndex);

  const isBusinessLogoStep =
    state?.state === 'active_wizard' &&
    state?.data?.wizardName === 'business_identity' &&
    stepIndex >= 8;

  if (!isBusinessLogoStep) return { handled: false };

  await safeSendMessage(
    from,
    '🖼️ Logo received. Adding it to your business profile...',
    'logo_upload_started'
  );

  const result = await saveWhatsAppLogoForUser({
    user,
    from,
    mediaId: message.image.id
  });

  await safeSendMessage(
    from,
    result.message || 'Logo upload processed.',
    result.success ? 'logo_upload_success' : 'logo_upload_failed'
  );

  return { handled: true, result };
}

module.exports = { handleIncomingImage };
