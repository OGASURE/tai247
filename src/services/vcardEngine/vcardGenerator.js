const sharp = require('sharp');
const axios = require('axios');
const { createQrDataUrl } = require('../qrEngine/qrGenerator');
const { saveArtifact } = require('../artifactService');

function escapeXml(v = '') {
  return String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function dataOf(identity = {}) { return identity.data || identity.profileData || {}; }
function cleanHex(v, fb = '#14b8a6') { return /^#[0-9a-f]{6}$/i.test(String(v || '').trim()) ? String(v).trim() : fb; }
function initials(name = '') {
  return String(name || 'TAI').trim().split(/\s+/).slice(0, 2).map(w => w[0]?.toUpperCase()).join('') || 'TAI';
}
function normalizeWhatsAppNumber(value = '') {
  let raw = String(value || '').trim().replace(/\s+/g, '');
  if (!raw) return null;
  if (raw.startsWith('+')) return raw.replace(/\D/g, '');
  if (raw.startsWith('00')) return raw.slice(2).replace(/\D/g, '');
  let n = raw.replace(/\D/g, '');
  if (n.startsWith('0')) n = '234' + n.slice(1);
  return n || null;
}
function whatsappNumber(identity = {}) {
  const d = dataOf(identity);
  return d.whatsapp || d.business_whatsapp || identity.phone || null;
}
function formatIntlNumber(value = '') {
  const n = normalizeWhatsAppNumber(value);
  if (!n) return null;
  if (n.startsWith('234') && n.length === 13) return `+234 ${n.slice(3, 6)} ${n.slice(6, 9)} ${n.slice(9)}`;
  return `+${n}`;
}
function vcardPayload(identity = {}) {
  const name = String(identity.businessName || 'TAI Business Card').slice(0, 60);
  return ['BEGIN:VCARD','VERSION:3.0',`FN:${name}`,`ORG:${name}`,identity.phone ? `TEL:${identity.phone}` : '',identity.email ? `EMAIL:${identity.email}` : '',identity.website ? `URL:${identity.website}` : '','END:VCARD'].filter(Boolean).join('\n');
}
function businessWhatsappLink(identity = {}) {
  const n = normalizeWhatsAppNumber(whatsappNumber(identity));
  if (!n) return vcardPayload(identity);
  const msg = encodeURIComponent(`Hello ${identity.businessName || 'there'}, I found your digital business profile.`);
  return `https://wa.me/${n}?text=${msg}`;
}
function completion(identity = {}) {
  const d = dataOf(identity);
  const checks = [identity.businessName, identity.phone, d.whatsapp, identity.address, identity.email, identity.website, d.business_type, d.business_note, identity.logoUrl];
  const done = checks.filter(Boolean).length;
  return { done, total: checks.length, percent: Math.round((done / checks.length) * 100) };
}
async function imageUrlToDataUri(url) {
  if (!url) return null;
  try {
    const res = await axios.get(url, { responseType: 'arraybuffer', timeout: 7000, maxContentLength: 6 * 1024 * 1024 });
    const png = await sharp(Buffer.from(res.data))
      .rotate()
      .flatten({ background: '#ffffff' })
      .trim({ background: '#ffffff', threshold: 26 })
      .resize(250, 250, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 1 } })
      .png()
      .toBuffer();
    return `data:image/png;base64,${png.toString('base64')}`;
  } catch (_) { return null; }
}
function rowSvg({ y, icon, label, value, accent }) {
  if (!value) return '';
  return `
    <rect x="72" y="${y - 31}" width="48" height="48" rx="10" fill="#031f1b" stroke="${accent}" stroke-width="1.3"/>
    <text x="96" y="${y}" text-anchor="middle" font-family="Arial" font-size="24" font-weight="900" fill="${accent}">${escapeXml(icon)}</text>
    <text x="150" y="${y}" font-family="Arial" font-size="20" font-weight="800" fill="#d1d5db">${escapeXml(label.toUpperCase())}</text>
    <line x1="345" y1="${y - 32}" x2="345" y2="${y + 14}" stroke="${accent}" stroke-width="2"/>
    <text x="390" y="${y}" font-family="Arial" font-size="27" font-weight="700" fill="#ffffff">${escapeXml(value).slice(0, 45)}</text>
    <line x1="150" y1="${y + 25}" x2="950" y2="${y + 25}" stroke="${accent}" stroke-width="1" opacity="0.20"/>
  `;
}
async function generateBusinessVCardPNG(identity = {}, options = {}) {
  const d = dataOf(identity);
  const accent = cleanHex(d.brand_color || identity.brandColor || '#14b8a6');
  const gold = '#facc15';
  const brandRemoved = !!d.branding_removed;

  const width = 1600;
  const height = brandRemoved ? 760 : 1000;

  const name = String(identity.businessName || 'Your Business Name').trim();
  const businessType = String(d.business_type || 'Business profile').trim();
  const ownerName = String(d.owner_name || d.contact_person || d.manager_name || '').trim();
  const ownerTitle = String(d.owner_title || d.position || d.role || '').trim();

  const phone = identity.phone || null;
  const email = identity.email || null;
  const address = identity.address || null;
  const website = identity.website || null;
  const note = d.business_note || null;

  const logoDataUrl = await imageUrlToDataUri(identity.logoUrl);
  const qrDataUrl = await createQrDataUrl(businessWhatsappLink(identity), {
    margin: 1,
    width: 260,
    errorCorrectionLevel: 'H',
    dark: '#0f172a',
    light: '#ffffff'
  });

  const footer = brandRemoved ? '' : `
    <line x1="0" y1="760" x2="${width}" y2="760" stroke="#ffffff" stroke-width="1" opacity="0.55"/>
    <rect x="0" y="760" width="${width}" height="150" fill="#020617" opacity="0.88"/>

    <text x="70" y="845" font-family="Arial" font-size="58" font-weight="900" font-style="italic" fill="#ffffff">TAI</text>
    <path d="M58 865 C140 910, 235 865, 255 805" fill="none" stroke="${accent}" stroke-width="5"/>
    <circle cx="230" cy="790" r="8" fill="${accent}"/>
    <path d="M245 770 L255 800 L285 790 L260 810 L273 840 L245 820 L220 840 L232 810 L207 790 L237 800 Z" fill="${accent}"/>

    <text x="285" y="815" font-family="Arial" font-size="24" font-weight="900" fill="${accent}">AI BUSINESS ASSISTANT</text>
    <text x="285" y="850" font-family="Arial" font-size="19" fill="#ffffff">Everything your business needs,</text>
    <text x="285" y="878" font-family="Arial" font-size="19" fill="#ffffff">right on WhatsApp.</text>

    <line x1="585" y1="785" x2="585" y2="890" stroke="#ffffff" opacity="0.45"/>
    <line x1="725" y1="785" x2="725" y2="890" stroke="#ffffff" opacity="0.45"/>
    <line x1="870" y1="785" x2="870" y2="890" stroke="#ffffff" opacity="0.45"/>
    <line x1="1020" y1="785" x2="1020" y2="890" stroke="#ffffff" opacity="0.45"/>
    <line x1="1190" y1="785" x2="1190" y2="890" stroke="#ffffff" opacity="0.45"/>
    <line x1="1345" y1="785" x2="1345" y2="890" stroke="#ffffff" opacity="0.45"/>

    <text x="655" y="820" text-anchor="middle" font-family="Arial" font-size="32" fill="${accent}">▤</text>
    <text x="655" y="875" text-anchor="middle" font-family="Arial" font-size="16" fill="#ffffff">RECEIPTS</text>

    <text x="800" y="820" text-anchor="middle" font-family="Arial" font-size="32" fill="${accent}">▧</text>
    <text x="800" y="875" text-anchor="middle" font-family="Arial" font-size="16" fill="#ffffff">INVOICES</text>

    <text x="945" y="820" text-anchor="middle" font-family="Arial" font-size="32" fill="${accent}">▧</text>
    <text x="945" y="875" text-anchor="middle" font-family="Arial" font-size="16" fill="#ffffff">QUOTATIONS</text>

    <text x="1110" y="820" text-anchor="middle" font-family="Arial" font-size="32" fill="${accent}">▥</text>
    <text x="1110" y="865" text-anchor="middle" font-family="Arial" font-size="15" fill="#ffffff">BUSINESS</text>
    <text x="1110" y="888" text-anchor="middle" font-family="Arial" font-size="15" fill="#ffffff">RECORDS</text>

    <text x="1270" y="820" text-anchor="middle" font-family="Arial" font-size="32" fill="${accent}">▣</text>
    <text x="1270" y="875" text-anchor="middle" font-family="Arial" font-size="16" fill="#ffffff">BUSINESS CARDS</text>

    <text x="1418" y="820" text-anchor="middle" font-family="Arial" font-size="32" fill="${accent}">▦</text>
    <text x="1418" y="875" text-anchor="middle" font-family="Arial" font-size="16" fill="#ffffff">QR CODES</text>

    <line x1="0" y1="910" x2="${width}" y2="910" stroke="#ffffff" stroke-width="1" opacity="0.45"/>
    <rect x="0" y="910" width="${width}" height="90" fill="#010914" opacity="0.95"/>

    <text x="70" y="965" font-family="Arial" font-size="25" fill="${accent}">◎</text>
    <text x="115" y="965" font-family="Arial" font-size="24" fill="#ffffff">tai247.com</text>

    <text x="430" y="965" font-family="Arial" font-size="28" fill="${accent}">☘</text>
    <text x="480" y="965" font-family="Arial" font-size="22" fill="#ffffff">Send TAITAI to WhatsApp</text>
    <text x="780" y="965" font-family="Arial" font-size="30" font-weight="900" fill="${accent}">+234 912 693 9402</text>

    <rect x="1155" y="925" width="335" height="58" rx="14" fill="#031f1b" stroke="${gold}" stroke-width="1.6"/>
    <text x="1205" y="947" font-family="Arial" font-size="15" font-weight="900" fill="${gold}">REMOVE TAI BRANDING</text>
    <text x="1205" y="970" font-family="Arial" font-size="15" fill="#ffffff">Reply REMOVE BRANDING from ₦500</text>
    <text x="1515" y="958" font-family="Arial" font-size="34" fill="#ffffff">✂</text>
  `;

  const svg = `
  <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#010914"/>
        <stop offset="55%" stop-color="#031827"/>
        <stop offset="100%" stop-color="#052f35"/>
      </linearGradient>
      <filter id="glow"><feDropShadow dx="0" dy="0" stdDeviation="8" flood-color="${accent}" flood-opacity="0.65"/></filter>
      <filter id="shadow"><feDropShadow dx="0" dy="12" stdDeviation="18" flood-color="#000000" flood-opacity="0.55"/></filter>
      <clipPath id="logoCircle"><circle cx="212" cy="292" r="128"/></clipPath>
    </defs>

    <rect width="${width}" height="${height}" rx="38" fill="url(#bg)" filter="url(#shadow)"/>
    <rect x="14" y="14" width="${width - 28}" height="${height - 28}" rx="32" fill="none" stroke="${accent}" stroke-width="2"/>

    <text x="58" y="73" font-family="Arial" font-size="30" letter-spacing="11" font-weight="800" fill="${accent}">DIGITAL BUSINESS PROFILE</text>
    <rect x="58" y="94" width="320" height="43" rx="20" fill="#031f1b" stroke="${accent}" stroke-width="1.7"/>
    <text x="82" y="124" font-family="Arial" font-size="20" font-weight="900" fill="${accent}">☑ VERIFIED BUSINESS</text>

    <circle cx="212" cy="292" r="137" fill="#061b1f" stroke="#ffffff" stroke-width="5" filter="url(#glow)"/>
    ${
      logoDataUrl
        ? `<circle cx="212" cy="292" r="128" fill="#ffffff"/><image href="${logoDataUrl}" x="84" y="164" width="256" height="256" clip-path="url(#logoCircle)"/>`
        : `<text x="212" y="335" text-anchor="middle" font-family="Arial" font-size="86" font-weight="900" fill="#ffffff">${escapeXml(initials(name))}</text><path d="M235 235 C250 225,260 226,275 224 C266 242,250 248,234 244 Z" fill="${accent}"/>`
    }

    <text x="390" y="270" font-family="Arial" font-size="64" font-weight="900" fill="#ffffff">${escapeXml(name).slice(0, 26)}<tspan fill="${accent}">.</tspan></text>
    <text x="390" y="325" font-family="Arial" font-size="25" fill="#ffffff">We invest in businesses — <tspan fill="${accent}">${escapeXml(businessType).slice(0, 35)}</tspan></text>

    ${rowSvg({ y: 470, icon: '☎', label: 'Phone', value: phone, accent })}
    ${rowSvg({ y: 535, icon: '✉', label: 'Email', value: email, accent })}
    ${rowSvg({ y: 600, icon: '●', label: 'Address', value: address, accent })}
    ${rowSvg({ y: 665, icon: '◎', label: 'Website', value: website, accent })}
    ${note ? rowSvg({ y: 730, icon: '★', label: 'Note', value: note, accent }) : ''}

    ${ownerName ? `<line x1="970" y1="45" x2="970" y2="155" stroke="#ffffff" opacity="0.55"/><text x="1110" y="85" font-family="Arial" font-size="40" font-weight="900" fill="#ffffff">${escapeXml(ownerName).slice(0, 25)}</text><text x="1112" y="122" font-family="Arial" font-size="25" fill="${accent}">${escapeXml(ownerTitle || 'Director').slice(0, 25)}</text><line x1="1112" y1="145" x2="1195" y2="145" stroke="${accent}" stroke-width="3"/>` : ''}

    <rect x="1040" y="180" width="430" height="450" rx="28" fill="#031f1b" stroke="${accent}" stroke-width="1.8"/>
    <text x="1255" y="230" text-anchor="middle" font-family="Arial" font-size="29" font-weight="900" fill="${accent}">SCAN TO CONNECT</text>
    <rect x="1132" y="258" width="245" height="245" rx="20" fill="#ffffff"/>
    <image href="${qrDataUrl}" x="1147" y="273" width="215" height="215"/>
    <circle cx="1255" cy="380" r="42" fill="${accent}" stroke="#ffffff" stroke-width="7"/>
    <text x="1255" y="394" text-anchor="middle" font-family="Arial" font-size="40" font-weight="900" fill="#ffffff">☎</text>
    <text x="1255" y="545" text-anchor="middle" font-family="Arial" font-size="24" fill="#ffffff">Scan to Save Contact</text>
    <text x="1255" y="578" text-anchor="middle" font-family="Arial" font-size="24" fill="#ffffff">&amp; Chat on WhatsApp</text>
    <rect x="1090" y="607" width="330" height="54" rx="27" fill="${accent}"/>
    <text x="1255" y="643" text-anchor="middle" font-family="Arial" font-size="25" font-weight="900" fill="#ffffff">SCAN TO CONNECT</text>

    ${footer}
  </svg>`;

  const buffer = await sharp(Buffer.from(svg)).png().toBuffer();
  return saveArtifact({ buffer, agent: 'vcard', type: 'png', ext: 'png' });
}

module.exports = { generateBusinessVCardPNG, vcardPayload, completion };
