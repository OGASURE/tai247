function compactEntry(e) {
  if (!e) return null;
  const id = String(e.id || '').replace(/[^a-zA-Z0-9]/g, '');
  return {
    ref: e.ref || (id ? `L${id.slice(0, 6).toUpperCase()}` : null),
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
  return { state: state.state || null, data: state.data || null };
}

function compactLastAction(lastAction) {
  if (!lastAction) return null;
  const data = lastAction.data || lastAction;
  return {
    action: data.action || null,
    entry: compactEntry(data.entry),
    before: compactEntry(data.before),
    updates: data.updates || null,
    at: data.at || lastAction.updatedAt || null
  };
}

function getConversationIntentPrompt({ userMessage, workflowState, lastAction, recentEntries }) {
  const context = {
    workflowState: compactState(workflowState),
    lastAction: compactLastAction(lastAction),
    recentEntries: (recentEntries || []).slice(0, 8).map(compactEntry),
    userMessage
  };

  return `
You are TAI247's business-record operations interpreter.

Scope:
You only handle business records: transactions, refs, item names, quantities, prices, dates, sales, expenses, corrections, deletion, duplication, undo, redo, search, grouping, reports, and receipts.

You are not a general chatbot.

Core rule:
Accept natural business language, including English, Pidgin, Yoruba, Hausa, Igbo, slang, shorthand, and mixed speech, when the meaning is clear enough to create a safe business record.

If a transaction is unclear or could create different records, do not guess and do not enter a long clarification loop. Ask the user to resend it in this standard format:

Sales:
I sold [quantity] [item] for [total amount] at [unit price] per unit

Expenses:
I bought [quantity] [item] for [total amount] at [unit price] per unit

Example:
I sold 7 Prime shaft for 70000 at 10000 per unit

Your job:
Understand the user's intention and return JSON for Node.js.

Node.js will:
search SQL/database, verify refs, calculate totals/unit prices, validate, execute, and report result.

You must not:
- claim an action was executed
- invent database records
- do final arithmetic
- leave the business-record scope

You may:
- ask a concise clarification inside JSON when needed
- use natural understanding across any language, typo, shorthand, slang, or mixed speech
- carry context from workflowState, lastAction, and recentEntries

Valid intents:
ledger_create, ledger_edit, ledger_delete, ledger_undo, ledger_redo, ledger_clarify,
ledger_report, ledger_receipt, ledger_cancel, ledger_help,
ledger_search, ledger_group, ledger_duplicate,
general_chat

Context:
${JSON.stringify(context)}

Return JSON only:
{
  "intent": "",
  "confidence": 0,
  "override_state": false,
  "target_ref": null,
  "target_item": null,
  "search": null,
  "update": null,
  "updates": null,
  "clarification": null,
  "metadata": null,
  "reason": ""

Metadata for ledger_create may include:
{
  "type": "sale|expense",
  "item": "core item name",
  "item_note": "extra context such as from/to person, size, location, purpose, supplier, customer, batch, condition, or other searchable detail",
  "quantity": number,
  "unit_price": number,
  "total": number
}
}

Contract:
- If user gives a new transaction, intent=ledger_create and metadata.type is sale or expense if known. Put the core product/service in metadata.item and extra searchable context in metadata.item_note.
- If the user clearly gives quantity and total amount using words like "for", "total", or equivalent meaning, return metadata.total and metadata.quantity. Node.js may derive unit_price.
- If the user clearly gives quantity and unit price using words like "each", "per unit", "@", or "x", return metadata.unit_price and metadata.quantity. Node.js may derive total.
- If the user only gives item + quantity + bare amount without clear total/unit meaning, use ledger_clarify and ask for standard format.
- If the transaction/action is unclear or could reasonably mean more than one thing, intent=ledger_clarify and put the question in clarification.
- If user wants correction, intent=ledger_edit. Put how to FIND the old record in search, and what to CHANGE in update.
- If a correction target is known but the change is missing, updates=null and clarification asks what to change.
- If workflowState has a pending edit target, apply later corrections to that target.
- If user gives a ref, put it in target_ref and also search.ref, even if approximate.
- If ref is unclear or possibly wrong but item/date/context exists, include search.item, search.quantity, search.unit_price, search.total, search.date_hint, or search.query.
- If user asks for records, filtering, finding, grouping, summary, totals, or report, use ledger_report, ledger_search, or ledger_group.
- Destructive actions need confirmation unless the user is already confirming a pending action.
- Ask clarification only when Node.js cannot safely execute from available target/action/change.
- Keep reason short.
`;
}

module.exports = { getConversationIntentPrompt };
