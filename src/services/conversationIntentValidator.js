const ALLOWED_INTENTS = new Set([
  'ledger_create',
  'ledger_edit',
  'ledger_delete',
  'ledger_undo',
  'ledger_redo',
  'ledger_report',
  'ledger_receipt',
  'ledger_cancel',
  'ledger_help',
  'ledger_clarify',
  'general_chat'
]);

function clampConfidence(value) {
  const n = Number(value);
  if (Number.isNaN(n)) return 0.3;
  return Math.max(0, Math.min(1, n));
}

function cleanNullableString(value) {
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  return s || null;
}

function normalizeIntent(rawIntent, userMessage = '') {
  const raw = rawIntent && typeof rawIntent === 'object' ? rawIntent : {};

  let intent = cleanNullableString(raw.intent) || 'ledger_clarify';
  if (!ALLOWED_INTENTS.has(intent)) intent = 'ledger_clarify';

  let metadata = raw.metadata && typeof raw.metadata === 'object'
    ? { ...raw.metadata }
    : null;

  if (metadata) {
    if (!['sale', 'expense'].includes(metadata.type)) {
      metadata.type = /\b(expense|bought|paid|spent|transport|rent)\b/i.test(userMessage)
        ? 'expense'
        : 'sale';
    }
  }

  return {
    intent,
    confidence: clampConfidence(raw.confidence),
    override_state: Boolean(raw.override_state),
    target_ref: cleanNullableString(raw.target_ref),
    target_item: cleanNullableString(raw.target_item),
    updates: raw.updates && typeof raw.updates === 'object' ? raw.updates : null,
    clarification: cleanNullableString(raw.clarification),
    metadata,
    reason: cleanNullableString(raw.reason) || 'No reason supplied'
  };
}

module.exports = {
  ALLOWED_INTENTS,
  normalizeIntent
};
