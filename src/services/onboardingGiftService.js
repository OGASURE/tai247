const { getIdentity, saveIdentity } = require('./identityEngine');
const { generateBusinessVCardPNG } = require('./vcardEngine/vcardGenerator');
const { generateTaiCataloguePDF } = require('./catalogueEngine/catalogueGenerator');
const { sendWhatsAppImage } = require('./whatsappSender');
const { safeSendMessage } = require('../utils/messageHelpers');

function isProfileComplete(identity = {}) {
  return !!(identity.businessName && identity.phone && identity.address);
}

async function maybeSendWelcomeGift(user, from) {
  if (!user?.id || !from) {
    return { sent: false, reason: 'missing_user_or_phone' };
  }

  const identity = await getIdentity(user.id);

  if (!isProfileComplete(identity)) {
    return { sent: false, reason: 'profile_incomplete' };
  }

  const data = identity.data || {};

  if (data.vcard_welcome_sent) {
    return { sent: false, reason: 'already_sent' };
  }

  const card = await generateBusinessVCardPNG(identity, { showTaitai: true });

  await sendWhatsAppImage(
    from,
    card.url,
    '🎁 Welcome gift from TAITAI\n\nYour free digital business card is ready.\n\nShare it online so customers can save your contact easily.'
  );

  const catalogue = await generateTaiCataloguePDF(identity);

  await safeSendMessage(
    from,
    `📘 Your TAI Welcome Pack is ready.\n\nOpen it here:\n${catalogue.url}\n\nSend TAITAI anytime to return to TAI Workspace.`,
    'tai_welcome_pack'
  );

  await saveIdentity(user.id, {
    data: {
      ...data,
      vcard_welcome_sent: true,
      vcard_sent_at: new Date().toISOString(),
      welcome_pack_sent_at: new Date().toISOString(),
      welcome_pack_url: catalogue.url,
      vcard_url: card.url
    }
  });

  return { sent: true, card, catalogue };
}

module.exports = {
  maybeSendWelcomeGift,
  isProfileComplete
};
