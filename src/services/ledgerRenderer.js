const sharp = require('sharp');
const { saveArtifact } = require('./artifactService');

const DEFAULT_CURRENCY = '₦';

function money(value, currency = DEFAULT_CURRENCY) {
  return `${currency}${Number(value || 0).toLocaleString()}`;
}

function escapeXml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function ledgerRef(entry) {
  return `L${String(entry?.id || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase()}`;
}

function buildRows(entries) {
  const ordered = [...entries];

  return ordered.map((entry, index) => {
    const qty = Number(entry.quantity || 1);
    const total = Number(entry.total || 0);
    const unit = entry.unit_price !== null && entry.unit_price !== undefined
      ? Number(entry.unit_price)
      : (qty > 0 ? total / qty : total);

    const created = new Date(entry.created_at || Date.now());

    return {
      sn: String(index + 1),
      ref: ledgerRef(entry),
      date: created.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit' }),
      time: created.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false }),
      type: entry.type === 'expense' ? 'Expense' : 'Sale',
      qty: String(qty),
      description: String(`${entry.item || 'Transaction'}${entry.item_note ? ' — ' + entry.item_note : ''}`).slice(0, 34),
      unit: money(unit),
      total: money(total)
    };
  });
}

function buildLedgerSVG(entries, title = 'Last 10 Transactions') {
  const rows = buildRows(entries.slice(0, 10));
  const rowHeight = 46;
  const width = 1300;
  const height = 235 + Math.max(rows.length, 1) * rowHeight;

  const cols = {
    sn: 34,
    ref: 82,
    date: 178,
    time: 255,
    type: 335,
    qty: 450,
    item: 515,
    unit: 790,
    total: 1035
  };

  const rowSvg = rows.map((r, i) => {
    const y = 202 + i * rowHeight;
    const bg = i % 2 === 0 ? '#ffffff' : '#f8fafc';

    return `
      <rect x="24" y="${y - 30}" width="${width - 48}" height="${rowHeight}" fill="${bg}" />
      <text x="${cols.sn}" y="${y}" class="cell">${escapeXml(r.sn)}</text>
      <text x="${cols.ref}" y="${y}" class="cell small">${escapeXml(r.ref)}</text>
      <text x="${cols.date}" y="${y}" class="cell">${escapeXml(r.date)}</text>
      <text x="${cols.time}" y="${y}" class="cell">${escapeXml(r.time)}</text>
      <text x="${cols.type}" y="${y}" class="cell">${escapeXml(r.type)}</text>
      <text x="${cols.qty}" y="${y}" class="cell">${escapeXml(r.qty)}</text>
      <text x="${cols.item}" y="${y}" class="cell">${escapeXml(r.description)}</text>
      <text x="${cols.unit}" y="${y}" class="cell">${escapeXml(r.unit)}</text>
      <text x="${cols.total}" y="${y}" class="cell bold">${escapeXml(r.total)}</text>
    `;
  }).join('');

  return `
  <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
    <style>
      .title { font-family: Arial, sans-serif; font-size: 34px; font-weight: 700; fill: #111827; }
      .sub { font-family: Arial, sans-serif; font-size: 19px; font-weight: 400; fill: #6b7280; }
      .head { font-family: Arial, sans-serif; font-size: 18px; font-weight: 700; fill: #ffffff; }
      .cell { font-family: Arial, sans-serif; font-size: 19px; font-weight: 400; fill: #111827; }
      .small { font-size: 16px; }
      .bold { font-weight: 700; }
    </style>

    <rect width="${width}" height="${height}" fill="#eef2f7"/>
    <rect x="20" y="20" width="${width - 40}" height="${height - 40}" rx="22" fill="#ffffff" stroke="#d1d5db"/>

    <text x="40" y="65" class="title">📒 ${escapeXml(title)}</text>
    <text x="40" y="98" class="sub">Use Ref for edit, delete, receipt, invoice, and audit tracking.</text>
    <!-- Header Background -->
    <rect x="24" y="114" width="${width - 48}" height="44" fill="#111827"/>\n    <text x="${cols.sn}" y="143" class="head">S/N</text>
    <text x="${cols.ref}" y="143" class="head">Ref</text>
    <text x="${cols.date}" y="143" class="head">Date</text>
    <text x="${cols.time}" y="143" class="head">Time</text>
    <text x="${cols.type}" y="143" class="head">Type</text>
    <text x="${cols.qty}" y="143" class="head">Qty</text>
    <text x="${cols.item}" y="143" class="head">Item Description</text>
    <text x="${cols.unit}" y="143" class="head">Unit Price</text>
    <text x="${cols.total}" y="143" class="head">Total</text>

    ${rows.length ? rowSvg : `<text x="40" y="235" class="cell">No transactions yet.</text>`}

    <text x="40" y="${height - 28}" class="sub">Commands: edit L123ABC · delete L123ABC · print L123ABC receipt</text>
  </svg>`;
}

async function renderLedgerPNG(entries, userId, title = 'Last 10 Transactions') {
  const svg = buildLedgerSVG(entries, title);
  const buffer = await sharp(Buffer.from(svg)).png().toBuffer();

  return saveArtifact({
    buffer,
    agent: 'ledger',
    type: 'png',
    ext: 'png'
  });
}

module.exports = {
  renderLedgerPNG
};
