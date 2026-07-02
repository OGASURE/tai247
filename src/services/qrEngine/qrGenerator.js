const QRCode = require('qrcode');
const sharp = require('sharp');
const crypto = require('crypto');

function normalizePhone(value = '', defaultCountryCode = '234') {
  let raw = String(value || '').trim().replace(/\s+/g, '');
  if (!raw) return null;
  if (raw.startsWith('+')) return raw.replace(/\D/g, '');
  if (raw.startsWith('00')) return raw.slice(2).replace(/\D/g, '');

  let n = raw.replace(/\D/g, '');
  if (n.startsWith('0')) n = defaultCountryCode + n.slice(1);

  // E.164 practical range without plus sign.
  // Prevent invalid WhatsApp links like https://wa.me/1
  if (!/^\d{8,15}$/.test(n)) return null;

  return n;
}

function normalizeWebsiteUrl(url = '') {
  const clean = String(url || '').trim();
  if (!clean) throw new Error('Website URL is required');
  if (/^https?:\/\//i.test(clean)) return clean;
  return `https://${clean}`;
}

function safeText(v = '') {
  return String(v || '').trim();
}

function randomQrCode(prefix = 'QR') {
  const token = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `${prefix}-${token}`;
}

function createWhatsAppLink({ phone, message = '', prefilledMessage = '', callToAction = '', title = '', campaignName = '', code = '', defaultCountryCode = '234' }) {
  const n = normalizePhone(phone, defaultCountryCode);
  if (!n) throw new Error('Invalid WhatsApp number');

  const text =
    prefilledMessage ||
    message ||
    callToAction ||
    (title ? `Hello, I scanned your QR code: ${title}. I would like to know more.` : '') ||
    (campaignName ? `Hello, I scanned your QR code for ${campaignName}. I would like to know more.` : '') ||
    (code ? `Hello, I scanned your QR code ${code}. I would like to know more.` : '');

  return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

function createTelegramLink({ username, message = '' }) {
  const u = safeText(username).replace(/^@/, '');
  if (!u) throw new Error('Telegram username is required');
  return `https://t.me/${u}${message ? `?text=${encodeURIComponent(message)}` : ''}`;
}

function createKakaoTalkLink({ url }) {
  return normalizeWebsiteUrl(url);
}

function createEmailLink({ email, subject = '', body = '' }) {
  if (!email) throw new Error('Email is required');
  const params = new URLSearchParams();
  if (subject) params.set('subject', subject);
  if (body) params.set('body', body);
  const q = params.toString();
  return `mailto:${email}${q ? `?${q}` : ''}`;
}

function createPhoneLink({ phone, defaultCountryCode = '234' }) {
  const n = normalizePhone(phone, defaultCountryCode);
  if (!n) throw new Error('Invalid phone number');
  return `tel:+${n}`;
}

function createSmsLink({ phone, message = '', defaultCountryCode = '234' }) {
  const n = normalizePhone(phone, defaultCountryCode);
  if (!n) throw new Error('Invalid SMS number');
  return `sms:+${n}${message ? `?body=${encodeURIComponent(message)}` : ''}`;
}

function createWifiPayload({ ssid, password = '', encryption = 'WPA', hidden = false }) {
  if (!ssid) throw new Error('WiFi SSID is required');
  return `WIFI:T:${encryption};S:${ssid};P:${password};H:${hidden ? 'true' : 'false'};;`;
}

function createVCardPayload({
  name = '',
  org = '',
  phone = '',
  email = '',
  website = '',
  address = ''
}) {
  return [
    'BEGIN:VCARD',
    'VERSION:3.0',
    name ? `FN:${name}` : '',
    org ? `ORG:${org}` : '',
    phone ? `TEL:${phone}` : '',
    email ? `EMAIL:${email}` : '',
    website ? `URL:${website}` : '',
    address ? `ADR:;;${address}` : '',
    'END:VCARD'
  ].filter(Boolean).join('\n');
}

function createMapsLink({ query = '', lat = '', lng = '' }) {
  if (lat && lng) return `https://www.google.com/maps?q=${encodeURIComponent(`${lat},${lng}`)}`;
  if (query) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  throw new Error('Map query or coordinates required');
}

function createDynamicQrUrl({ baseUrl, code }) {
  const cleanBase = String(baseUrl || '').replace(/\/+$/, '');
  if (!cleanBase) throw new Error('Dynamic QR baseUrl is required');
  if (!code) throw new Error('Dynamic QR code is required');
  return `${cleanBase}/q/${encodeURIComponent(code)}`;
}

function buildQrPayload(input = {}) {
  const type = String(input.type || input.kind || 'url').trim().toLowerCase();
  const data = input.data || input;

  switch (type) {
    case 'url':
    case 'website':
    case 'web':
      return normalizeWebsiteUrl(data.url || data.website || data.link);

    case 'whatsapp':
    case 'wa':
      return createWhatsAppLink(data);

    case 'telegram':
      return createTelegramLink(data);

    case 'kakao':
    case 'kakaotalk':
      return createKakaoTalkLink(data);

    case 'phone':
    case 'call':
      return createPhoneLink(data);

    case 'sms':
      return createSmsLink(data);

    case 'email':
      return createEmailLink(data);

    case 'wifi':
      return createWifiPayload(data);

    case 'maps':
    case 'location':
      return createMapsLink(data);

    case 'text':
    case 'plain':
      if (!data.text && !input.text) throw new Error('Text is required');
      return String(data.text || input.text);

    case 'vcard':
    case 'contact':
      return createVCardPayload(data);

    case 'payment':
    case 'paystack':
    case 'flutterwave':
    case 'stripe':
    case 'app':
    case 'deeplink':
    case 'inventory':
    case 'product':
    case 'asset':
    case 'custom':
      return normalizeWebsiteUrl(data.url || data.link || data.destination);

    default:
      throw new Error(`Unsupported QR type: ${type}`);
  }
}

async function createQrDataUrl(payload, options = {}) {
  return QRCode.toDataURL(payload, {
    margin: options.margin ?? 1,
    width: options.width ?? 260,
    errorCorrectionLevel: options.errorCorrectionLevel || 'H',
    color: {
      dark: options.dark || '#0f172a',
      light: options.light || '#ffffff'
    }
  });
}

async function createQrPngBuffer(payload, options = {}) {
  return QRCode.toBuffer(payload, {
    margin: options.margin ?? 2,
    width: options.width ?? 1000,
    errorCorrectionLevel: options.errorCorrectionLevel || 'H',
    color: {
      dark: options.dark || '#000000',
      light: options.light || '#ffffff'
    }
  });
}

async function createBrandedQrPngBuffer(payload, options = {}) {
  const size = options.size || 1000;
  const accent = options.accent || '#14b8a6';
  const title = options.title || 'SCAN TO CONNECT';
  const caption = options.caption || '';
  const centerText = options.centerText || 'TAI';

  const qr = await createQrPngBuffer(payload, {
    width: Math.round(size * 0.72),
    margin: 2,
    errorCorrectionLevel: 'H',
    dark: options.dark || '#0f172a',
    light: '#ffffff'
  });

  const qrSize = Math.round(size * 0.72);
  const x = Math.round((size - qrSize) / 2);
  const y = Math.round(size * 0.18);

  const svg = `
  <svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
    <rect width="${size}" height="${size}" rx="${Math.round(size * 0.06)}" fill="#020617"/>
    <rect x="${Math.round(size * 0.035)}" y="${Math.round(size * 0.035)}" width="${Math.round(size * 0.93)}" height="${Math.round(size * 0.93)}" rx="${Math.round(size * 0.045)}" fill="#ffffff"/>
    <text x="${size / 2}" y="${Math.round(size * 0.105)}" text-anchor="middle" font-family="Arial" font-size="${Math.round(size * 0.045)}" font-weight="900" fill="${accent}">${title}</text>
    <rect x="${x - 18}" y="${y - 18}" width="${qrSize + 36}" height="${qrSize + 36}" rx="28" fill="#ffffff" stroke="${accent}" stroke-width="10"/>
    <circle cx="${size / 2}" cy="${y + qrSize / 2}" r="${Math.round(size * 0.075)}" fill="${accent}" stroke="#ffffff" stroke-width="12"/>
    <text x="${size / 2}" y="${y + qrSize / 2 + Math.round(size * 0.025)}" text-anchor="middle" font-family="Arial" font-size="${Math.round(size * 0.055)}" font-weight="900" fill="#ffffff">${centerText}</text>
    <text x="${size / 2}" y="${Math.round(size * 0.93)}" text-anchor="middle" font-family="Arial" font-size="${Math.round(size * 0.03)}" font-weight="800" fill="#0f172a">${caption}</text>
  </svg>`;

  return sharp(Buffer.from(svg))
    .composite([{ input: qr, left: x, top: y }])
    .png()
    .toBuffer();
}

async function createQr(input = {}, options = {}) {
  const payload = buildQrPayload(input);
  const pngBuffer = await createQrPngBuffer(payload, options);
  const dataUrl = await createQrDataUrl(payload, { ...options, width: options.previewWidth || 260 });

  return {
    success: true,
    type: input.type || input.kind || 'url',
    payload,
    pngBuffer,
    dataUrl
  };
}

module.exports = {
  normalizePhone,
  normalizeWhatsAppNumber: normalizePhone,
  normalizeWebsiteUrl,
  randomQrCode,
  createWhatsAppLink,
  createTelegramLink,
  createKakaoTalkLink,
  createEmailLink,
  createPhoneLink,
  createSmsLink,
  createWifiPayload,
  createVCardPayload,
  createMapsLink,
  createDynamicQrUrl,
  buildQrPayload,
  createQrDataUrl,
  createQrPngBuffer,
  createBrandedQrPngBuffer,
  createQr
};
