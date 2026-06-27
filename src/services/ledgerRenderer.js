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

function buildItemDescription(entry) {
  const item = String(entry.item || 'Transaction').trim();
  const note = String(entry.item_note || '').trim();
  return `${item}${note ? ' — ' + note : ''}`.slice(0, 42);
}

function buildRows(entries) {
  return [...entries].map((entry, index) => {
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
      description: buildItemDescription(entry),
      unit: money(unit),
      total: money(total)
    };
  });
}

function profileLines(profile) {
  if (!profile) return [];

  const lines = [];
  if (profile.businessName) lines.push({ text: profile.businessName, cls: 'brandTitle' });

  const contactLine = [profile.address, profile.phone, profile.email].filter(Boolean).join(' · ');
  if (contactLine) lines.push({ text: contactLine, cls: 'brandSub' });

  const metaLine = [profile.website, profile.registrationNumber, profile.taxId].filter(Boolean).join(' · ');
  if (metaLine) lines.push({ text: metaLine, cls: 'brandSub' });

  return lines;
}

function buildLedgerSVG(entries, title = 'Last 10 Transactions', profile = null) {
  const rows = buildRows(entries.slice(0, 10));
  const rowHeight = 46;
  const width = 1300;

  const brandLines = profileLines(profile);
  const hasProfile = brandLines.length > 0;
  const topPad = 40;
  const brandBlockHeight = hasProfile ? 88 : 0;

  const titleY = hasProfile ? 138 : 65;
  const subtitleY = titleY + 33;
  const tableHeaderY = subtitleY + 16;
  const tableHeaderTextY = tableHeaderY + 29;
  const firstRowY = tableHeaderY + 88;

  const height = firstRowY + Math.max(rows.length, 1) * rowHeight + 62;

  const cols = {
    sn: 34,
    ref: 82,
    date: 178,
    time: 255,
    type: 335,
    qty: 450,
    item: 515,
    unit: 830,
    total: 1045
  };

  const brandSvg = hasProfile ? brandLines.map((line, i) => {
    const y = topPad + 20 + (i * 28);
    return `<text x="40" y="${y}" class="${line.cls}">${escapeXml(line.text)}</text>`;
  }).join('\n') : '';

  const rowSvg = rows.map((r, i) => {
    const y = firstRowY + i * rowHeight;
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
      .brandTitle { font-family: Arial, sans-serif; font-size: 31px; font-weight: 800; fill: #111827; }
      .brandSub { font-family: Arial, sans-serif; font-size: 18px; font-weight: 400; fill: #4b5563; }
      .title { font-family: Arial, sans-serif; font-size: 34px; font-weight: 700; fill: #111827; }
      .sub { font-family: Arial, sans-serif; font-size: 19px; font-weight: 400; fill: #6b7280; }
      .head { font-family: Arial, sans-serif; font-size: 18px; font-weight: 700; fill: #ffffff; }
      .cell { font-family: Arial, sans-serif; font-size: 19px; font-weight: 400; fill: #111827; }
      .small { font-size: 16px; }
      .bold { font-weight: 700; }
    </style>

    <rect width="${width}" height="${height}" fill="#eef2f7"/>
    <rect x="20" y="20" width="${width - 40}" height="${height - 40}" rx="22" fill="#ffffff" stroke="#d1d5db"/>

    ${brandSvg}

    <text x="40" y="${titleY}" class="title">📒 ${escapeXml(title)}</text>
    <text x="40" y="${subtitleY}" class="sub">Use Ref for edit, delete, receipt, invoice, and audit tracking.</text>

    <rect x="24" y="${tableHeaderY}" width="${width - 48}" height="44" fill="#111827"/>
    <text x="${cols.sn}" y="${tableHeaderTextY}" class="head">S/N</text>
    <text x="${cols.ref}" y="${tableHeaderTextY}" class="head">Ref</text>
    <text x="${cols.date}" y="${tableHeaderTextY}" class="head">Date</text>
    <text x="${cols.time}" y="${tableHeaderTextY}" class="head">Time</text>
    <text x="${cols.type}" y="${tableHeaderTextY}" class="head">Type</text>
    <text x="${cols.qty}" y="${tableHeaderTextY}" class="head">Qty</text>
    <text x="${cols.item}" y="${tableHeaderTextY}" class="head">Item Description</text>
    <text x="${cols.unit}" y="${tableHeaderTextY}" class="head">Unit Price</text>
    <text x="${cols.total}" y="${tableHeaderTextY}" class="head">Total</text>

    ${rows.length ? rowSvg : `<text x="40" y="${firstRowY}" class="cell">No transactions yet.</text>`}

    <text x="40" y="${height - 28}" class="sub">Commands: edit L123ABC · delete L123ABC · print L123ABC receipt</text>
  </svg>`;
}

async function renderLedgerPNG(entries, userId, title = 'Last 10 Transactions', profile = null) {
  const svg = buildLedgerSVG(entries, title, profile);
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
