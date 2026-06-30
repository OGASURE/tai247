const QR_STATE = 'qr_platform_wizard';
const QR_MENU_STATE = 'qr_platform_menu';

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

  if (/^(QR|QRCODE)\b/i.test(clean)) return true;
  if (/^(DOWNLOAD|EDIT|DELETE|PAUSE|ACTIVATE)\s+QR\b/i.test(clean)) return true;
  if (/^QR\s+STATS\b/i.test(clean)) return true;

  return false;
}

module.exports = {
  QR_STATE,
  QR_MENU_STATE,
  QR_TYPES,
  QR_COMMANDS,
  isQrCommand
};
