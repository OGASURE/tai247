const { setUserState, getUserState, deleteUserState } = require('../config/redis');
const { parseTransaction, parseLedgerEdit, parseBulkTransaction } = require('../services/groqClient');
const { recordLedgerEntry, getLedgerEntries, findLedgerEntryByRef, updateLedgerEntryById, deleteLedgerEntryById, recordAICost } = require('../config/database');
const { safeSendMessage } = require('../utils/messageHelpers');
const logger = require('../utils/logger');
const { renderLedgerPNG } = require('../services/ledgerRenderer');
const { renderReceiptPNG } = require('../services/receiptRenderer');
const { sendWhatsAppDocument, sendWhatsAppImage } = require('../services/whatsappSender');

function ledgerRef(entry) {
  return `L${String(entry?.id || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase()}`;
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

  m = text.match(/(?:price|unit price|unit_price)\s*(?:to|as)?\s*₦?\s*([0-9,.]+)/i);
  if (m) updates.unit_price = Number(m[1].replace(/,/g, ''));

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

    const updates = await parseLedgerEdit(entry, text);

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

    const deleted = await deleteLedgerEntryById(user.id, entry.id);

    await setUserState(from, 'ledger_last_action', {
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
    const match = String(userInput || '').trim().match(/L[a-zA-Z0-9]{6,}/i);

    if (!match) {
      await safeSendMessage(from, 'Use: DELETE L123ABC', 'ledger_delete_help');
      return true;
    }

    const ref = match[0];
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
    const state = await getUserState(from);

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

      await setUserState(from, 'ledger_last_action', {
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

    await setUserState(from, 'ledger_last_action', {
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

function forceAmbiguityFromOriginalSegments(userInput, entries) {
  const segments = splitLedgerSegments(userInput);
  if (!Array.isArray(entries) || !entries.length) return entries;

  return entries.map((entry, index) => {
    const segment = segments[index] || '';
    const qty = Number(entry.quantity || 1);
    const price = extractLastMoneyNumber(segment);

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

    return entry;
  });
}

async function handleBulkLedger(from, user, userInput, intentType) {
  const parsed = await parseBulkTransaction(userInput, intentType);

  let entries = Array.isArray(parsed?.entries) ? parsed.entries : [];
  entries = forceAmbiguityFromOriginalSegments(userInput, entries);

  if (!entries.length) {
    await safeSendMessage(from, '🤔 I could not understand the entries. Please send them one by one.', 'ledger_bulk_empty');
    return true;
  }

  const ambiguous = entries.filter(e => e.is_ambiguous);
  if (ambiguous.length) {
    await setUserState(from, 'pending_bulk_ledger_ambiguity', {
      entries,
      rawInput: userInput,
      intentType,
      startedAt: Date.now()
    }, 300);

    const msg = ambiguous.map((e, i) => {
      const price = Number(e.ambiguity_price || e.unit_price || e.total || 0);
      const qty = Number(e.quantity || 1);
      return `${i + 1}. ${qty} x ${e.item}: ₦${price.toLocaleString()} TOTAL or EACH?`;
    }).join('\n');

    await safeSendMessage(
      from,
      `🤔 Some entries need confirmation:\n\n${msg}\n\nReply like:\n1 each, 2 total\nor CANCEL.`,
      'ledger_bulk_ambiguity'
    );
    return true;
  }

  const saved = [];

  for (const e of entries) {
    const qty = Number(e.quantity || 1);
    const unit = Number(e.unit_price || 0);
    const total = Number(e.total || (qty * unit));
    const dbType = e.type === 'expense' ? 'expense' : (intentType === 'expense' ? 'expense' : 'sale');

    const rec = await recordLedgerEntry(
      user.id,
      dbType,
      e.item,
      qty,
      unit,
      total,
      userInput,
      { ...e, parsed_by: 'llm_bulk' }
    );

    saved.push({ rec, e: { ...e, quantity: qty, total } });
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
      'ledger_bulk_saved'
    );
  }

  return true;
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

    const ambiguity = shouldAskPriceAmbiguity(userInput, parsed);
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

    const entry = await recordLedgerEntry(user.id, dbType, parsed.item, parsed.quantity, parsed.unit_price, parsed.total, userInput, parsed);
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
    const state = await getUserState(from);

    if (!state || state.state !== 'ledger_last_action' || !state.data?.entry) {
      await safeSendMessage(from, 'Nothing to redo yet.', 'ledger_redo_empty');
      return true;
    }

    const action = state.data.action;
    const e = state.data.entry;

    if (action === 'undo_restore') {
      const deleted = await deleteLedgerEntryById(user.id, e.id);

      await setUserState(from, 'ledger_last_action', {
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

    await setUserState(from, 'ledger_last_action', {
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


function parseBulkAmbiguityChoices(input) {
  const text = String(input || '').trim().toLowerCase();

  if (/^(cancel|stop|no)$/i.test(text)) return { cancel: true };

  // Simple single ambiguous entry replies
  if (/^(1|one|total)$/i.test(text)) return { choices: [{ index: 0, mode: 'total' }] };
  if (/^(2|two|each|unit)$/i.test(text)) return { choices: [{ index: 0, mode: 'each' }] };

  const choices = [];
  const re = /(\d+)\s*(each|unit|per|total|all)/gi;
  let m;
  while ((m = re.exec(text)) !== null) {
    choices.push({
      index: Number(m[1]) - 1,
      mode: /each|unit|per/i.test(m[2]) ? 'each' : 'total'
    });
  }

  return { choices };
}

async function handleBulkLedgerAmbiguityConfirmation(from, user, userInput) {
  const state = await getUserState(from);

  if (!state || state.state !== 'pending_bulk_ledger_ambiguity') {
    return false;
  }

  const parsedChoice = parseBulkAmbiguityChoices(userInput);

  if (parsedChoice.cancel) {
    await deleteUserState(from);
    await safeSendMessage(from, '✅ Cancelled bulk entries. Send again when ready.', 'ledger_bulk_cancelled');
    return true;
  }

  const entries = Array.isArray(state.data?.entries) ? state.data.entries : [];
  const ambiguousIndexes = entries
    .map((e, i) => e.is_ambiguous ? i : -1)
    .filter(i => i >= 0);

  if (!parsedChoice.choices || !parsedChoice.choices.length) {
    await safeSendMessage(
      from,
      `Please reply with TOTAL or EACH.\n\nExamples:\n• 1 each\n• 1 total\n• each\n• total\n\nOr CANCEL.`,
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
    const price = Number(e.ambiguity_price || e.unit_price || e.total || 0);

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
      return `${i + 1}. ${qty} x ${e.item}: ₦${price.toLocaleString()} TOTAL or EACH?`;
    }).join('\n');

    await setUserState(from, 'pending_bulk_ledger_ambiguity', {
      ...state.data,
      entries
    }, 300);

    await safeSendMessage(
      from,
      `Still need confirmation:\n\n${msg}\n\nReply like: 1 each or 1 total.`,
      'ledger_bulk_still_ambiguous'
    );
    return true;
  }

  const saved = [];

  for (const e of entries) {
    const qty = Number(e.quantity || 1);
    const unit = Number(e.unit_price || 0);
    const total = Number(e.total || (qty * unit));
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
      { ...e, parsed_by: 'llm_bulk_confirmed' }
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
  handleReport,
  handleLedgerEdit,
  handleLedgerDelete,
  handleLedgerUndo,
  handleLedgerRedo,
  handleLedgerReceipt,
  handlePendingLedgerEdit,
  handlePendingLedgerDelete,
  handleLedgerAmbiguityConfirmation,
  handleBulkLedgerAmbiguityConfirmation
};
