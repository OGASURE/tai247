const sharp = require('sharp');
const QRCode = require('qrcode');
const { saveArtifact } = require('../artifactService');

function escapeXml(v = '') {
  return String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function initials(name = '') {
  const clean = String(name || '').trim();
  if (!clean) return 'TAI';
  return clean.split(/\s+/).slice(0, 2).map(w => w[0].toUpperCase()).join('');
}

function dataOf(identity = {}) {
  return identity.data || identity.profileData || {};
}

function vcardPayload(identity = {}) {
  const name = String(identity.businessName || 'TAI Business Card').slice(0, 60);
  const phone = String(identity.phone || '').slice(0, 30);
  return [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${name}`,
    `ORG:${name}`,
    phone ? `TEL:${phone}` : '',
    'END:VCARD'
  ].filter(Boolean).join('\\n');
}

function completion(identity = {}) {
  const data = dataOf(identity);
  const checks = [
    identity.businessName,
    identity.phone,
    identity.address,
    identity.email,
    identity.website,
    data.business_type,
    data.business_note,
    identity.logoUrl
  ];
  const done = checks.filter(Boolean).length;
  return { done, total: checks.length, percent: Math.round((done / checks.length) * 100) };
}

function field(value, waitingText) {
  if (value) return { text: String(value), ok: true };
  return { text: waitingText, ok: false };
}

function rowSvg({ x, y, icon, label, item, changed }) {
  const valueColor = item.ok ? '#ffffff' : '#94a3b8';
  const status = item.ok ? '✓' : '○';
  const statusColor = item.ok ? '#22c55e' : '#64748b';

  return `
    <text x="${x}" y="${y}" font-family="Arial" font-size="22" fill="#5eead4">${icon}</text>
    <text x="${x + 42}" y="${y}" font-family="Arial" font-size="18" font-weight="800" fill="#cbd5e1">${escapeXml(label)}</text>
    <text x="${x + 160}" y="${y}" font-family="Arial" font-size="23" font-weight="${item.ok ? 700 : 500}" fill="${valueColor}">${escapeXml(item.text).slice(0, 44)}</text>
    <text x="${x + 720}" y="${y}" font-family="Arial" font-size="24" font-weight="900" fill="${statusColor}">${status}</text>
    ${changed ? `<text x="${x + 585}" y="${y}" font-family="Arial" font-size="15" font-weight="900" fill="#facc15">JUST ADDED</text>` : ''}
  `;
}

async function generateBusinessVCardPNG(identity = {}, options = {}) {
  const previewMode = !!options.previewMode;
  const changedKey = options.changedKey || null;
  const nextLabel = options.nextLabel || null;

  const width = 1050;
  const height = 600;
  const data = dataOf(identity);
  const score = completion(identity);
  const barWidth = Math.round((score.percent / 100) * 560);

  const name = field(identity.businessName, 'Your business name');
  const phone = field(identity.phone, 'Reply with 080xxxxxxxx');
  const email = field(identity.email, 'Waiting...');
  const address = field(identity.address, 'Waiting...');
  const website = field(identity.website, 'Waiting...');
  const businessType = field(data.business_type, 'Business type');
  const note = field(data.business_note, 'What you do');

  const qrDataUrl = await QRCode.toDataURL(vcardPayload(identity), {
    margin: 1,
    width: 145,
    color: { dark: '#0f172a', light: '#ffffff' }
  });

  const showProgress = previewMode && score.percent < 100;
  const watermark = 'TAI • send TAITAI to WhatsApp +234 912 693 9402';

  const svg = `
  <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#07111f"/>
        <stop offset="55%" stop-color="#0f172a"/>
        <stop offset="100%" stop-color="#062f3d"/>
      </linearGradient>
      <linearGradient id="bar" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#a855f7"/>
        <stop offset="55%" stop-color="#06b6d4"/>
        <stop offset="100%" stop-color="#22c55e"/>
      </linearGradient>
    </defs>

    <rect width="${width}" height="${height}" rx="42" fill="url(#bg)"/>
    <rect x="24" y="24" width="${width - 48}" height="${height - 48}" rx="34" fill="#ffffff" opacity="0.055" stroke="#d4af37" stroke-width="3"/>

    <text x="58" y="68" font-family="Arial" font-size="25" font-weight="900" fill="#facc15">${showProgress ? 'LIVE BUSINESS CARD' : 'DIGITAL BUSINESS CARD'}</text>
    <text x="760" y="68" font-family="Arial" font-size="24" font-weight="900" fill="#ffffff">${showProgress ? `${score.percent}% COMPLETE` : 'READY TO SHARE'}</text>

    ${showProgress ? `
      <rect x="58" y="88" width="560" height="15" rx="8" fill="#334155"/>
      <rect x="58" y="88" width="${barWidth}" height="15" rx="8" fill="url(#bar)"/>
      <text x="640" y="103" font-family="Arial" font-size="17" font-weight="800" fill="#cbd5e1">${escapeXml(nextLabel ? `Next: ${nextLabel}` : 'Keep going')}</text>
    ` : ''}

    <circle cx="125" cy="176" r="66" fill="#0f766e" stroke="#5eead4" stroke-width="4"/>
    <text x="125" y="198" text-anchor="middle" font-family="Arial" font-size="39" font-weight="900" fill="#ffffff">${escapeXml(initials(identity.businessName))}</text>

    <text x="215" y="157" font-family="Arial" font-size="42" font-weight="900" fill="${name.ok ? '#ffffff' : '#94a3b8'}">${escapeXml(name.text).slice(0, 32)}</text>
    <text x="215" y="200" font-family="Arial" font-size="24" font-weight="800" fill="${businessType.ok ? '#5eead4' : '#94a3b8'}">${escapeXml(businessType.text).slice(0, 42)}</text>

    <rect x="820" y="120" width="160" height="160" rx="18" fill="#ffffff"/>
    <image href="${qrDataUrl}" x="830" y="130" width="140" height="140"/>
    <text x="900" y="310" text-anchor="middle" font-family="Arial" font-size="18" fill="#cbd5e1">Scan to save</text>

    ${rowSvg({ x: 60, y: 295, icon: '☎', label: 'Phone', item: phone, changed: changedKey === 'phone' })}
    ${rowSvg({ x: 60, y: 345, icon: '✉', label: 'Email', item: email, changed: changedKey === 'email' })}
    ${rowSvg({ x: 60, y: 395, icon: '⌖', label: 'Address', item: address, changed: changedKey === 'address' })}
    ${rowSvg({ x: 60, y: 445, icon: '🌐', label: 'Website', item: website, changed: changedKey === 'website' })}
    ${rowSvg({ x: 60, y: 495, icon: '✦', label: 'Note', item: note, changed: changedKey === 'data.business_note' })}

    <rect x="760" y="360" width="240" height="125" rx="20" fill="#022c22" stroke="#14b8a6" opacity="0.95"/>
    <text x="785" y="395" font-family="Arial" font-size="18" font-weight="900" fill="#facc15">🔒 Upload Logo</text>
    <text x="785" y="425" font-family="Arial" font-size="17" fill="#ffffff">Unlock:</text>
    <text x="785" y="452" font-family="Arial" font-size="16" fill="#d1fae5">✓ Branded Ledger</text>
    <text x="785" y="477" font-family="Arial" font-size="16" fill="#d1fae5">✓ Receipts &amp; Reports</text>

    ${showProgress ? `<text x="58" y="535" font-family="Arial" font-size="16" fill="#94a3b8">Edit anytime: EDIT NAME · EDIT PHONE · EDIT EMAIL · EDIT ADDRESS · EDIT WEBSITE · EDIT TYPE · EDIT NOTE</text>` : ''}

    <rect x="0" y="552" width="${width}" height="48" fill="#020617" opacity="0.78"/>
    <text x="${width / 2}" y="582" text-anchor="middle" font-family="Arial" font-size="18" font-weight="800" fill="#5eead4">${escapeXml(watermark)}</text>
  </svg>`;

  const buffer = await sharp(Buffer.from(svg)).png().toBuffer();

  return saveArtifact({ buffer, agent: 'vcard', type: 'png', ext: 'png' });
}

module.exports = { generateBusinessVCardPNG, vcardPayload, completion };
