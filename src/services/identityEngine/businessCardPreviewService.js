const { generateBusinessVCardPNG } = require('../vcardEngine/vcardGenerator');
const { sendWhatsAppImage } = require('../whatsappSender');

async function sendBusinessCardPreview(from, identity, caption = '✨ Your business card is taking shape.') {
  if (!from || !identity) return null;

  const card = await generateBusinessVCardPNG(identity, {
    showTaitai: true,
    previewMode: true
  });

  await sendWhatsAppImage(from, card.url, caption);
  return card;
}

module.exports = { sendBusinessCardPreview };
