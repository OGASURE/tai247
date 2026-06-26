const {
  updateLedgerEntryById,
  recordLedgerEntry,
  deleteLedgerEntryById
} = require('../config/database');

const { refOf } = require('./ledgerSearchService');
const { getBusinessProfileForUser } = require('./businessProfileService');

function num(v, fallback = null) {
  if (v === undefined || v === null || v === '') return fallback;
  const n = Number(String(v).replace(/,/g, ''));
  return Number.isFinite(n) ? n : fallback;
}

function cleanUpdate(update = {}) {
  const u = {};
  if (update.item) u.item = String(update.item).trim();
  if (update.type === 'sale' || update.type === 'expense') u.type = update.type;

  const quantity = num(update.quantity, null);
  const unitPrice = num(update.unit_price, null);
  const total = num(update.total, null);

  if (quantity !== null) u.quantity = quantity;
  if (unitPrice !== null) u.unit_price = unitPrice;
  if (total !== null) u.total = total;

  if (u.quantity !== undefined && u.unit_price !== undefined && u.total === undefined) {
    u.total = u.quantity * u.unit_price;
  }

  if (u.total !== undefined && u.quantity !== undefined && u.unit_price === undefined) {
    u.unit_price = u.quantity ? u.total / u.quantity : u.total;
  }

  u.ai_structured = {
    edited_by: 'ledger_action_executor',
    edited_at: new Date().toISOString()
  };

  return u;
}

function getUpdatePlan(plan = {}) {
  return plan.update || plan.updates || plan.changes || {};
}

function safeMoney(value) {
  const n = Number(value || 0);
  if (!Number.isFinite(n)) return 0;
  return n;
}

async function createEntry(user, plan) {
  const { recordLedgerEntry } = require('../config/database');

  const metadata = plan.metadata || {};
  const update = plan.update || plan.updates || {};

  const type = metadata.type || plan.type || 'sale';
  const item = plan.item || metadata.item || update.item || plan.target_item || 'item';
  const itemNote = plan.item_note || metadata.item_note || metadata.note || metadata.vendor || update.item_note || update.note || null;
  const quantity = Number(plan.quantity || metadata.quantity || update.quantity || 1);

  const unitPriceRaw =
    plan.unit_price ??
    metadata.unit_price ??
    update.unit_price ??
    metadata.price ??
    update.price ??
    0;

  const totalRaw =
    plan.total ??
    metadata.total ??
    update.total ??
    (Number(unitPriceRaw || 0) * quantity);

  let unitPrice = safeMoney(unitPriceRaw);
  let total = safeMoney(totalRaw);

  if ((!unitPrice || unitPrice <= 0) && quantity > 0 && total > 0) {
    unitPrice = safeMoney(total / quantity);
  }

  if ((!total || total <= 0) && quantity > 0 && unitPrice > 0) {
    total = safeMoney(unitPrice * quantity);
  }

  if (!item || item === 'item' || !quantity || quantity <= 0 || unitPrice <= 0 || total <= 0) {
    return {
      success: false,
      status: 'needs_standard_format',
      message:
        'Please use the standard format:\n\n' +
        'Sales:\n' +
        'I sold [quantity] [item] for [total amount] at [unit price] per unit\n\n' +
        'Expenses:\n' +
        'I bought [quantity] [item] for [total amount] at [unit price] per unit\n\n' +
        'Example:\n' +
        'I sold 7 Prime shaft for 70000 at 10000 per unit'
    };
  }

  const saved = await recordLedgerEntry(
    user.id,
    type,
    item,
    quantity,
    unitPrice,
    total,
    plan.original_message || '',
    {
      planner: true,
      item_note: itemNote,
      plan
    },
    itemNote
  );

  let message = `✅ Saved #L${String(saved.id).slice(0, 6).toUpperCase()}\n${quantity} x ${item}${itemNote ? ' — ' + itemNote : ''} = ₦${Number(total).toLocaleString()}`;

  try {
    const { getLedgerEntries } = require('../config/database');
    const { renderLedgerPNG } = require('./ledgerRenderer');
    const { sendWhatsAppImage } = require('./whatsappSender');

    const from = plan.from || plan.phone || plan.metadata?.from || plan.original_from;

    if (from) {
      const latest = await getLedgerEntries(user.id, 30, 10, 0);
      const profile = await getBusinessProfileForUser(user.id);
      const png = await renderLedgerPNG(latest, user.id, 'Last 10 Transactions', profile);

      if (png?.url) {
        await sendWhatsAppImage(from, png.url, message);
        return {
          success: true,
          status: 'created_image_sent',
          entry: saved,
          message: null
        };
      }
    }
  } catch (error) {
    // Do not fail the save because image generation failed.
  }

  return {
    success: true,
    status: 'created',
    entry: saved,
    message
  };
}


