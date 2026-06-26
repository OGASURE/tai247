const {
  getLedgerEntries,
  findLedgerEntryByRef,
  searchLedgerEntries
} = require('../config/database');

function refOf(entry) {
  const id = String(entry?.id || '').replace(/[^a-zA-Z0-9]/g, '');
  return id ? `L${id.slice(0, 6).toUpperCase()}` : null;
}

function cleanText(v) {
  return String(v || '').toLowerCase().replace(/[^a-z0-9à-ÿ\s]/gi, ' ').replace(/\s+/g, ' ').trim();
}

function normalizeRef(ref) {
  return String(ref || '').replace(/^#/, '').replace(/^L/i, '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
}

function numbersFrom(text) {
  return (String(text || '').match(/\d[\d,]*/g) || [])
    .map(x => Number(x.replace(/,/g, '')))
    .filter(Number.isFinite);
}

function tokenScore(row, text) {
  const item = cleanText(row.item);
  const raw = cleanText(text);
  if (!item || !raw) return 0;

  let score = 0;
  for (const token of item.split(/\s+/).filter(t => t.length >= 3)) {
    if (raw.includes(token)) score += 18;
  }
  if (raw.includes(item)) score += 40;
  return score;
}

function scoreRow(row, c) {
  let score = 0;

  const rowRef = normalizeRef(refOf(row));
  const wantedRef = normalizeRef(c.ref || c.target_ref);

  if (wantedRef) {
    if (rowRef === wantedRef) score += 200;
    else if (rowRef.startsWith(wantedRef) || wantedRef.startsWith(rowRef)) score += 120;
    else {
      let common = 0;
      for (const ch of wantedRef) if (rowRef.includes(ch)) common++;
      if (common >= Math.min(4, wantedRef.length)) score += 35;
    }
  }

  const itemHint = cleanText(c.item || c.target_item);
  const rowItem = cleanText(row.item);
  const query = `${c.query || ''} ${c.original_message || ''}`;

  if (itemHint && rowItem.includes(itemHint)) score += 80;
  if (itemHint && itemHint.includes(rowItem)) score += 60;
  score += tokenScore(row, query);

  const nums = numbersFrom(query);

  for (const n of nums) {
    if (Number(row.quantity) === n) score += 25;
    if (Number(row.unit_price) === n) score += 45;
    if (Number(row.total) === n) score += 45;
  }

  if (c.quantity !== null && c.quantity !== undefined && Number(row.quantity) === Number(c.quantity)) score += 50;
  if (c.unit_price !== null && c.unit_price !== undefined && Number(row.unit_price) === Number(c.unit_price)) score += 70;
  if (c.total !== null && c.total !== undefined && Number(row.total) === Number(c.total)) score += 70;
  if (c.type && row.type === c.type) score += 15;

  if (String(query).toLowerCase().includes('recent')) score += 5;

  return score;
}

async function findByRef(userId, ref) {
  const entry = await findLedgerEntryByRef(userId, ref);
  return entry ? { ...entry, ref: refOf(entry), score: 200, match_reason: 'ref' } : null;
}

async function findByItem(userId, item) {
  const rows = await searchLedgerEntries(userId, { item }, 50);
  return rows.map(r => ({ ...r, ref: refOf(r), score: 80, match_reason: 'item' }));
}

async function findByDate(userId, date) {
  const rows = await getLedgerEntries(userId, 365, 1000);
  const q = String(date || '').replace(/[^\d]/g, '');
  return rows
    .filter(r => String(r.created_at || '').replace(/[^\d]/g, '').includes(q))
    .map(r => ({ ...r, ref: refOf(r), score: 40, match_reason: 'date' }));
}

async function findRecent(userId, limit = 20) {
  const rows = await getLedgerEntries(userId, 365, limit);
  return rows.map(r => ({ ...r, ref: refOf(r), score: 1, match_reason: 'recent' }));
}

async function findCandidates(userId, criteria = {}) {
  const c = criteria || {};

  const exactRef = c.ref || c.target_ref;
  if (exactRef) {
    const hit = await findByRef(userId, exactRef);
    if (hit) return [hit];
  }

  let rows = [];

  try {
    rows = await searchLedgerEntries(userId, {
      item: c.item || c.target_item || null,
      type: c.type || null,
      quantity: c.quantity ?? null,
      unit_price: c.unit_price ?? null,
      total: c.total ?? null,
      query: c.query || null
    }, 100);
  } catch (_) {
    rows = [];
  }

  if (!rows.length) {
    rows = await getLedgerEntries(userId, 365, 1000);
  }

  const ranked = (rows || [])
    .map(r => ({ ...r, ref: refOf(r), score: scoreRow(r, c), match_reason: 'scored' }))
    .filter(r => r.score > 0)
    .sort((a, b) => b.score - a.score);

  if (ranked.length) return ranked.slice(0, 20);

  return findRecent(userId, 10);
}

module.exports = {
  refOf,
  findByRef,
  findByItem,
  findByDate,
  findRecent,
  findCandidates
};
