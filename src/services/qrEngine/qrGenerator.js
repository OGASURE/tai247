const QRCode = require('qrcode');

function normalizeWhatsAppNumber(value = '') {
  let raw = String(value || '').trim().replace(/\s+/g, '');
  if (!raw) return null;

  if (raw.startsWith('+')) return raw.replace(/\D/g, '');
  if (raw.startsWith('00')) return raw.slice(2).replace(/\D/g, '');

  let n = raw.replace(/\D/g, '');

  // Local Nigerian fallback for 0xxxxxxxxxx.
  // International users should supply +countrycode.
  if (n.startsWith('0')) n = '234' + n.slice(1);

  return n || null;
}

function createWhatsAppLink({ phone, message = '' }) {
  const n = normalizeWhatsAppNumber(phone);
  if (!n) throw new Error('Invalid WhatsApp number');

  const suffix = message ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${n}${suffix}`;
}

function createEmailLink({ email, subject = '', body = '' }) {
  if (!email) throw new Error('Email is required');

  const params = new URLSearchParams();
  if (subject) params.set('subject', subject);
  if (body) params.set('body', body);

  const q = params.toString();
  return `mailto:${email}${q ? `?${q}` : ''}`;
}

function createPhoneLink({ phone }) {
  const n = normalizeWhatsAppNumber(phone);
  if (!n) throw new Error('Invalid phone number');
  return `tel:+${n}`;
}

function normalizeWebsiteUrl(url = '') {
  const clean = String(url || '').trim();
  if (!clean) throw new Error('Website URL is required');
  if (/^https?:\/\//i.test(clean)) return clean;
  return `https://${clean}`;
}

async function createQrDataUrl(payload, options = {}) {
  return QRCode.toDataURL(payload, {
    margin: options.margin ?? 1,
    width: options.width ?? 260,
    errorCorrectionLevel: options.errorCorrectionLevel || 'M',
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

async function createWhatsAppQrDataUrl({ phone, message = '', ...options }) {
  return createQrDataUrl(createWhatsAppLink({ phone, message }), options);
}

async function createWebsiteQrDataUrl({ url, ...options }) {
  return createQrDataUrl(normalizeWebsiteUrl(url), options);
}

async function createPhoneQrDataUrl({ phone, ...options }) {
  return createQrDataUrl(createPhoneLink({ phone }), options);
}

async function createEmailQrDataUrl({ email, subject = '', body = '', ...options }) {
  return createQrDataUrl(createEmailLink({ email, subject, body }), options);
}

async function createTextQrDataUrl({ text, ...options }) {
  if (!text) throw new Error('Text is required');
  return createQrDataUrl(String(text), options);
}

module.exports = {
  normalizeWhatsAppNumber,
  createWhatsAppLink,
  createEmailLink,
  createPhoneLink,
  normalizeWebsiteUrl,
  createQrDataUrl,
  createQrPngBuffer,
  createWhatsAppQrDataUrl,
  createWebsiteQrDataUrl,
  createPhoneQrDataUrl,
  createEmailQrDataUrl,
  createTextQrDataUrl
};
