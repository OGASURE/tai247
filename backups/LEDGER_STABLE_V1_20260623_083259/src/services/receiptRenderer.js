const sharp = require('sharp');
const { saveArtifact } = require('./artifactService');

function money(v) {
  return `₦${Number(v || 0).toLocaleString()}`;
}

function escapeXml(v) {
  return String(v || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function ledgerRef(entry) {
  return `L${String(entry?.id || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase()}`;
}

async function renderReceiptPNG(entry, title = 'Transaction Receipt') {
  const qty = Number(entry.quantity || 1);
  const total = Number(entry.total || 0);
  const unit = entry.unit_price !== null && entry.unit_price !== undefined
    ? Number(entry.unit_price)
    : (qty > 0 ? total / qty : total);

  const created = new Date(entry.created_at || Date.now());
  const ref = ledgerRef(entry);

  const svg = `
  <svg width="900" height="560" xmlns="http://www.w3.org/2000/svg">
    <style>
      .title { font-family: Arial; font-size: 36px; font-weight: 700; fill: #111827; }
      .sub { font-family: Arial; font-size: 20px; fill: #6b7280; }
      .label { font-family: Arial; font-size: 20px; fill: #6b7280; }
      .value { font-family: Arial; font-size: 25px; font-weight: 700; fill: #111827; }
      .big { font-family: Arial; font-size: 42px; font-weight: 800; fill: #111827; }
    </style>
    <rect width="900" height="560" fill="#eef2f7"/>
    <rect x="35" y="35" width="830" height="490" rx="24" fill="#ffffff" stroke="#d1d5db"/>
    <text x="70" y="95" class="title">🧾 ${escapeXml(title)}</text>
    <text x="70" y="130" class="sub">Ref: ${escapeXml(ref)} · ${escapeXml(created.toLocaleString('en-GB'))}</text>

    <line x1="70" y1="160" x2="830" y2="160" stroke="#111827" stroke-width="5"/>

    <text x="70" y="215" class="label">Type</text>
    <text x="250" y="215" class="value">${entry.type === 'expense' ? 'Expense' : 'Sale'}</text>

    <text x="70" y="270" class="label">Item</text>
    <text x="250" y="270" class="value">${escapeXml(entry.item || 'Transaction')}</text>

    <text x="70" y="325" class="label">Quantity</text>
    <text x="250" y="325" class="value">${qty}</text>

    <text x="70" y="380" class="label">Unit Price</text>
    <text x="250" y="380" class="value">${money(unit)}</text>

    <text x="70" y="455" class="label">Total</text>
    <text x="250" y="455" class="big">${money(total)}</text>

    <text x="70" y="505" class="sub">Generated from ledger entry ${escapeXml(ref)}</text>
  </svg>`;

  const buffer = await sharp(Buffer.from(svg)).png().toBuffer();

  return saveArtifact({
    buffer,
    agent: 'ledger',
    type: 'receipt',
    ext: 'png'
  });
}

module.exports = { renderReceiptPNG };
