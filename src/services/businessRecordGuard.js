const LEDGER_INTENTS = new Set([
  'ledger_create',
  'ledger_edit',
  'ledger_delete',
  'ledger_undo',
  'ledger_redo',
  'ledger_clarify',
  'ledger_report',
  'ledger_receipt',
  'ledger_cancel',
  'ledger_help',
  'ledger_search',
  'ledger_group',
  'ledger_duplicate'
]);

function isLedgerIntent(intent = {}) {
  return LEDGER_INTENTS.has(String(intent.intent || '').trim());
}

function looksLikeBusinessRecordMessage(message = '') {
  const text = String(message || '').trim();
  const lower = text.toLowerCase();

  if (!text) return false;

  if (/^(business records|record sale|record expense|ledger|sale|sales|expense|expenses|report|summary|balance|profit|loss|undo|redo)$/i.test(text)) return true;

  if (/\b(i sell|i sold|sold|sell|bought|buy|expense|paid|spent|mo ta|mo ra|record sale|record expense)\b/i.test(text)) return true;

  if (/[₦#]\s*\d/.test(text)) return true;

  if (/\b\d+\s*(bag|bags|pack|packs|carton|cartons|crate|crates|piece|pieces|pcs|dozen|bottle|bottles|cup|cups|kg|litre|litres|meter|yards)\b/i.test(text)) return true;

  if (/@|×|\bx\b|\b(each|per|total|unit price|qty|quantity)\b/i.test(lower) && /\d/.test(text)) return true;

  if (/^L[A-Z0-9]{4,}/i.test(text)) return true;

  return false;
}

function unknownFallbackMessage() {
  return (
    "I'm TAI, your AI business assistant.\n\n" +
    'I can help with business cards, business records, receipts, invoices, CVs, designs and more.\n\n' +
    'Send TAITAI to open TAI Workspace.'
  );
}

module.exports = {
  LEDGER_INTENTS,
  isLedgerIntent,
  looksLikeBusinessRecordMessage,
  unknownFallbackMessage
};
