const {
  setUserState,
  getUserState,
  deleteUserState,
  setUserLastAction,
  getUserLastAction,
  deleteUserLastAction
} = require('../config/redis');

const {
parseTransaction,
parseLedgerEdit,
parseBulkTransaction,
parseLedgerCorrectionIntent,
parseLedgerClarification,
reviewLedgerAction
} = require('../services/groqClient');

const {
recordLedgerEntry,
getLedgerEntries,
findLedgerEntryByRef,
updateLedgerEntryById,
deleteLedgerEntryById,
recordAICost
} = require('../config/database');

const { safeSendMessage } = require('../utils/messageHelpers');
const logger = require('../utils/logger');
const { renderLedgerPNG } = require('../services/ledgerRenderer');
const { renderReceiptPNG } = require('../services/receiptRenderer');
const { sendWhatsAppDocument, sendWhatsAppImage } = require('../services/whatsappSender');

function ledgerRef(entry) {
return `L${String(entry?.id || '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 6)
    .toUpperCase()}`;
}

function normalizeLedgerPricing(entry) {
const e = { ...(entry || {}) };

const qty = Math.max(1, Number(e.quantity || e.qty || 1));
let unit = Number(e.unit_price || 0);
let total = Number(e.total || 0);
const mode = String(e.pricing_mode || e.price_mode || '').toLowerCase();

// If total exists but unit is missing/zero, back-calculate unit price.
if ((!unit || unit <= 0) && total > 0 && qty > 0) {
unit = total / qty;
}

  // If unit exists but total is missing/zero, calculate total.
  if ((!total || total <= 0) && unit > 0 && qty > 0) {
    total = unit * qty;
  }

  // Explicit total mode always means amount is total, not unit.
  if (mode === 'total' && total > 0 && qty > 0) {
    unit = total / qty;
  }

  // Explicit unit/each mode always means unit * qty.
  if ((mode === 'unit' || mode === 'each') && unit > 0 && qty > 0) {
    total = unit * qty;
  }

  return {
    ...e,
    quantity: qty,
    unit_price: unit,
    total,
    pricing_mode: mode || e.pricing_mode
  };
}


function logLedgerExam(stage, payload) {
  try {
    logger.info({
      event: 'ledger_exam',
      stage,
      payload
    });
  } catch (_) {}
}

async function sendLedgerSnapshot(from, user, title = 'Last 10 Transactions', caption = '📒 Ledger updated') {
  const entries = await getLedgerEntries(user.id, 10);
  const png = await renderLedgerPNG(entries, user.id, title);
  await sendWhatsAppImage(from, png.url, caption);
}

