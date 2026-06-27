const sharp = require('sharp');
const QRCode = require('qrcode');
const { saveArtifact } = require('../artifactService');

function escapeXml(v = '') {
  return String(v || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function initials(name = 'TAI') {
  return String(name || 'TAI')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(w => w[0]?.toUpperCase())
    .join('') || 'TAI';
}

function vcardPayload(identity = {}) {
  return [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${identity.businessName || ''}`,
    `ORG:${identity.businessName || ''}`,
    `TEL:${identity.phone || ''}`,
    `EMAIL:${identity.email || ''}`,
    `ADR:;;${identity.address || ''}`,
    `URL:${identity.website || ''}`,
    'END:VCARD'
  ].join('\n');
}

async function generateBusinessVCardPNG(identity = {}, options = {}) {
  const width = 1050;
  const height = 600;
  const showTaitai = options.showTaitai !== false;

  const name = identity.businessName || 'Your Business';
  const phone = identity.phone || '';
  const email = identity.email || '';
  const address = identity.address || '';
  const website = identity.website || '';

  const qrDataUrl = await QRCode.toDataURL(vcardPayload(identity), {
    margin: 1,
    width: 210,
    color: {
      dark: '#0f172a',
      light: '#ffffff'
    }
  });

  const promo = 'created with TAITAI  •  send TAITAI to WhatsApp +234 912 693 9402';

  const svg = `
  <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
    <style>
      .name { font-family: Arial, sans-serif; font-size: 48px; font-weight: 800; fill: #0f172a; }
      .label { font-family: Arial, sans-serif; font-size: 24px; font-weight: 700; fill: #0f766e; }
      .text { font-family: Arial, sans-serif; font-size: 25px; fill: #475569; }
      .promo { font-family: Arial, sans-serif; font-size: 20px; font-weight: 700; fill: #0d9488; }
      .small { font-family: Arial, sans-serif; font-size: 18px; fill: #64748b; }
    </style>

    <rect width="1050" height="600" rx="34" fill="#ffffff"/>
    <rect x="0" y="0" width="1050" height="12" fill="#0f766e"/>
    <rect x="0" y="12" width="1050" height="8" fill="#d4af37"/>

    <circle cx="145" cy="170" r="72" fill="#0f766e"/>
    <text x="145" y="190" text-anchor="middle" font-family="Arial" font-size="42" font-weight="800" fill="#ffffff">${escapeXml(initials(name))}</text>

    <text x="255" y="135" class="name">${escapeXml(name).slice(0, 30)}</text>
    <text x="255" y="190" class="label">Business Contact Card</text>

    <text x="255" y="260" class="text">Phone: ${escapeXml(phone)}</text>
    <text x="255" y="305" class="text">Email: ${escapeXml(email)}</text>
    <text x="255" y="350" class="text">Address: ${escapeXml(address).slice(0, 48)}</text>
    ${website ? `<text x="255" y="395" class="text">Website: ${escapeXml(website)}</text>` : ''}

    <rect x="760" y="135" width="230" height="230" rx="18" fill="#ffffff" stroke="#e2e8f0"/>
    <image href="${qrDataUrl}" x="770" y="145" width="210" height="210"/>
    <text x="875" y="398" text-anchor="middle" class="small">Scan to save contact</text>

    ${showTaitai ? `
    <rect x="0" y="545" width="1050" height="55" fill="#f8fafc"/>
    <text x="525" y="580" text-anchor="middle" class="promo">${escapeXml(promo)}</text>
    ` : ''}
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
  vcardPayload
};
