const { generateBusinessVCardPNG } = require('../vcardEngine/vcardGenerator');
const { sendWhatsAppImage } = require('../whatsappSender');

async function sendBusinessCardPreview(from, identity, caption = '✨ Your card is growing.', options = {}) {
  if (!from || !identity) return null;

  const card = await generateBusinessVCardPNG(identity, {
    showTaitai: true,
    previewMode: true,
    changedKey: options.changedKey || null,
    nextLabel: options.nextLabel || null
  });

  await sendWhatsAppImage(from, card.url, caption);
  return card;
}

module.exports = { sendBusinessCardPreview };
