function compactEntry(e) {
  if (!e) return null;

  return {
    ref: e.ref || `L${String(e.id || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase()}`,
    item: e.item || null,
    quantity: e.quantity ?? null,
    unit_price: e.unit_price ?? null,
    total: e.total ?? null,
    type: e.type || null,
    created_at: e.created_at || e.createdAt || null
  };
}

function compactState(state) {
  if (!state) return null;

  return {
    state: state.state || null,
    data: state.data || null
  };
}

function compactLastAction(lastAction) {
  if (!lastAction) return null;

  const data = lastAction.data || lastAction;
  return {
    action: data.action || null,
    entry: compactEntry(data.entry),
    at: data.at || lastAction.updatedAt || null
  };
}

function getConversationIntentPrompt({ userMessage, workflowState, lastAction, recentEntries }) {
  const context = {
    workflowState: compactState(workflowState),
    lastAction: compactLastAction(lastAction),
    recentEntries: (recentEntries || []).slice(0, 5).map(compactEntry),
    userMessage
  };

  return `
You are TAI247's semantic action router.

Understand the user's real intention from the context and return JSON only.

You are not chatting with the user.
You are not executing the action.
You are selecting the next action for Node.js.

Available intents:
ledger_create, ledger_edit, ledger_delete, ledger_undo, ledger_redo,
ledger_report, ledger_receipt, ledger_cancel, ledger_help, ledger_clarify, general_chat

Context:
${JSON.stringify(context)}

Return exactly this JSON shape:
{
  "intent": "",
  "confidence": 0,
  "override_state": false,
  "target_ref": null,
  "target_item": null,
  "updates": null,
  "clarification": null,
  "metadata": null,
  "reason": ""
}

Guidance:
- Interpret meaning naturally across any language, slang, typo, shorthand, or mixed speech.
- Use workflowState, lastAction, and recentEntries before deciding.
- Prefer action when the intention is clear.
- Clarify only when acting would be unsafe or the target cannot be inferred.
- For new ledger records, metadata.type must be "sale" or "expense".
- For corrections, put changed fields in updates.
- Keep reason short.
`;
}

module.exports = { getConversationIntentPrompt };