function parseEditCommand(input) {
  const text = String(input || '').trim();
  const match = text.match(/^edit\s+#?(L?[a-zA-Z0-9-]+)\s+(.+)$/i);
  if (!match) return null;

  const ref = match[1];
  const rest = match[2];

  const updates = {};
  const itemMatch = rest.match(/(?:item|name|description)\s*=\s*([^,]+)/i);
  const qtyMatch = rest.match(/(?:qty|quantity)\s*=\s*([0-9.]+)/i);
  const priceMatch = rest.match(/(?:price|unit_price|unit)\s*=\s*([0-9,.]+)/i);
  const totalMatch = rest.match(/(?:total|amount)\s*=\s*([0-9,.]+)/i);
  const typeMatch = rest.match(/(?:type)\s*=\s*(sale|sales|expense|expenses)/i);

  if (itemMatch) updates.item = itemMatch[1].trim();
  if (qtyMatch) updates.quantity = Number(qtyMatch[1]);
  if (priceMatch) updates.unit_price = Number(priceMatch[1].replace(/,/g, ''));
  if (totalMatch) updates.total = Number(totalMatch[1].replace(/,/g, ''));
  if (typeMatch) updates.type = typeMatch[1].toLowerCase().startsWith('expense') ? 'expense' : 'sale';

  return { ref, updates };
}


function parseFriendlyEditInput(input) {
  const text = String(input || '').trim();
  const updates = {};
  let m;

  m = text.match(/(?:change|correct|set|make)?\s*(?:item|name|description)?\s*(?:to|as)?\s*([a-zA-Z][a-zA-Z\s]+?)\s+(?:and\s+)?(?:qty|quantity)\s*(?:to|as)?\s*([0-9.]+)/i);
  if (m && !/^(change|correct|set|make|qty|quantity|total|amount|price)$/i.test(m[1].trim())) {
    updates.item = m[1].trim();
    updates.quantity = Number(m[2]);
  }

  m = text.match(/(?:change|correct|set|make)\s+(?:item|name|description)\s+(?:to|as)\s+(.+?)(?:\s+and\s+(?:qty|quantity|total|amount|price)\b|$)/i);
  if (m) updates.item = m[1].trim();

  m = text.match(/(?:qty|quantity|change quantity|set quantity)\s*(?:to|as)?\s*([0-9.]+)/i);
  if (m) updates.quantity = Number(m[1]);

  m = text.match(/(?:total|amount|change total|set total)\s*(?:to|as)?\s*₦?\s*([0-9,.]+)/i);
  if (m) updates.total = Number(m[1].replace(/,/g, ''));

  m = text.match(/(?:price|unit price|unit_price|price per one|per one|each|per item)\s*(?:to|as|is)?\s*₦?\s*([0-9,.]+k?)/i);
  if (m) updates.unit_price = parseMoneyLike(m[1]);

  m = text.match(/(?:type)\s+(?:to|as)\s*(sale|sales|expense|expenses)/i);
  if (m) updates.type = m[1].toLowerCase().startsWith('expense') ? 'expense' : 'sale';

  return updates;
}



function ledgerEditGuide(ref = 'L123ABC') {
  return (
    `📒 Edit Help for #${ref}\n\n` +
    `Examples:\n` +
    `• item to beans\n` +
    `• quantity to 3\n` +
    `• price to 50000\n` +
    `• type to expense\n` +
    `• item to garri, quantity 2, price 30000\n\n` +
    `DONE → finish editing\n` +
    `CANCEL → abandon editing\n` +
    `HELP → show this guide`
  );
}

function ledgerShortGuide() {
  return `Send another change, or type DONE, CANCEL, or HELP for guide.`;
}

function normalizeLedgerEditUpdates(entry, updates, userText = '') {
  const clean = { ...updates };
  const text = String(userText || '').toLowerCase();
  const userMeantZero = /\b(0|zero|free|dash|no charge)\b/i.test(text);

  if (!userMeantZero) {
    if (Number(clean.unit_price) === 0 && !/\b(unit|price|rate)\b/i.test(text)) {
      delete clean.unit_price;
    }
    if (Number(clean.total) === 0 && !/\b(total|amount|final)\b/i.test(text)) {
      delete clean.total;
    }
  }

  const oldQty = Number(entry.quantity || 1);
  const oldUnit = entry.unit_price !== null && entry.unit_price !== undefined
    ? Number(entry.unit_price)
    : (oldQty > 0 ? Number(entry.total || 0) / oldQty : Number(entry.total || 0));

  if (clean.unit_price !== undefined && clean.quantity === undefined) {
    clean.total = Number(clean.unit_price) * oldQty;
  }

  if (clean.quantity !== undefined && clean.unit_price === undefined && clean.total === undefined) {
    clean.total = Number(clean.quantity) * oldUnit;
  }

  if (clean.total !== undefined && clean.unit_price === undefined && clean.quantity === undefined) {
    clean.unit_price = Number(clean.total) / oldQty;
  }

  if (clean.quantity !== undefined && clean.unit_price !== undefined && clean.total === undefined) {
    clean.total = Number(clean.quantity) * Number(clean.unit_price);
  }

  return clean;
}

async function applyLedgerEditAndStayOpen(from, user, entry, updates) {
  const cleanUpdates = normalizeLedgerEditUpdates(entry, updates, arguments[3] || '');

  const updated = await updateLedgerEntryById(user.id, entry.id, cleanUpdates);

  await setUserState(from, 'pending_ledger_edit', {
    ref: ledgerRef(updated),
    entryId: updated.id,
    startedAt: Date.now(),
    updatedAt: Date.now()
  }, 1800);

  await sendLedgerSnapshot(
    from,
    user,
    'Last 10 Transactions',
    `✅ Edited #${ledgerRef(updated)}\n${ledgerShortGuide()}`
  );

  return true;
}

async function askForEditDetails(from, user, ref, entry) {
  await setUserState(from, 'pending_ledger_edit', {
    ref,
    entryId: entry.id,
    startedAt: Date.now()
  }, 1800);

  await safeSendMessage(
    from,
    `What should I change for #${ref}?\n\n` +
      `Current:\n` +
      `${entry.quantity} x ${entry.item} = ₦${Number(entry.total).toLocaleString()}\n\n` +
      ledgerEditGuide(ref),
    'ledger_edit_ask_details'
  );
}


async function handlePendingLedgerCorrectionConfirm(from, user, userInput) {
  const state = await getUserState(from);

  if (!state || state.state !== 'pending_ledger_correction_confirm') {
    return false;
  }

  const text = String(userInput || '').trim().toLowerCase();

  if (/^(no|n|cancel|stop)$/i.test(text)) {
    await deleteUserState(from);
    await safeSendMessage(from, '✅ Correction cancelled. No changes made.', 'ledger_correction_cancelled');
    return true;
  }

  if (!/^(yes|y|correct|confirm|do it|apply|1)$/i.test(text)) {
    await safeSendMessage(from, 'Please reply YES to apply the correction, or NO to cancel.', 'ledger_correction_waiting_confirm');
    return true;
  }

  try {
    const { entryId, updates, ref } = state.data || {};

    if (!entryId || !updates) {
      await deleteUserState(from);
      await safeSendMessage(from, 'I lost the correction details. Please try again.', 'ledger_correction_lost_state');
      return true;
    }

    const updated = await updateLedgerEntryById(user.id, entryId, {
      ...updates,
      ai_structured: {
        corrected_by_user: true,
        correction_raw: state.data.rawInput || null,
        previous: state.data.previous || null
      }
    });

    await deleteUserState(from);

    await sendLedgerSnapshot(
      from,
      user,
      'Last 10 Transactions',
      `✅ Corrected #${ref || ledgerRef(updated)}\n\n${updated.quantity} x ${updated.item} = ₦${Number(updated.total || 0).toLocaleString()}`
    );

    return true;
  } catch (error) {
    logger.error({ error: error.message, from: from.slice(-6) }, 'Ledger correction confirm failed');
    await safeSendMessage(from, '❌ Failed to apply correction. Please try EDIT manually.', 'ledger_correction_apply_failed');
    return true;
  }
}

async function handlePendingLedgerEdit(from, user, userInput) {
  const state = await getUserState(from);

  if (!state || state.state !== 'pending_ledger_edit') {
    return false;
  }

  const text = String(userInput || '').trim();

  if (/^(help|guide|examples)$/i.test(text)) {
    await safeSendMessage(from, ledgerEditGuide(state.data.ref), 'ledger_edit_help_inside');
    return true;
  }

  if (/^(cancel|cancel edit|stop edit|abandon)$/i.test(text)) {
    await deleteUserState(from);
    await safeSendMessage(from, `❌ Edit cancelled for #${state.data.ref}.`, 'ledger_edit_cancelled');
    return true;
  }

  if (/^(done|finish|finished|end edit)$/i.test(text)) {
    await deleteUserState(from);
    await safeSendMessage(from, `✅ Finished editing #${state.data.ref}.`, 'ledger_edit_done');
    return true;
  }

  try {
    const entry = await findLedgerEntryByRef(user.id, state.data.ref);

    if (!entry) {
      await deleteUserState(from);
      await safeSendMessage(from, `I could not find #${state.data.ref}. Please try EDIT again.`, 'ledger_edit_not_found');
      return true;
    }

    const intent = await parseLedgerCorrectionIntent({
      userMessage: text,
      currentEntry: entry,
      recentEntries: [entry]
    });

    if (intent?.action === 'delete' && Number(intent.confidence || 0) >= 0.7) {
      await deleteUserState(from);
      await setUserState(from, 'pending_ledger_delete', {
        ref: state.data.ref,
        entryId: entry.id,
        startedAt: Date.now()
      }, 600);

      await safeSendMessage(
        from,
        `I understand — you want to delete #${state.data.ref}.\n\nReply YES to delete it, or NO to keep it.`,
        'ledger_edit_llm_delete_confirm'
      );
      return true;
    }

    if (intent?.action === 'done' && Number(intent.confidence || 0) >= 0.7) {
      await deleteUserState(from);
      await safeSendMessage(from, `✅ Finished editing #${state.data.ref}.`, 'ledger_edit_done_llm');
      return true;
    }

    if (intent?.action === 'cancel' && Number(intent.confidence || 0) >= 0.7) {
      await deleteUserState(from);
      await safeSendMessage(from, `❌ Edit cancelled for #${state.data.ref}.`, 'ledger_edit_cancelled_llm');
      return true;
    }

    let updates = null;

    if (intent?.action === 'update' && intent.updates) {
      updates = Object.fromEntries(
        Object.entries(intent.updates).filter(([_, v]) => v !== null && v !== undefined && v !== '')
      );
    }

    if (!updates || Object.keys(updates).length === 0) {
      updates = await parseLedgerEdit(entry, text);
    }

    if (!updates || Object.keys(updates).length === 0) {
      await safeSendMessage(
        from,
        `I didn’t understand the change for #${state.data.ref}.\n\n` + ledgerEditGuide(state.data.ref),
        'ledger_edit_waiting'
      );
      return true;
    }

    return await applyLedgerEditAndStayOpen(from, user, entry, updates, text);
  } catch (error) {
    logger.error({ error: error.message, from: from.slice(-6) }, 'Pending ledger edit failed');
    await safeSendMessage(from, '❌ Failed to edit entry. Please try again.', 'ledger_pending_edit_failed');
    return true;
  }
}
async function handlePendingLedgerDelete(from, user, userInput) {
  const state = await getUserState(from);

  if (!state || state.state !== 'pending_ledger_delete') {
    return false;
  }

  const text = String(userInput || '').trim().toLowerCase();

  if (/^(help|guide)$/i.test(text)) {
    await safeSendMessage(
      from,
      `Delete Help for #${state.data.ref}\n\nYES → delete transaction\nNO → keep transaction\nCANCEL → keep transaction`,
      'ledger_delete_help_inside'
    );
    return true;
  }

  if (/^(no|n|cancel|stop)$/i.test(text)) {
    await deleteUserState(from);
    await safeSendMessage(from, `✅ Delete cancelled for #${state.data.ref}.`, 'ledger_delete_cancelled');
    return true;
  }

  if (!/^(yes|y|confirm|delete|1)$/i.test(text)) {
    await safeSendMessage(
      from,
      `Please confirm delete for #${state.data.ref}.\n\nYES → delete\nNO → cancel\nHELP → guide`,
      'ledger_delete_waiting'
    );
    return true;
  }

  try {
    const entry = await findLedgerEntryByRef(user.id, state.data.ref);

    if (!entry) {
      await deleteUserState(from);
      await safeSendMessage(from, `I could not find #${state.data.ref}.`, 'ledger_delete_not_found');
      return true;
    }

    const review = await reviewLedgerAction({
      userMessage: text,
      intendedAction: {
        intent: 'ledger_delete'
      },
      candidateEntries: [entry],
      plannedAction: {
        intent: 'ledger_delete',
        target_ref: ledgerRef(entry),
        target_id: entry.id,
        target_item: entry.item
      }
    });

    if (!review?.approved) {
      await safeSendMessage(
        from,
        review?.user_reply ||
          `I am not fully sure #${ledgerRef(entry)} is the transaction you want to remove. Please confirm again.`,
        'ledger_delete_review_rejected'
      );
      return true;
    }

    const deleted = await deleteLedgerEntryById(user.id, entry.id);

    await setUserLastAction(from, {
      action: 'delete',
      entry: deleted,
      at: Date.now()
    }, 3600);

    await sendLedgerSnapshot(
      from,
      user,
      'Last 10 Transactions',
      `🗑 Deleted #${ledgerRef(deleted)}\nUNDO → restore\nHELP → guide`
    );

    return true;
  } catch (error) {
    logger.error({ error: error.message, from: from.slice(-6) }, 'Pending ledger delete failed');
    await safeSendMessage(from, '❌ Failed to delete. Please try again.', 'ledger_pending_delete_failed');
    return true;
  }
}


function extractLastMoneyNumber(text) {
  const nums = String(text || '').match(/\d[\d,]*/g) || [];
  if (nums.length < 2) return null;
  return Number(nums[nums.length - 1].replace(/,/g, ''));
}

function hasPriceMeaning(text, kind) {
  const t = String(text || '').toLowerCase();

  if (kind === 'each') {
    return (
      /\b(each|per|apiece|for one|every|unit price|rate)\b/i.test(t) ||
      /(^|\s)(@|x|×)(\s*)\d[\d,]*/i.test(t) ||
      /\bat\s*₦?\s*\d[\d,]*/i.test(t)
    );
  }

  if (kind === 'total') {
    return (
      /\b(total|altogether|all together|for all|final amount|lump sum)\b/i.test(t) ||
      /\bfor\s+total\s+₦?\s*\d[\d,]*/i.test(t)
    );
  }

  return false;
}

function inferPricingMode(raw, parsed) {
  const mode = String(parsed?.pricing_mode || '').toLowerCase();

  if (['unit', 'each', 'per_unit'].includes(mode)) return 'unit';
  if (['total', 'sum'].includes(mode)) return 'total';
  if (mode === 'ambiguous') return 'ambiguous';

  if (hasPriceMeaning(raw, 'each')) return 'unit';
  if (hasPriceMeaning(raw, 'total')) return 'total';

  return null;
}

function normalizePricingByMode(raw, parsed) {
  const qty = Number(parsed?.quantity || 1);
  const price = extractLastMoneyNumber(raw);
  const mode = inferPricingMode(raw, parsed);

  if (!price || qty <= 0) return parsed;

  if (mode === 'unit') {
    parsed.unit_price = price;
    parsed.total = price * qty;
    parsed.pricing_mode = 'unit';
    parsed.requires_confirmation = false;
  }

  if (mode === 'total') {
    parsed.total = price;
    parsed.unit_price = qty > 0 ? price / qty : price;
    parsed.pricing_mode = 'total';
    parsed.requires_confirmation = false;
  }

  return parsed;
}

function shouldAskPriceAmbiguity(raw, parsed) {
  const qty = Number(parsed?.quantity || 1);
  const price = extractLastMoneyNumber(raw);
  const mode = inferPricingMode(raw, parsed);

  if (!price || qty <= 1) return null;
  if (mode === 'unit' || mode === 'total') return null;

  return { qty, price };
}

async function handleLedgerEdit(from, user, userInput) {
  try {
    const input = String(userInput || '').trim();

    const match = input.match(/^edit\s+#?(L[a-zA-Z0-9]{6,})([\s\S]*)$/i);

    if (!match) {
      await safeSendMessage(
        from,
        `Use:\nedit L123ABC\n\nThen say what to change.\n\nOr:\nedit L123ABC item to beans, quantity to 3, price to 50000`,
        'ledger_edit_help'
      );
      return true;
    }

    const ref = match[1];
    const correction = String(match[2] || '').trim();

    const entry = await findLedgerEntryByRef(user.id, ref);

    if (!entry) {
      await safeSendMessage(from, `I could not find #${ref}.`, 'ledger_edit_not_found');
      return true;
    }

    if (!correction) {
      await askForEditDetails(from, user, ledgerRef(entry), entry);
      return true;
    }

    const updates = await parseLedgerEdit(entry, correction);

    if (!updates || Object.keys(updates).length === 0) {
      await askForEditDetails(from, user, ledgerRef(entry), entry);
      return true;
    }

    return await applyLedgerEditAndStayOpen(from, user, entry, updates, correction);
  } catch (error) {
    logger.error({ error: error.message, from: from.slice(-6) }, 'Ledger edit failed');
    await safeSendMessage(from, '❌ Failed to edit entry. Please try again.', 'ledger_edit_failed');
    return true;
  }
}

function extractLastMoneyNumber(text) {
  const nums = String(text || '').match(/\d[\d,]*/g) || [];
  if (nums.length < 2) return null;
  return Number(nums[nums.length - 1].replace(/,/g, ''));
}

function hasPriceMeaning(text, kind) {
  const t = String(text || '').toLowerCase();

  if (kind === 'each') {
    return (
      /\b(each|per|apiece|for one|every|unit price|rate)\b/i.test(t) ||
      /(^|\s)(@|x|×)(\s*)\d[\d,]*/i.test(t) ||
      /\bat\s*₦?\s*\d[\d,]*/i.test(t)
    );
  }

  if (kind === 'total') {
    return (
      /\b(total|altogether|all together|for all|final amount|lump sum)\b/i.test(t) ||
      /\bfor\s+total\s+₦?\s*\d[\d,]*/i.test(t)
    );
  }

  return false;
}

function inferPricingMode(raw, parsed) {
  const mode = String(parsed?.pricing_mode || '').toLowerCase();

  if (['unit', 'each', 'per_unit'].includes(mode)) return 'unit';
  if (['total', 'sum'].includes(mode)) return 'total';
  if (mode === 'ambiguous') return 'ambiguous';

  if (hasPriceMeaning(raw, 'each')) return 'unit';
  if (hasPriceMeaning(raw, 'total')) return 'total';

  return null;
}

function normalizePricingByMode(raw, parsed) {
  const qty = Number(parsed?.quantity || 1);
  const price = extractLastMoneyNumber(raw);
  const mode = inferPricingMode(raw, parsed);

  if (!price || qty <= 0) return parsed;

  if (mode === 'unit') {
    parsed.unit_price = price;
    parsed.total = price * qty;
    parsed.pricing_mode = 'unit';
    parsed.requires_confirmation = false;
  }

  if (mode === 'total') {
    parsed.total = price;
    parsed.unit_price = qty > 0 ? price / qty : price;
    parsed.pricing_mode = 'total';
    parsed.requires_confirmation = false;
  }

  return parsed;
}

function shouldAskPriceAmbiguity(raw, parsed) {
  const qty = Number(parsed?.quantity || 1);
  const price = extractLastMoneyNumber(raw);
  const mode = inferPricingMode(raw, parsed);

  if (!price || qty <= 1) return null;
  if (mode === 'unit' || mode === 'total') return null;

  return { qty, price };
}

async function handleLedgerDelete(from, user, userInput) {
  try {
    const match = String(userInput || '').trim().match(/^(?:delete|remove)\s+#?(L[a-zA-Z0-9]{4,12})\b/i);

    if (!match) {
      await safeSendMessage(from, 'Use: DELETE L123ABC', 'ledger_delete_help');
      return true;
    }

    const ref = match[1].toUpperCase();
    const entry = await findLedgerEntryByRef(user.id, ref);

    if (!entry) {
      await safeSendMessage(from, `I could not find #${ref}.`, 'ledger_delete_not_found');
      return true;
    }

    await setUserState(from, 'pending_ledger_delete', {
      ref: ledgerRef(entry),
      entryId: entry.id,
      startedAt: Date.now()
    }, 1800);

    await safeSendMessage(
      from,
      `⚠️ Delete #${ledgerRef(entry)}?

${entry.quantity} x ${entry.item} = ₦${Number(entry.total || 0).toLocaleString()}

YES → delete
NO → cancel`,
      'ledger_delete_confirm'
    );

    return true;
  } catch (error) {
    logger.error({ error: error.message, from: from.slice(-6) }, 'Ledger delete failed');
    await safeSendMessage(from, '❌ Failed to delete entry. Please try again.', 'ledger_delete_failed');
    return true;
  }
}

function extractLastMoneyNumber(text) {
  const nums = String(text || '').match(/\d[\d,]*/g) || [];
  if (nums.length < 2) return null;
  return Number(nums[nums.length - 1].replace(/,/g, ''));
}

function hasPriceMeaning(text, kind) {
  const t = String(text || '').toLowerCase();

  if (kind === 'each') {
    return (
      /\b(each|per|apiece|for one|every|unit price|rate)\b/i.test(t) ||
      /(^|\s)(@|x|×)(\s*)\d[\d,]*/i.test(t) ||
      /\bat\s*₦?\s*\d[\d,]*/i.test(t)
    );
  }

  if (kind === 'total') {
    return (
      /\b(total|altogether|all together|for all|final amount|lump sum)\b/i.test(t) ||
      /\bfor\s+total\s+₦?\s*\d[\d,]*/i.test(t)
    );
  }

  return false;
}

function inferPricingMode(raw, parsed) {
  const mode = String(parsed?.pricing_mode || '').toLowerCase();

  if (['unit', 'each', 'per_unit'].includes(mode)) return 'unit';
  if (['total', 'sum'].includes(mode)) return 'total';
  if (mode === 'ambiguous') return 'ambiguous';

  if (hasPriceMeaning(raw, 'each')) return 'unit';
  if (hasPriceMeaning(raw, 'total')) return 'total';

  return null;
}

function normalizePricingByMode(raw, parsed) {
  const qty = Number(parsed?.quantity || 1);
  const price = extractLastMoneyNumber(raw);
  const mode = inferPricingMode(raw, parsed);

  if (!price || qty <= 0) return parsed;

  if (mode === 'unit') {
    parsed.unit_price = price;
    parsed.total = price * qty;
    parsed.pricing_mode = 'unit';
    parsed.requires_confirmation = false;
  }

  if (mode === 'total') {
    parsed.total = price;
    parsed.unit_price = qty > 0 ? price / qty : price;
    parsed.pricing_mode = 'total';
    parsed.requires_confirmation = false;
  }

  return parsed;
}

function shouldAskPriceAmbiguity(raw, parsed) {
  const qty = Number(parsed?.quantity || 1);
  const price = extractLastMoneyNumber(raw);
  const mode = inferPricingMode(raw, parsed);

  if (!price || qty <= 1) return null;
  if (mode === 'unit' || mode === 'total') return null;

  return { qty, price };
}

async function handleLedgerUndo(from, user) {
  try {
    const state = await getUserLastAction(from);

    if (state && state.state === 'ledger_last_action' && state.data?.entry) {
      const e = state.data.entry;

      const restored = await recordLedgerEntry(
        user.id,
        e.type,
        e.item,
        e.quantity,
        e.unit_price,
        e.total,
        e.raw_input || 'undo_restore',
        { restored_from: e.id, undo: true }
      );

      await setUserLastAction(from, {
        action: 'undo_restore',
        entry: restored,
        original: e,
        at: Date.now()
      }, 3600);

      await sendLedgerSnapshot(from, user, 'Last 10 Transactions', `↩️ Restored #${ledgerRef(restored)}
Type REDO to remove again.`);
      return true;
    }

    const entries = await getLedgerEntries(user.id, 3650, 1, 0);
    const latest = entries?.[0];

    if (!latest) {
      await safeSendMessage(from, 'Nothing to undo yet.', 'ledger_undo_empty');
      return true;
    }

    const deleted = await deleteLedgerEntryById(user.id, latest.id);

    await setUserLastAction(from, {
      action: 'undo_latest',
      entry: deleted,
      at: Date.now()
    }, 3600);

    await sendLedgerSnapshot(from, user, 'Last 10 Transactions', `↩️ Undone #${ledgerRef(deleted)}
Type REDO to restore.`);
    return true;
  } catch (error) {
    logger.error({ error: error.message, from: from.slice(-6) }, 'Ledger undo failed');
    await safeSendMessage(from, '❌ Failed to undo. Please try again.', 'ledger_undo_failed');
    return true;
  }
}

function extractLastMoneyNumber(text) {
  const nums = String(text || '').match(/\d[\d,]*/g) || [];
  if (nums.length < 2) return null;
  return Number(nums[nums.length - 1].replace(/,/g, ''));
}

function hasPriceMeaning(text, kind) {
  const t = String(text || '').toLowerCase();

  if (kind === 'each') {
    return (
      /\b(each|per|apiece|for one|every|unit price|rate)\b/i.test(t) ||
      /(^|\s)(@|x|×)(\s*)\d[\d,]*/i.test(t) ||
      /\bat\s*₦?\s*\d[\d,]*/i.test(t)
    );
  }

  if (kind === 'total') {
    return (
      /\b(total|altogether|all together|for all|final amount|lump sum)\b/i.test(t) ||
      /\bfor\s+total\s+₦?\s*\d[\d,]*/i.test(t)
    );
  }

  return false;
}

function inferPricingMode(raw, parsed) {
  const mode = String(parsed?.pricing_mode || '').toLowerCase();

  if (['unit', 'each', 'per_unit'].includes(mode)) return 'unit';
  if (['total', 'sum'].includes(mode)) return 'total';
  if (mode === 'ambiguous') return 'ambiguous';

  if (hasPriceMeaning(raw, 'each')) return 'unit';
  if (hasPriceMeaning(raw, 'total')) return 'total';

  return null;
}

function normalizePricingByMode(raw, parsed) {
  const qty = Number(parsed?.quantity || 1);
  const price = extractLastMoneyNumber(raw);
  const mode = inferPricingMode(raw, parsed);

  if (!price || qty <= 0) return parsed;

  if (mode === 'unit') {
    parsed.unit_price = price;
    parsed.total = price * qty;
    parsed.pricing_mode = 'unit';
    parsed.requires_confirmation = false;
  }

  if (mode === 'total') {
    parsed.total = price;
    parsed.unit_price = qty > 0 ? price / qty : price;
    parsed.pricing_mode = 'total';
    parsed.requires_confirmation = false;
  }

  return parsed;
}

function shouldAskPriceAmbiguity(raw, parsed) {
  const qty = Number(parsed?.quantity || 1);
  const price = extractLastMoneyNumber(raw);
  const mode = inferPricingMode(raw, parsed);

  if (!price || qty <= 1) return null;
  if (mode === 'unit' || mode === 'total') return null;

  return { qty, price };
}


function looksLikeBulkLedgerInput(text) {
  const raw = String(text || '').trim();
  if (!raw) return false;

  const parts = raw.split(/[,;\n]+|\s+\band\b\s+/i).map(x => x.trim()).filter(Boolean);
  return parts.length >= 2;
}


function splitLedgerSegments(text) {
  return String(text || '')
    .split(/[,;\n]+|\s+\band\b\s+/i)
    .map(x => x.trim())
    .filter(Boolean);
}

function segmentHasExplicitPricing(segment) {
  return hasPriceMeaning(segment, 'each') || hasPriceMeaning(segment, 'total');
}



function extractTrailingPlainPrice(segment) {
  const text = String(segment || '').trim();

  // Capture the final numeric token, with or without ₦/#/@/for
  const matches = [...text.matchAll(/(?:₦|#|@|for\s+)?\s*([0-9][0-9,]*(?:\.[0-9]+)?)/gi)];
  if (!matches.length) return 0;

  const last = matches[matches.length - 1];
  return Number(String(last[1] || '').replace(/,/g, '')) || 0;
}


function cleanLedgerItemName(item) {
  return String(item || '')
    .replace(/\b(now|i|a|been|just|come|came|sell|sold|sale|record|enter|add)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isBadZeroLLMEntry(entry) {
  const item = String(entry?.item || '');
  const qty = Number(entry?.quantity || entry?.qty || 1);
  const unit = Number(entry?.unit_price || 0);
  const total = Number(entry?.total || 0);
  const ambiguity = Number(entry?.ambiguity_price || 0);

  return (
    qty >= 100 &&
    unit <= 0 &&
    total <= 0 &&
    ambiguity <= 0 &&
    /\b\d+\s*(pcs?|pieces?|packs?|pack|cartons?|crates?|bags?|bottles?|kegs?)\b/i.test(item)
  );
}


function isConflictingQtyUnitLLMEntry(entry) {
  const item = String(entry?.item || '');
  const qty = Number(entry?.quantity || entry?.qty || 1);
  const total = Number(entry?.total || 0);
  const unit = Number(entry?.unit_price || 0);

  return (
    qty >= 100 &&
    total > 0 &&
    unit <= 1 &&
    /\b\d+\s*(pcs?|pieces?|packs?|pack|cartons?|crates?|bags?|bottles?|kegs?)\b/i.test(item)
  );
}

function dropConflictingQtyUnitEntries(entries) {
  if (!Array.isArray(entries)) return entries;
  return entries.filter(e => !isConflictingQtyUnitLLMEntry(e));
}

function dropBadZeroLLMEntries(entries) {
  if (!Array.isArray(entries)) return entries;

  return entries.filter(e => !isBadZeroLLMEntry(e));
}

function rescueQtyUnitPriceFromSegment(entry, segment) {
  const e = { ...(entry || {}) };
  const text = String(segment || '').trim();
  if (!text) return e;

  const price = extractLastMoneyNumber(text) || extractTrailingPlainPrice(text);
  if (!price) return e;

  // Match: 10packs 5000, 10 packs 5000, 5pcs for 20000, 4 pack for 16000
  const qtyUnitMatch = text.match(/\b(\d+)\s*(pcs?|pieces?|packs?|pack|cartons?|crates?|bags?|bag|bottles?|bottle|kegs?|keg|litres?|liters?|l|kg)\b/i);

  if (qtyUnitMatch) {
    const qty = Number(qtyUnitMatch[1]);
    const unitWord = qtyUnitMatch[2];

    if (qty > 0) {
      e.quantity = qty;

      // Preserve the item phrase before qty-unit, minus leading sales words.
      const beforeQty = text.slice(0, qtyUnitMatch.index).trim()
        .replace(/\b(i|now|just|come|came|sell|sold|sale|record|enter|add|mo|ta|mo ta)\b/gi, '')
        .replace(/\bof\b$/i, '')
        .trim();

      if (beforeQty && beforeQty.length >= 2) {
        e.item = cleanLedgerItemName(beforeQty);
      } else if (e.item) {
        e.item = String(e.item).replace(new RegExp(`\\b${qty}\\s*${unitWord}\\b`, 'i'), '').trim() || e.item;
      }

      e.unit = unitWord;
      e.ambiguity_price = price;

      // "for price" normally means total.
      if (/\bfor\s*[#₦]?\s*[0-9,.]+/i.test(text)) {
        e.total = price;
        e.unit_price = price / qty;
        e.pricing_mode = 'total';
        e.is_ambiguous = false;
      } else if (!segmentHasExplicitPricing(text) && qty > 1) {
        e.is_ambiguous = true;
        e.ambiguity_reason = 'qty_unit_price_without_each_or_total';
      }
    }
  }

  return e;
}


function applyNativeLedgerPricing(entry) {
  const e = { ...(entry || {}) };

  const qty = Math.max(1, Number(e.quantity || e.qty || 1));
  const price = Number(e.price || e.ambiguity_price || 0);
  const priceType = String(e.price_type || e.pricing_mode || '').toLowerCase();

  e.quantity = qty;

  if (price > 0 && (priceType === 'group_total' || priceType === 'total')) {
    e.total = price;
    e.unit_price = price / qty;
    e.pricing_mode = 'total';
    e.is_ambiguous = false;
    return e;
  }

  if (price > 0 && (priceType === 'unit_price' || priceType === 'unit' || priceType === 'each')) {
    e.unit_price = price;
    e.total = price * qty;
    e.pricing_mode = 'unit';
    e.is_ambiguous = false;
    return e;
  }

  if (price > 0 && priceType === 'ambiguous') {
    e.ambiguity_price = price;
    e.unit_price = 0;
    e.total = 0;
    e.pricing_mode = 'ambiguous';
    e.is_ambiguous = true;
    return e;
  }

  return normalizeLedgerPricing(e);
}

function forceAmbiguityFromOriginalSegments(userInput, entries) {
  const segments = splitLedgerSegments(userInput);
  if (!Array.isArray(entries) || !entries.length) return entries;

  const mapped = entries.map((entry, index) => {
    const segment = segments[index] || '';
    entry = rescueQtyUnitPriceFromSegment(entry, segment);
    const qty = Number(entry.quantity || 1);
    const price = Number(entry.ambiguity_price || extractLastMoneyNumber(segment) || extractTrailingPlainPrice(segment));

    if (
      qty > 1 &&
      price &&
      !segmentHasExplicitPricing(segment)
    ) {
      return {
        ...entry,
        is_ambiguous: true,
        ambiguity_price: price,
        ambiguity_reason: 'quantity_price_without_each_or_total'
      };
    }

    if (entry.item) entry.item = cleanLedgerItemName(entry.item);
    return entry;
  });

  return dropConflictingQtyUnitEntries(dropBadZeroLLMEntries(mapped));
}



function isMissingRealItemName(item) {
  const text = String(item || '').trim().toLowerCase();

  return (
    !text ||
    /^(pcs?|pieces?|packs?|pack|loafs?|loaves?|bags?|bag|cartons?|carton|crates?|crate|bottles?|bottle|kegs?|keg|units?|unit)$/i.test(text) ||
    /^\d+\s*(pcs?|pieces?|packs?|pack|loafs?|loaves?|bags?|bag|cartons?|carton|crates?|crate|bottles?|bottle|kegs?|keg|units?|unit)$/i.test(text)
  );
}


function settleQtyOnePricing(entry) {
  const e = { ...(entry || {}) };
  const qty = Number(e.quantity || e.qty || 1);
  const amount = Number(e.amount || e.ambiguity_price || e.total || e.unit_price || 0);

  if (qty === 1 && amount > 0 && e.is_ambiguous) {
    e.unit_price = amount;
    e.total = amount;
    e.pricing_mode = 'total';
    e.is_ambiguous = false;
  }

  return e;
}

function calculateNativeLedgerEntry(entry) {
  const e = { ...(entry || {}) };

  const qty = Math.max(1, Number(e.quantity || e.qty || 1));
  const amount = Number(
    e.amount ??
    e.price ??
    e.ambiguity_price ??
    e.total ??
    e.unit_price ??
    0
  );

  const mode = String(
    e.amount_mode ||
    e.price_type ||
    e.pricing_mode ||
    ''
  ).toLowerCase();

  e.quantity = qty;

  if (e.item) e.item = String(e.item).trim();

  if (!e.item || isMissingRealItemName(e.item) || !amount) {
    e.is_ambiguous = true;
    e.pricing_mode = 'ambiguous';
    e.ambiguity_price = amount || 0;
    e.missing_fields = Array.from(new Set([...(e.missing_fields || []), 'item']));
    return e;
  }

  if (mode === 'group_total' || mode === 'total') {
    e.total = amount;
    e.unit_price = amount / qty;
    e.pricing_mode = 'total';
    e.is_ambiguous = false;
    return e;
  }

  if (mode === 'unit_price' || mode === 'unit' || mode === 'each') {
    e.unit_price = amount;
    e.total = amount * qty;
    e.pricing_mode = 'unit';
    e.is_ambiguous = false;
    return e;
  }

  e.ambiguity_price = amount;
  e.unit_price = 0;
  e.total = 0;
  e.pricing_mode = 'ambiguous';
  e.is_ambiguous = true;
  return e;
}

async function handleBulkLedger(from, user, userInput, intentType) {
  const parsed = await parseBulkTransaction(userInput, intentType);

  let entries = Array.isArray(parsed?.entries) ? parsed.entries : [];
  logLedgerExam('llm_raw_entries', { userInput, parsed, entries });

  entries = entries.map(calculateNativeLedgerEntry).map(settleQtyOnePricing);

  logLedgerExam('after_native_calculation', { userInput, entries });

  if (!entries.length) {
    await safeSendMessage(
      from,
      '🤔 I could not clearly understand the ledger entries. Please resend it in one message.',
      'ledger_bulk_empty'
    );
    return true;
  }

  const missingItemEntries = entries.filter(e => isMissingRealItemName(e.item));

  if (missingItemEntries.length) {
    await setUserState(from, 'pending_bulk_ledger_ambiguity', {
      entries,
      rawInput: userInput,
      intentType,
      missingItemFirst: true,
      startedAt: Date.now()
    }, 300);

    const ask = missingItemEntries.map((e, i) => {
      return `${i + 1}. ${e.item || 'item'} — ₦${Number(e.ambiguity_price || e.amount || e.total || e.unit_price || 0).toLocaleString()}`;
    }).join('\n');

    await safeSendMessage(
      from,
      `I got the quantity and amount, but I need the real item name before saving.\n\n${ask}\n\nWhat item should I record for this?`,
      'ledger_missing_bulk_item_name_first'
    );
    return true;
  }

  const ambiguous = entries.filter(e => e.is_ambiguous);

  if (ambiguous.length) {
    await setUserState(from, 'pending_bulk_ledger_ambiguity', {
      entries,
      rawInput: userInput,
      intentType,
      clarification_message: parsed?.clarification_message || null,
      startedAt: Date.now()
    }, 300);

    const fallbackLines = ambiguous.map((e, i) => {
      const price = Number(e.ambiguity_price || e.amount || e.price || 0);
      return `${i + 1}. ${e.quantity} x ${e.item} — ₦${price.toLocaleString()}`;
    }).join('\n');

    const clarification = parsed?.clarification_message || `I want to confirm before I save this.

${fallbackLines}

Is the amount shown for each line the price for one item, or the total for the whole quantity?

Reply like:
1 total
or
1 each
or
all total
or CANCEL.`;

    await safeSendMessage(from, clarification, 'ledger_bulk_ambiguity');
    return true;
  }

  const saved = [];

  for (const e of entries) {
    const cleanEntry = settleQtyOnePricing(calculateNativeLedgerEntry(e));

    logLedgerExam('before_bulk_save_entry', { rawInput: userInput, entry: e });
    logLedgerExam('after_bulk_normalize_entry', { rawInput: userInput, cleanEntry });

    if (isMissingRealItemName(cleanEntry.item)) {
      await setUserState(from, 'pending_bulk_ledger_ambiguity', {
        entries,
        rawInput: userInput,
        intentType,
        startedAt: Date.now()
      }, 300);

      await safeSendMessage(
        from,
        `I got the quantity and amount, but I need the item name.\n\nWhat item are the ${cleanEntry.quantity} ${cleanEntry.item}?`,
        'ledger_missing_bulk_item_name'
      );
      return true;
    }

    const qty = Number(cleanEntry.quantity || 1);
    const unit = Number(cleanEntry.unit_price || 0);
    const total = Number(cleanEntry.total || 0);

    const dbType = cleanEntry.type === 'expense'
      ? 'expense'
      : (intentType === 'expense' ? 'expense' : 'sale');

    const rec = await recordLedgerEntry(
      user.id,
      dbType,
      cleanEntry.item,
      qty,
      unit,
      total,
      userInput,
      { ...cleanEntry, parsed_by: 'llm_clean_bulk' }
    );

    saved.push({ rec, e: { ...cleanEntry, quantity: qty, total } });
  }

  const summary = saved.map((x, i) => {
    return `${i + 1}. #${ledgerRef(x.rec)}: ${x.e.quantity} x ${x.e.item} = ₦${Number(x.e.total).toLocaleString()}`;
  }).join('\n');

  const grandTotal = saved.reduce((sum, x) => sum + Number(x.e.total || 0), 0);

  try {
    const latest = await getLedgerEntries(user.id, 10);
    const png = await renderLedgerPNG(latest, user.id, 'Last 10 Transactions');

    await sendWhatsAppImage(
      from,
      png.url,
      `✅ ${saved.length} entries saved\n\n${summary}\n\nGrand Total: ₦${grandTotal.toLocaleString()}`
    );
  } catch (error) {
    await safeSendMessage(
      from,
      `✅ ${saved.length} entries saved\n\n${summary}\n\nGrand Total: ₦${grandTotal.toLocaleString()}`,
      'ledger_bulk_saved_text'
    );
  }

  await setUserLastAction(from, {
    action: 'bulk_save',
    entries: saved.map(x => ({ ref: ledgerRef(x.rec), ...x.e })),
    rawInput: userInput,
    savedAt: Date.now()
  }, 600);

  return true;
}


function isOnlyUnitWordItem(item) {
  return /^(pcs?|pieces?|packs?|pack|loafs?|loaves?|bags?|cartons?|crates?|bottles?|kegs?|units?)$/i.test(String(item || '').trim());
}

async function handleLedger(from, user, userInput, intentType) {
  try {
    if (looksLikeBulkLedgerInput(userInput)) {
      return await handleBulkLedger(from, user, userInput, intentType);
    }

    const startTime = Date.now();
    const parsed = normalizePricingByMode(userInput, await parseTransaction(userInput, intentType));
    await recordAICost(user.id, intentType === 'sales' ? 'ledger_sale' : 'ledger_expense', 'groq_llama_3.3', parsed.input_tokens || 0, parsed.output_tokens || 0, 0.002, Date.now() - startTime);

    const dbType = intentType === 'sales' ? 'sale' : 'expense';

    if (isMissingRealItemName(parsed.item)) {
      await safeSendMessage(
        from,
        `I got the quantity and amount, but I need the item name.\n\nYou wrote: ${parsed.quantity} ${parsed.item} for ₦${Number(parsed.ambiguity_price || parsed.total || parsed.unit_price || 0).toLocaleString()}\n\nWhat item should I record?`,
        'ledger_missing_item_name'
      );
      return true;
    }

    let ambiguity = shouldAskPriceAmbiguity(userInput, parsed);

    if (ambiguity && Number(ambiguity.qty || parsed.quantity || 1) === 1) {
      ambiguity = null;
      parsed.unit_price = Number(ambiguity?.price || parsed.ambiguity_price || parsed.total || parsed.unit_price || 0) || parsed.unit_price;
      parsed.total = parsed.unit_price;
      parsed.pricing_mode = 'total';
      parsed.is_ambiguous = false;
    }

    if (ambiguity) {
      await setUserState(from, 'pending_ledger_ambiguity', {
        type: dbType,
        parsed,
        rawInput: userInput,
        qty: ambiguity.qty,
        price: ambiguity.price,
        startedAt: Date.now()
      }, 300);

      await safeSendMessage(
        from,
        `🤔 Please confirm the price for ${ambiguity.qty} x ${parsed.item}:\n\n` +
        `1. ₦${Number(ambiguity.price).toLocaleString()} TOTAL for all ${ambiguity.qty}\n` +
        `2. ₦${Number(ambiguity.price).toLocaleString()} EACH = ₦${Number(ambiguity.price * ambiguity.qty).toLocaleString()} total\n\n` +
        `3. Re-enter amount\n\n` +
        `Reply 1, 2, or 3.`,
        'ledger_price_ambiguity'
      );
      return;
    }

    if (parsed.requires_confirmation) {
      await setUserState(from, 'pending_ledger', { type: dbType, parsed, originalInput: userInput });
      await safeSendMessage(from, parsed.suggested_response, 'ledger_confirmation');
      return;
    }

    const cleanParsed = normalizeLedgerPricing(parsed);
    const entry = await recordLedgerEntry(user.id, dbType, cleanParsed.item, cleanParsed.quantity, cleanParsed.unit_price, cleanParsed.total, userInput, cleanParsed);
    const ref = ledgerRef(entry);

    try {
      const entries = await getLedgerEntries(user.id, 10);
      const png = await renderLedgerPNG(entries, user.id, 'Last 10 Transactions');
      await sendWhatsAppImage(
        from,
        png.url,
        `✅ Saved #${ref}\n${parsed.quantity} x ${parsed.item} = ₦${Number(parsed.total).toLocaleString()}`
      );
    } catch (previewError) {
      logger.warn({ error: previewError.message, userId: user.id }, 'Ledger PNG preview failed');
      await safeSendMessage(from, `✅ Saved #${ref}\n${parsed.quantity} x ${parsed.item} = ₦${Number(parsed.total).toLocaleString()}`, 'ledger_recorded');
    }
  } catch (error) {
    logger.error({ error: error.message, from: from.slice(-6) }, 'Ledger failed');
    await safeSendMessage(from, '❌ Failed to record. Please try again.', 'ledger_failed');
  }
}

async function handleReport(from, user) {
  try {
    const entries = await getLedgerEntries(user.id, 20);

    if (entries.length === 0) {
      await safeSendMessage(from, '📒 No transactions yet. Type "sales" to start.', 'empty_report');
      return;
    }

    const png = await renderLedgerPNG(entries, user.id, 'Ledger Report');
    await sendWhatsAppImage(from, png.url, '📊 Ledger report');

    await safeSendMessage(
      from,
      `📊 Ledger report sent as image.

Reply:
• REPORT PDF
• REPORT CSV
• REPORT EXCEL`,
      'ledger_report_image_sent'
    );
  } catch (error) {
    logger.error({ error: error.message, from: from.slice(-6) }, 'Report failed');
    await safeSendMessage(from, '❌ Failed to generate report.', 'report_failed');
  }
}
function extractLastMoneyNumber(text) {
  const nums = String(text || '').match(/\d[\d,]*/g) || [];
  if (nums.length < 2) return null;
  return Number(nums[nums.length - 1].replace(/,/g, ''));
}

function hasPriceMeaning(text, kind) {
  const t = String(text || '').toLowerCase();

  if (kind === 'each') {
    return (
      /\b(each|per|apiece|for one|every|unit price|rate)\b/i.test(t) ||
      /(^|\s)(@|x|×)(\s*)\d[\d,]*/i.test(t) ||
      /\bat\s*₦?\s*\d[\d,]*/i.test(t)
    );
  }

  if (kind === 'total') {
    return (
      /\b(total|altogether|all together|for all|final amount|lump sum)\b/i.test(t) ||
      /\bfor\s+total\s+₦?\s*\d[\d,]*/i.test(t)
    );
  }

  return false;
}

function inferPricingMode(raw, parsed) {
  const mode = String(parsed?.pricing_mode || '').toLowerCase();

  if (['unit', 'each', 'per_unit'].includes(mode)) return 'unit';
  if (['total', 'sum'].includes(mode)) return 'total';
  if (mode === 'ambiguous') return 'ambiguous';

  if (hasPriceMeaning(raw, 'each')) return 'unit';
  if (hasPriceMeaning(raw, 'total')) return 'total';

  return null;
}

function normalizePricingByMode(raw, parsed) {
  const qty = Number(parsed?.quantity || 1);
  const price = extractLastMoneyNumber(raw);
  const mode = inferPricingMode(raw, parsed);

  if (!price || qty <= 0) return parsed;

  if (mode === 'unit') {
    parsed.unit_price = price;
    parsed.total = price * qty;
    parsed.pricing_mode = 'unit';
    parsed.requires_confirmation = false;
  }

  if (mode === 'total') {
    parsed.total = price;
    parsed.unit_price = qty > 0 ? price / qty : price;
    parsed.pricing_mode = 'total';
    parsed.requires_confirmation = false;
  }

  return parsed;
}

function shouldAskPriceAmbiguity(raw, parsed) {
  const qty = Number(parsed?.quantity || 1);
  const price = extractLastMoneyNumber(raw);
  const mode = inferPricingMode(raw, parsed);

  if (!price || qty <= 1) return null;
  if (mode === 'unit' || mode === 'total') return null;

  return { qty, price };
}

async function handleLedgerRedo(from, user) {
  try {
    const state = await getUserLastAction(from);

    if (!state || state.state !== 'ledger_last_action' || !state.data?.entry) {
      await safeSendMessage(from, 'Nothing to redo yet.', 'ledger_redo_empty');
      return true;
    }

    const action = state.data.action;
    const e = state.data.entry;

    if (action === 'undo_restore') {
      const deleted = await deleteLedgerEntryById(user.id, e.id);

      await setUserLastAction(from, {
        action: 'redo_delete',
        entry: deleted,
        at: Date.now()
      }, 3600);

      await sendLedgerSnapshot(from, user, 'Last 10 Transactions', `↪️ Removed again #${ledgerRef(deleted)}
Type UNDO to restore.`);
      return true;
    }

    const restored = await recordLedgerEntry(
      user.id,
      e.type,
      e.item,
      e.quantity,
      e.unit_price,
      e.total,
      e.raw_input || 'redo_restore',
      { restored_from: e.id, redo: true }
    );

    await setUserLastAction(from, {
      action: 'redo_restore',
      entry: restored,
      original: e,
      at: Date.now()
    }, 3600);

    await sendLedgerSnapshot(from, user, 'Last 10 Transactions', `↪️ Redone #${ledgerRef(restored)}
Type UNDO to remove again.`);
    return true;
  } catch (error) {
    logger.error({ error: error.message, from: from.slice(-6) }, 'Ledger redo failed');
    await safeSendMessage(from, '❌ Failed to redo. Please try again.', 'ledger_redo_failed');
    return true;
  }
}

function extractLastMoneyNumber(text) {
  const nums = String(text || '').match(/\d[\d,]*/g) || [];
  if (nums.length < 2) return null;
  return Number(nums[nums.length - 1].replace(/,/g, ''));
}

function hasPriceMeaning(text, kind) {
  const t = String(text || '').toLowerCase();

  if (kind === 'each') {
    return (
      /\b(each|per|apiece|for one|every|unit price|rate)\b/i.test(t) ||
      /(^|\s)(@|x|×)(\s*)\d[\d,]*/i.test(t) ||
      /\bat\s*₦?\s*\d[\d,]*/i.test(t)
    );
  }

  if (kind === 'total') {
    return (
      /\b(total|altogether|all together|for all|final amount|lump sum)\b/i.test(t) ||
      /\bfor\s+total\s+₦?\s*\d[\d,]*/i.test(t)
    );
  }

  return false;
}

function inferPricingMode(raw, parsed) {
  const mode = String(parsed?.pricing_mode || '').toLowerCase();

  if (['unit', 'each', 'per_unit'].includes(mode)) return 'unit';
  if (['total', 'sum'].includes(mode)) return 'total';
  if (mode === 'ambiguous') return 'ambiguous';

  if (hasPriceMeaning(raw, 'each')) return 'unit';
  if (hasPriceMeaning(raw, 'total')) return 'total';

  return null;
}

function normalizePricingByMode(raw, parsed) {
  const qty = Number(parsed?.quantity || 1);
  const price = extractLastMoneyNumber(raw);
  const mode = inferPricingMode(raw, parsed);

  if (!price || qty <= 0) return parsed;

  if (mode === 'unit') {
    parsed.unit_price = price;
    parsed.total = price * qty;
    parsed.pricing_mode = 'unit';
    parsed.requires_confirmation = false;
  }

  if (mode === 'total') {
    parsed.total = price;
    parsed.unit_price = qty > 0 ? price / qty : price;
    parsed.pricing_mode = 'total';
    parsed.requires_confirmation = false;
  }

  return parsed;
}

function shouldAskPriceAmbiguity(raw, parsed) {
  const qty = Number(parsed?.quantity || 1);
  const price = extractLastMoneyNumber(raw);
  const mode = inferPricingMode(raw, parsed);

  if (!price || qty <= 1) return null;
  if (mode === 'unit' || mode === 'total') return null;

  return { qty, price };
}

async function handleLedgerReceipt(from, user, userInput) {
  try {
    const match = String(userInput || '').trim().match(/(?:print|receipt|invoice|show|view|generate|send)\s+#?(L?[a-zA-Z0-9-]+)/i);

    if (!match) {
      await safeSendMessage(from, 'Use: print L123ABC receipt', 'ledger_receipt_help');
      return true;
    }

    const ref = match[1];
    const entry = await findLedgerEntryByRef(user.id, ref);

    if (!entry) {
      await safeSendMessage(from, `I could not find #${ref}.`, 'ledger_receipt_not_found');
      return true;
    }

    const receipt = await renderReceiptPNG(entry, userInput.toLowerCase().includes('invoice') ? 'Transaction Invoice' : 'Transaction Receipt');
    await sendWhatsAppImage(from, receipt.url, `🧾 ${userInput.toLowerCase().includes('invoice') ? 'Invoice' : 'Receipt'} #${ledgerRef(entry)}`);

    return true;
  } catch (error) {
    logger.error({ error: error.message, from: from.slice(-6) }, 'Ledger receipt failed');
    await safeSendMessage(from, '❌ Failed to generate receipt. Please try again.', 'ledger_receipt_failed');
    return true;
  }
}



async function handleLedgerAmbiguityConfirmation(from, user, userInput) {
  const state = await getUserState(from);

  if (!state || state.state !== 'pending_ledger_ambiguity') {
    return false;
  }

  const choice = String(userInput || '').trim().toLowerCase();
  const data = state.data;
  const parsed = data.parsed;

  if (/^(cancel|stop|no)$/i.test(choice)) {
    await deleteUserState(from);
    await safeSendMessage(from, '✅ Cancelled. Send the transaction again when ready.', 'ledger_ambiguity_cancelled');
    return true;
  }

  if (/^(3|three|edit|change|reenter|re-enter)$/i.test(choice)) {
    await deleteUserState(from);
    await safeSendMessage(from, 'Okay. Please send the transaction again with the correct amount.', 'ledger_ambiguity_reenter');
    return true;
  }

  if (!/^(1|2|one|two)$/i.test(choice)) {
    await safeSendMessage(
      from,
      `Please reply 1, 2, or 3.\n\n` +
      `1. ₦${Number(data.price).toLocaleString()} TOTAL\n` +
      `2. ₦${Number(data.price).toLocaleString()} EACH\n` +
      `3. Re-enter amount`,
      'ledger_ambiguity_invalid'
    );
    return true;
  }

  const isEach = /^(2|two)$/i.test(choice);
  const unitPrice = isEach ? Number(data.price) : Number(data.price) / Number(data.qty);
  const total = isEach ? Number(data.price) * Number(data.qty) : Number(data.price);

  const entry = await recordLedgerEntry(
    user.id,
    data.type,
    parsed.item,
    data.qty,
    unitPrice,
    total,
    data.rawInput,
    { ...parsed, ambiguity_resolved: isEach ? 'each' : 'total' }
  );

  await deleteUserState(from);

  const ref = ledgerRef(entry);

  try {
    const entries = await getLedgerEntries(user.id, 10);
    const png = await renderLedgerPNG(entries, user.id, 'Last 10 Transactions');
    await sendWhatsAppImage(
      from,
      png.url,
      `✅ Saved #${ref}\n\n${data.qty} × ${parsed.item}\n@ ₦${Number(unitPrice).toLocaleString()} each\n\nTotal: ₦${Number(total).toLocaleString()}`
    );
  } catch (error) {
    await safeSendMessage(
      from,
      `✅ Saved #${ref}\n\n${data.qty} × ${parsed.item}\n@ ₦${Number(unitPrice).toLocaleString()} each\n\nTotal: ₦${Number(total).toLocaleString()}`,
      'ledger_ambiguity_saved'
    );
  }

  return true;
}






function parseBulkAmbiguityChoices(input, ambiguousCount = 1) {
  const text = String(input || '').trim().toLowerCase();

  if (/^(cancel|stop|no)$/i.test(text)) return { cancel: true };

  const saysEach = /\b(each|unit|per|one|one item|one piece|one coke|for one|for 1|a piece|apiece)\b/i.test(text);
  const saysTotal = /\b(total|all|for all|altogether|together|whole|everything|all of them)\b/i.test(text);

  if (ambiguousCount === 1) {
    if (/^(1)$/i.test(text) || saysTotal) {
      return { choices: [{ index: 0, mode: 'total' }] };
    }

    if (/^(2|two|one)$/i.test(text) || saysEach) {
      return { choices: [{ index: 0, mode: 'each' }] };
    }

    if (/^(a)$/i.test(text)) return { choices: [{ index: 0, mode: 'each' }] };
    if (/^(b)$/i.test(text)) return { choices: [{ index: 0, mode: 'total' }] };
  }

  if (/^(all total|total all|all)$/i.test(text)) {
    return { choices: Array.from({ length: ambiguousCount }, (_, i) => ({ index: i, mode: 'total' })) };
  }

  if (/^(all each|each all|each)$/i.test(text)) {
    return { choices: Array.from({ length: ambiguousCount }, (_, i) => ({ index: i, mode: 'each' })) };
  }

  const choices = [];
  const re = /(\d+)\s*(a|b|each|unit|per|total|all)\b/gi;
  let m;

  while ((m = re.exec(text)) !== null) {
    choices.push({
      index: Number(m[1]) - 1,
      mode: /^(a|each|unit|per)$/i.test(m[2]) ? 'each' : 'total'
    });
  }

  return { choices };
}

async function handleBulkLedgerAmbiguityConfirmation(from, user, userInput) {
  const state = await getUserState(from);

  if (!state || state.state !== 'pending_bulk_ledger_ambiguity') {
    return false;
  }

  const currentStateEntries = Array.isArray(state?.data?.entries) ? state.data.entries : [];

  const missingItemIndex = currentStateEntries.findIndex(e => isMissingRealItemName(e.item));
  if (missingItemIndex >= 0) {
    const answer = String(userInput || '').trim();

    if (/^(cancel|stop|no)$/i.test(answer)) {
      await deleteUserState(from);
      await safeSendMessage(from, '✅ Cancelled. Send the entry again when ready.', 'ledger_missing_item_cancelled');
      return true;
    }

    if (!answer || /^(each|all|total|1|2|one|two)$/i.test(answer)) {
      const e = currentStateEntries[missingItemIndex];
      await safeSendMessage(
        from,
        `I still need the item name first.\n\nWhat item are the ${e.quantity || ''} ${e.item || 'units'}?`,
        'ledger_missing_item_still_needed'
      );
      return true;
    }

    currentStateEntries[missingItemIndex].item = answer;
    currentStateEntries[missingItemIndex].missing_fields = (currentStateEntries[missingItemIndex].missing_fields || []).filter(f => f !== 'item');

    await setUserState(from, 'pending_bulk_ledger_ambiguity', {
      ...state.data,
      entries: currentStateEntries
    }, 300);

    const stillAmbiguous = currentStateEntries.filter(e => e.is_ambiguous);
    if (stillAmbiguous.length) {
      await safeSendMessage(
        from,
        `Got it — I will record it as ${answer}.\n\nNow should the amount be EACH or TOTAL?\n\nReply each or total.`,
        'ledger_missing_item_fixed_need_price'
      );
      return true;
    }
  }

  const currentAmbiguousCount = currentStateEntries.filter(e => e.is_ambiguous).length || 1;
  const originalClarificationInput = String(userInput || '');
  const lowerReply = String(userInput || '').toLowerCase();

  // Natural confirmation shortcuts
  if (
    /\b(for all|all item|all items|all of them|for everything|total|altogether|no be one|not one|not each)\b/i.test(lowerReply)
  ) {
    userInput = 'all total';
  } else if (
    /\b(each|per item|one by one|for one|one each|unit price)\b/i.test(lowerReply)
  ) {
    userInput = 'all each';
  }

  const replyText = String(userInput || '').toLowerCase();

  // Natural confirmation resolver. This catches Pidgin/Nigerian replies like:
  // "na them all", "for all item no be one", "all of them", "not each"
  if (/\b(na them all|them all|for all|all item|all items|all of them|all total|total|altogether|together|no be one|not one|not each|for the .*|for all .*|for everythin[g]?)\b/i.test(replyText)) {
    userInput = 'all total';
  } else if (/\b(each|per item|per one|one by one|for one|one each|unit price|na one one)\b/i.test(replyText)) {
    userInput = 'all each';
  }

  let llmChoice = null;

  try {
    llmChoice = await parseLedgerClarification(currentStateEntries, originalClarificationInput);
    logLedgerExam('llm_clarification_choice', { userInput: originalClarificationInput, mutatedUserInput: userInput, llmChoice, currentStateEntries });
  } catch (error) {
    logger.warn({ error: error.message, userInput }, 'LLM clarification parse failed');
  }

  const parsedChoice = llmChoice?.choices?.length
    ? llmChoice
    : parseBulkAmbiguityChoices(userInput, currentAmbiguousCount);

  if (parsedChoice.cancel) {
    await deleteUserState(from);
    await safeSendMessage(from, '✅ Cancelled bulk entries. Send again when ready.', 'ledger_bulk_cancelled');
    return true;
  }

  const entries = currentStateEntries;
  const ambiguousIndexes = entries
    .map((e, i) => e.is_ambiguous ? i : -1)
    .filter(i => i >= 0);

  if (!parsedChoice.choices || !parsedChoice.choices.length) {
    await safeSendMessage(
      from,
      `Please confirm pricing mode.\n\nDo the prices mean:\nA. EACH\nB. ALL / TOTAL\n\nReply A, B, or 1 each, 2 total.\nOr CANCEL.`,
      'ledger_bulk_confirm_invalid'
    );
    return true;
  }

  // Apply choices. If there is only one ambiguous entry and user says "1" or "2",
  // map it to that ambiguous entry, not necessarily array index 0.
  for (const choice of parsedChoice.choices) {
    const targetIndex = ambiguousIndexes.length === 1 ? ambiguousIndexes[0] : choice.index;
    const e = entries[targetIndex];
    if (!e) continue;

    const qty = Number(e.quantity || 1);
    const overrideAmount = Number(choice.amount || choice.price || 0);
    const price = overrideAmount > 0
      ? overrideAmount
      : Number(e.ambiguity_price || e.amount || e.unit_price || e.total || 0);

    if (overrideAmount > 0) {
      e.amount = overrideAmount;
      e.ambiguity_price = overrideAmount;
    }

    if (choice.mode === 'each') {
      e.unit_price = price;
      e.total = price * qty;
      e.pricing_mode = 'unit';
      e.is_ambiguous = false;
    } else {
      e.total = price;
      e.unit_price = qty > 0 ? price / qty : price;
      e.pricing_mode = 'total';
      e.is_ambiguous = false;
    }
  }

  const stillAmbiguous = entries.filter(e => e.is_ambiguous);
  if (stillAmbiguous.length) {
    const msg = stillAmbiguous.map((e, i) => {
      const price = Number(e.ambiguity_price || e.unit_price || e.total || 0);
      const qty = Number(e.quantity || 1);
      return `${i + 1}. ${e.item} — ${qty} ${e.unit || 'unit(s)'} — ₦${price.toLocaleString()}`;
    }).join('\n');

    await setUserState(from, 'pending_bulk_ledger_ambiguity', {
      ...state.data,
      entries
    }, 300);

    await safeSendMessage(
      from,
      `I still need a little clarification before saving:

${msg}

Please reply naturally, for example:
• this is total
• this is each
• 1000 is for all 5
• 1000 is for one item
• cancel`,
      'ledger_bulk_still_ambiguous'
    );
    return true;
  }

  const saved = [];

  for (const e of entries) {
    logLedgerExam('before_bulk_save_entry', { rawInput: state.data.rawInput, entry: e });
    const cleanEntry = applyNativeLedgerPricing(e);
    logLedgerExam('after_bulk_normalize_entry', { rawInput: state.data.rawInput, cleanEntry });
    const qty = cleanEntry.quantity;
    const unit = cleanEntry.unit_price;
    const total = cleanEntry.total;
    const dbType = e.type === 'expense'
      ? 'expense'
      : (state.data.intentType === 'expense' ? 'expense' : 'sale');

    const rec = await recordLedgerEntry(
      user.id,
      dbType,
      e.item,
      qty,
      unit,
      total,
      state.data.rawInput,
      { ...cleanEntry, parsed_by: 'llm_bulk_confirmed' }
    );

    saved.push({ rec, e: { ...e, quantity: qty, total } });
  }

  await deleteUserState(from);

  const summary = saved.map((x, i) => {
    return `${i + 1}. #${ledgerRef(x.rec)}: ${x.e.quantity} x ${x.e.item} = ₦${Number(x.e.total).toLocaleString()}`;
  }).join('\n');

  const grandTotal = saved.reduce((sum, x) => sum + Number(x.e.total || 0), 0);

  try {
    const latest = await getLedgerEntries(user.id, 10);
    const png = await renderLedgerPNG(latest, user.id, 'Last 10 Transactions');
    await sendWhatsAppImage(
      from,
      png.url,
      `✅ ${saved.length} entries saved\n\n${summary}\n\nGrand Total: ₦${grandTotal.toLocaleString()}`
    );
  } catch (error) {
    await safeSendMessage(
      from,
      `✅ ${saved.length} entries saved\n\n${summary}\n\nGrand Total: ₦${grandTotal.toLocaleString()}`,
      'ledger_bulk_confirmed_saved'
    );
  }

  return true;
}

module.exports = {
  handleLedger,
  handleBulkLedger,
  handleReport,
  handleLedgerEdit,
  handleLedgerDelete,
  handleLedgerUndo,
  handleLedgerRedo,
  handleLedgerReceipt,
  handlePendingLedgerEdit,
  handlePendingLedgerDelete,
  handlePendingLedgerCorrectionConfirm,
  handleLedgerAmbiguityConfirmation,
  handleBulkLedgerAmbiguityConfirmation
};
