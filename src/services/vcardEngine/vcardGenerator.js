const sharp = require('sharp');
const QRCode = require('qrcode');
const axios = require('axios');
const { saveArtifact } = require('../artifactService');

function escapeXml(v = '') {
  return String(v || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function dataOf(identity = {}) {
  return identity.data || identity.profileData || {};
}

function initials(name = '') {
  const clean = String(name || '').trim();
  if (!clean) return 'TAI';
  return clean
    .split(/\s+/)
    .slice(0, 2)
    .map(w => w[0]?.toUpperCase())
    .filter(Boolean)
    .join('');
}

function cleanHex(value, fallback = '#14b8a6') {
  const raw = String(value || '').trim();
  return /^#[0-9a-f]{6}$/i.test(raw) ? raw : fallback;
}

function theme(identity = {}) {
  const data = dataOf(identity);
  return {
    accent: cleanHex(data.brand_color || identity.brandColor || '#14b8a6'),
    gold: '#facc15',
    bg: '#020617',
    panel: '#031f1b'
  };
}

function normalizeWhatsAppNumber(value = '') {
  let raw = String(value || '').trim();
  if (!raw) return null;

  raw = raw.replace(/\s+/g, '');

  if (raw.startsWith('+')) return raw.replace(/\D/g, '');
  if (raw.startsWith('00')) return raw.slice(2).replace(/\D/g, '');

  let n = raw.replace(/\D/g, '');
  if (n.startsWith('0')) n = '234' + n.slice(1);
  return n || null;
}

function formatIntlNumber(value = '') {
  const n = normalizeWhatsAppNumber(value);
  if (!n) return null;

  if (n.startsWith('234') && n.length === 13) {
    return `+234 ${n.slice(3, 6)} ${n.slice(6, 9)} ${n.slice(9)}`;
  }

  return `+${n}`;
}

function whatsappNumber(identity = {}) {
  const data = dataOf(identity);
  return data.whatsapp || data.business_whatsapp || identity.phone || null;
}

function vcardPayload(identity = {}) {
  const name = String(identity.businessName || 'TAI Business Card').slice(0, 60);

  return [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${name}`,
    `ORG:${name}`,
    identity.phone ? `TEL:${identity.phone}` : '',
    identity.email ? `EMAIL:${identity.email}` : '',
    identity.website ? `URL:${identity.website}` : '',
    'END:VCARD'
  ].filter(Boolean).join('\n');
}

function businessWhatsappLink(identity = {}) {
  const n = normalizeWhatsAppNumber(whatsappNumber(identity));
  if (!n) return vcardPayload(identity);

  const msg = encodeURIComponent(
    `Hello ${identity.businessName || 'there'}, I found your digital business profile powered by TAI247.com.`
  );

  return `https://wa.me/${n}?text=${msg}`;
}

function completion(identity = {}) {
  const data = dataOf(identity);

  const checks = [
    identity.businessName,
    identity.phone,
    data.whatsapp,
    identity.address,
    identity.email,
    identity.website,
    data.business_type,
    data.business_note,
    identity.logoUrl
  ];

  const done = checks.filter(Boolean).length;

  return {
    done,
    total: checks.length,
    percent: Math.round((done / checks.length) * 100)
  };
}

function text(v, fallback = '') {
  return String(v || fallback || '').trim();
}

async function imageUrlToDataUri(url) {
  if (!url) return null;

  try {
    const res = await axios.get(url, {
      responseType: 'arraybuffer',
      timeout: 7000,
      maxContentLength: 6 * 1024 * 1024
    });

    const png = await sharp(Buffer.from(res.data))
      .rotate()
      .flatten({ background: '#ffffff' })
      .trim({ background: '#ffffff', threshold: 26 })
      .resize(230, 230, {
        fit: 'contain',
        background: { r: 255, g: 255, b: 255, alpha: 1 }
      })
      .png()
      .toBuffer();

    return `data:image/png;base64,${png.toString('base64')}`;
  } catch (_) {
    return null;
  }
}

function rowSvg({ y, icon, label, value, accent }) {
  if (!value) return '';

  return `
    <text x="145" y="${y}" font-family="Arial" font-size="27" font-weight="900" fill="${accent}">${escapeXml(icon)}</text>
    <text x="205" y="${y}" font-family="Arial" font-size="18" font-weight="900" fill="#dbeafe">${escapeXml(label.toUpperCase())}</text>
    <line x1="365" y1="${y - 26}" x2="365" y2="${y + 9}" stroke="${accent}" stroke-width="2" opacity="0.85"/>
    <text x="410" y="${y}" font-family="Arial" font-size="24" font-weight="800" fill="#ffffff">${escapeXml(value).slice(0, 43)}</text>
    <line x1="205" y1="${y + 22}" x2="840" y2="${y + 22}" stroke="${accent}" stroke-width="1" opacity="0.26"/>
  `;
}

async function generateBusinessVCardPNG(identity = {}, options = {}) {
  const data = dataOf(identity);
  const t = theme(identity);
  const brandRemoved = !!data.branding_removed;

  const width = 1400;
  const height = 820;

  const name = text(identity.businessName, 'Your Business Name');
  const businessType = text(data.business_type, 'Business profile');
  const phone = text(identity.phone);
  const whatsapp = formatIntlNumber(whatsappNumber(identity));
  const email = text(identity.email);
  const address = text(identity.address);
  const website = text(identity.website);
  const note = text(data.business_note);

  const logoDataUrl = await imageUrlToDataUri(identity.logoUrl);

  const qrDataUrl = await QRCode.toDataURL(businessWhatsappLink(identity), {
    margin: 1,
    width: 240,
    errorCorrectionLevel: 'M',
    color: { dark: '#0f172a', light: '#ffffff' }
  });

  const promoBlock = brandRemoved ? '' : `
    <rect x="1035" y="420" width="310" height="250" rx="24" fill="#031f1b" stroke="${t.accent}" stroke-width="2"/>
    <circle cx="1080" cy="480" r="32" fill="none" stroke="${t.gold}" stroke-width="3"/>
    <text x="1080" y="494" text-anchor="middle" font-family="Arial" font-size="34" fill="${t.gold}">🎁</text>

    <text x="1132" y="462" font-family="Arial" font-size="25" font-weight="900" fill="${t.gold}">POWERED BY TAI</text>
    <text x="1132" y="495" font-family="Arial" font-size="18" fill="#ffffff">Create professional</text>
    <text x="1132" y="525" font-family="Arial" font-size="17" fill="#d1fae5">✓ Receipts</text>
    <text x="1132" y="552" font-family="Arial" font-size="17" fill="#d1fae5">✓ Invoices</text>
    <text x="1132" y="579" font-family="Arial" font-size="17" fill="#d1fae5">✓ Quotations</text>
    <text x="1132" y="606" font-family="Arial" font-size="17" fill="#d1fae5">✓ QR Codes &amp; More</text>

    <line x1="1075" y1="625" x2="1310" y2="625" stroke="${t.accent}" stroke-width="1" opacity="0.45"/>
    <text x="1195" y="653" text-anchor="middle" font-family="Arial" font-size="18" font-weight="900" fill="#ffffff">REMOVE THIS BRANDING</text>
    <rect x="1105" y="665" width="180" height="38" rx="19" fill="${t.gold}"/>
    <text x="1195" y="692" text-anchor="middle" font-family="Arial" font-size="22" font-weight="900" fill="#111827">FROM ₦500</text>
  `;

  const footer = brandRemoved ? '' : `
    <rect x="0" y="700" width="${width}" height="120" fill="#020617" opacity="0.88"/>
    <line x1="0" y1="700" x2="${width}" y2="700" stroke="${t.accent}" stroke-width="2"/>

    <circle cx="95" cy="760" r="38" fill="none" stroke="${t.accent}" stroke-width="4"/>
    <text x="95" y="774" text-anchor="middle" font-family="Arial" font-size="32" font-weight="900" fill="${t.accent}">TAI</text>

    <text x="155" y="747" font-family="Arial" font-size="24" font-weight="900" fill="${t.accent}">Powered by TAI</text>
    <text x="155" y="782" font-family="Arial" font-size="18" fill="#ffffff">Your Business Assistant on WhatsApp</text>

    <line x1="555" y1="725" x2="555" y2="790" stroke="${t.accent}" stroke-width="1.5"/>
    <text x="600" y="747" font-family="Arial" font-size="20" fill="#ffffff">Send TAITAI to WhatsApp</text>
    <text x="600" y="785" font-family="Arial" font-size="28" font-weight="900" fill="#ffffff">+234 912 693 9402</text>

    <line x1="965" y1="725" x2="965" y2="790" stroke="${t.accent}" stroke-width="1.5"/>
    <text x="1010" y="746" font-family="Arial" font-size="18" fill="#ffffff">FOR INVOICE, LEDGER, RECEIPT</text>
    <text x="1010" y="777" font-family="Arial" font-size="18" fill="#ffffff">AND CARD — ALL ON YOUR <tspan fill="${t.accent}" font-weight="900">WHATSAPP</tspan></text>
  `;

  const noteRow = note
    ? rowSvg({ y: 660, icon: '✦', label: 'Note', value: note, accent: t.accent })
    : '';

  const svg = `
  <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#010914"/>
        <stop offset="52%" stop-color="#031827"/>
        <stop offset="100%" stop-color="#052f35"/>
      </linearGradient>
      <filter id="glow">
        <feDropShadow dx="0" dy="0" stdDeviation="8" flood-color="${t.accent}" flood-opacity="0.55"/>
      </filter>
      <filter id="cardShadow">
        <feDropShadow dx="0" dy="12" stdDeviation="18" flood-color="#000000" flood-opacity="0.45"/>
      </filter>
      <clipPath id="logoCircle">
        <circle cx="205" cy="295" r="112"/>
      </clipPath>
    </defs>

    <rect width="${width}" height="${height}" rx="38" fill="url(#bg)" filter="url(#cardShadow)"/>
    <rect x="18" y="18" width="${width - 36}" height="${height - 36}" rx="34" fill="none" stroke="#d4af37" stroke-width="3" opacity="0.55"/>

    <text x="58" y="74" font-family="Arial" font-size="35" font-weight="900" fill="${t.gold}">DIGITAL BUSINESS PROFILE</text>

    <rect x="58" y="94" width="365" height="38" rx="10" fill="#031f1b" stroke="${t.accent}" stroke-width="1.6"/>
    <text x="82" y="120" font-family="Arial" font-size="21" font-weight="900" fill="${t.accent}">✓ VERIFIED BUSINESS PROFILE</text>

    <circle cx="205" cy="295" r="122" fill="#ffffff" stroke="${t.accent}" stroke-width="5" filter="url(#glow)"/>
    ${
      logoDataUrl
        ? `<image href="${logoDataUrl}" x="93" y="183" width="224" height="224" clip-path="url(#logoCircle)"/>`
        : `<circle cx="205" cy="295" r="112" fill="#0f766e"/><text x="205" y="322" text-anchor="middle" font-family="Arial" font-size="58" font-weight="900" fill="#ffffff">${escapeXml(initials(name))}</text>`
    }

    <text x="385" y="250" font-family="Arial" font-size="51" font-weight="900" fill="#ffffff">${escapeXml(name).slice(0, 28)}</text>
    <text x="385" y="306" font-family="Arial" font-size="23" font-weight="800" fill="${t.accent}">${escapeXml(businessType).slice(0, 52)}</text>

    ${rowSvg({ y: 420, icon: '☎', label: 'Phone', value: phone, accent: t.accent })}
    ${rowSvg({ y: 470, icon: '☘', label: 'WhatsApp', value: whatsapp, accent: t.accent })}
    ${rowSvg({ y: 520, icon: '✉', label: 'Email', value: email, accent: t.accent })}
    ${rowSvg({ y: 570, icon: '⌖', label: 'Address', value: address, accent: t.accent })}
    ${rowSvg({ y: 620, icon: '🌐', label: 'Website', value: website, accent: t.accent })}
    ${noteRow}

    <rect x="1035" y="70" width="310" height="305" rx="24" fill="#031f1b" stroke="${t.accent}" stroke-width="2"/>
    <text x="1190" y="112" text-anchor="middle" font-family="Arial" font-size="24" font-weight="900" fill="${t.accent}">SCAN TO CHAT</text>
    <rect x="1105" y="135" width="170" height="170" rx="18" fill="#ffffff"/>
    <image href="${qrDataUrl}" x="1115" y="145" width="150" height="150"/>
    <circle cx="1190" cy="220" r="29" fill="${t.accent}" opacity="0.92"/>
    <text x="1190" y="232" text-anchor="middle" font-family="Arial" font-size="28" font-weight="900" fill="#ffffff">☎</text>
    <text x="1190" y="333" text-anchor="middle" font-family="Arial" font-size="17" fill="#ffffff">Scan to WhatsApp</text>

    ${promoBlock}
    ${footer}
  </svg>`;

  const buffer = await sharp(Buffer.from(svg)).png().toBuffer();

  return saveArtifact({
    buffer,
    agent: 'vcard',
    type: 'png',
    ext: 'png'
  });
}

module.exports = {
  generateBusinessVCardPNG,
  vcardPayload,
  completion
};
