const { getUserState, setUserState, deleteUserState } = require('../config/redis');

const STATE = 'pending_ledger_transaction';

function text(v) {
  return String(v || '').trim();
}

function num(v) {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(String(v).replace(/,/g, '').replace(/[^\d.]/g, ''));
  return Number.isFinite(n) ? n : null;
}

function parseLooseTransaction(message) {
  const raw = text(message);
  const matches = [...raw.matchAll(/\d[\d,]*(?:\.\d+)?/g)];
  if (matches.length < 2) return {};

  const quantityMatch = matches[matches.length - 2];
  const amountMatch = matches[matches.length - 1];

  const item = raw.slice(0, quantityMatch.index).replace(/\b(read|record|sold|sell|sale|expense)\b/ig, '').trim();

  return {
    item: item || null,
    quantity: num(quantityMatch[0]),
    amount: num(amountMatch[0])
  };
}


function extractFromPlan(plan = {}) {
  const metadata = plan.metadata || {};
  const search = plan.search || {};
  const update = plan.update || plan.updates || {};
  const originalMessage = plan.original_message || plan.userMessage || plan.message || null;
  const loose = parseLooseTransaction(originalMessage);

  return {
    item: metadata.item || plan.item || plan.target_item || search.item || update.item || loose.item || null,
    quantity: num(metadata.quantity ?? plan.quantity ?? search.quantity ?? update.quantity) || loose.quantity,
    amount: num(metadata.amount ?? metadata.price ?? metadata.unit_price ?? metadata.total ?? plan.amount ?? plan.price ?? plan.unit_price ?? plan.total) || loose.amount,
    type: metadata.type || plan.type || null,
    price_scope: metadata.price_scope || null,
    original_message: originalMessage,
    clarification: plan.clarification || null
  };
}

function applyReply(pending, replyText) {
  const r = text(replyText).toLowerCase();
  const out = { ...pending };

  if (/\b(sale|sold|sell|income|credit)\b/i.test(r)) out.type = 'sale';
  if (/\b(expense|spent|paid|buy|bought|debit)\b/i.test(r)) out.type = 'expense';

  if (/\b(each|unit|per unit|unit price|@)\b/i.test(r)) out.price_scope = 'each';
  if (/\b(total|altogether|all together|for all|whole)\b/i.test(r)) out.price_scope = 'total';

  const numbers = r.match(/\d[\d,]*(?:\.\d+)?/g) || [];

  if (/\bqty|quantity|pcs|pc|pieces|units?\b/i.test(r) && numbers[0]) {
    out.quantity = num(numbers[0]);
  }

  if (/\bprice|amount|total|each|unit\b/i.test(r) && numbers[numbers.length - 1]) {
    out.amount = num(numbers[numbers.length - 1]);
  }

  if (!out.item && msgLooksLikeItem(replyText)) {
    out.item = text(replyText);
  }

  return out;
}

function msgLooksLikeItem(replyText) {
  const r = text(replyText);
  if (!r) return false;
  if (/^(sale|sales|expense|total|each|cancel|stop)$/i.test(r)) return false;
  if (/\d/.test(r)) return false;
  return r.length >= 2;
}

function missingFields(pending) {
  const missing = [];
  if (!pending.item) missing.push('item');
  if (!pending.quantity) missing.push('quantity');
  if (!pending.amount) missing.push('amount');
  if (!pending.type) missing.push('type');
  if (pending.quantity && Number(pending.quantity) > 1 && !pending.price_scope) {
    missing.push('price_scope');
  }
  return missing;
}

function questionFor(missing, pending) {
  if (missing.includes('item')) return 'What item is this transaction for?';
  if (missing.includes('quantity')) return `What quantity for ${pending.item || 'this item'}?`;
  if (missing.includes('amount')) return `What price or amount for ${pending.item || 'this item'}?`;
  if (missing.includes('type')) return 'Is this a sale or an expense?';
  if (missing.includes('price_scope')) return `Is ₦${Number(pending.amount).toLocaleString()} total or each? Reply: total or each.`;
  return 'Please clarify before I continue.';
}

function toLedgerCreatePlan(pending, from) {
  const quantity = Number(pending.quantity || 1);
  const amount = Number(pending.amount || 0);

  const plan = {
    intent: 'ledger_create',
    from,
    metadata: {
      item: pending.item,
      quantity,
      type: pending.type || 'sale'
    },
    original_message: pending.original_message || ''
  };

  if (pending.price_scope === 'total') {
    plan.metadata.total = amount;
  } else {
    plan.metadata.unit_price = amount;
  }

  return plan;
}

async function startPending(from, plan) {
  const pending = extractFromPlan(plan);
  const missing = missingFields(pending);

  await setUserState(from, STATE, pending, 1800);

  return {
    success: true,
    message: questionFor(missing, pending)
  };
}

async function resolveIfPending({ from, message }) {
  const state = await getUserState(from);
  if (state?.state !== STATE) return null;

  const msg = text(message);

  if (/^(cancel|stop|clear|abort)$/i.test(msg)) {
    await deleteUserState(from);
    return {
      status: 'cancelled',
      message: '✅ Pending transaction cancelled.'
    };
  }

  let pending;

  const fresh = parseLooseTransaction(msg);
  if (fresh.item && fresh.quantity && fresh.amount) {
    pending = {
      ...fresh,
      type: null,
      price_scope: null,
      original_message: msg,
      clarification: null
    };
  } else {
    pending = applyReply(state.data || {}, msg);
  }

  const missing = missingFields(pending);

  if (missing.length) {
    await setUserState(from, STATE, pending, 1800);
    return {
      status: 'still_pending',
      message: questionFor(missing, pending)
    };
  }

  await deleteUserState(from);

  return {
    status: 'resolved',
    plan: toLedgerCreatePlan(pending, from)
  };
}

module.exports = {
  STATE,
  startPending,
  resolveIfPending
};