async function editEntry(user, plan) {
  const candidates = plan.searchResult || [];
  const entry = candidates[0];

  if (!entry) {
    return {
      success: false,
      status: 'needs_user_clarification',
      reason: 'no_candidate',
      message: 'I searched the ledger but could not find the record. Send the item name, amount, date, or ref.'
    };
  }

  if (candidates.length > 1 && !plan.confirmed && !((candidates[0]?.score || 0) >= 90 && (candidates[0]?.score || 0) >= ((candidates[1]?.score || 0) + 30))) {
    return {
      success: false,
      status: 'needs_user_clarification',
      reason: 'multiple_candidates',
      candidates,
      message:
        `I found ${candidates.length} possible records. Which one should I edit?\n\n` +
        candidates.slice(0, 5).map((e, i) =>
          `${i + 1}. #${refOf(e)} — ${e.quantity} x ${e.item} = ₦${Number(e.total || 0).toLocaleString()}`
        ).join('\n')
    };
  }

  const updates = cleanUpdate(getUpdatePlan(plan));

  if (!Object.keys(updates).filter(k => k !== 'ai_structured').length) {
    return {
      success: false,
      status: 'needs_user_clarification',
      reason: 'missing_updates',
      entry,
      message: `I found #${refOf(entry)} — ${entry.quantity} x ${entry.item} = ₦${Number(entry.total || 0).toLocaleString()}. What should I change?`
    };
  }

  const updated = await updateLedgerEntryById(user.id, entry.id, updates);

  return {
    success: true,
    status: 'executed',
    operation: 'edit',
    before: entry,
    after: updated,
    updates,
    message:
      `✅ Updated #${refOf(updated)}\n` +
      `${updated.quantity} x ${updated.item} = ₦${Number(updated.total || 0).toLocaleString()}`
  };
}

async function deleteEntry(user, plan) {
  const candidates = plan.searchResult || [];
  const entry = candidates[0];

  if (!entry) {
    return {
      success: false,
      status: 'needs_user_clarification',
      message: 'Which record should I delete? Send the ref, item, date, or amount.'
    };
  }

  const deleted = await deleteLedgerEntryById(user.id, entry.id);

  return {
    success: true,
    status: 'executed',
    operation: 'delete',
    entry: deleted,
    message: `🗑️ Deleted #${refOf(deleted)}`
  };
}

async function undoAction(user, plan) {
  return { success: false, status: 'needs_user_clarification', message: 'Undo is still handled by the legacy undo path for now.' };
}

async function redoAction(user, plan) {
  return { success: false, status: 'needs_user_clarification', message: 'Redo is still handled by the legacy redo path for now.' };
}

async function generateReport(user, plan) {
  const { getLedgerEntries } = require('../config/database');
  const { sendWhatsAppImage } = require('./whatsappSender');

  const from = plan.from || plan.phone || plan.metadata?.from || plan.original_from;

  const entries = await getLedgerEntries(user.id, 30, 500, 0);

  if (!entries || entries.length === 0) {
    return {
      success: true,
      status: 'empty_report',
      message: '📒 No transactions yet.'
    };
  }

  const { renderLedgerPNG } = require('./ledgerRenderer');
  const profile = await getBusinessProfileForUser(user.id);
  const png = await renderLedgerPNG(entries, user.id, 'Ledger Report', profile);

  if (from && png?.url) {
    await sendWhatsAppImage(from, png.url, '📊 Ledger report');
    return {
      success: true,
      status: 'report_image_sent',
      message: `📊 Ledger report sent as image.

Reply:
* REPORT PDF
* REPORT CSV
* REPORT EXCEL`
    };
  }

  return {
    success: true,
    status: 'report_ready',
    image: png,
    message: '📊 Ledger report generated.'
  };
}



module.exports = {
  createEntry,
  editEntry,
  deleteEntry,
  undoAction,
  redoAction,
  generateReport
};
