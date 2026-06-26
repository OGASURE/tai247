const VALID_INTENTS = new Set([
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
  'ledger_duplicate',
  'general_chat'
]);

function normalizeIntent(raw, userMessage = '') {
  if (!raw || typeof raw !== 'object') {
    return {
      success: false,
      status: 'invalid_planner_output',
      original_message: userMessage
    };
  }

  if (!VALID_INTENTS.has(raw.intent)) {
    return {
      success: false,
      status: 'invalid_intent',
      original_message: userMessage,
      planner_output: raw
    };
  }

  return {
    success: true,
    intent: raw.intent,
    confidence: raw.confidence ?? 0.7,
    override_state: raw.override_state ?? false,
    target_ref: raw.target_ref ?? null,
    target_item: raw.target_item ?? null,
    search: raw.search ?? null,
    update: raw.update ?? raw.updates ?? null,
    updates: raw.updates ?? raw.update ?? null,
    clarification: raw.clarification ?? null,
    metadata: raw.metadata ?? null,
    reason: raw.reason ?? '',
    original_message: userMessage
  };
}

module.exports = {
  VALID_INTENTS,
  normalizeIntent
};
