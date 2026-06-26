const {
  getUserState,
  setUserState,
  deleteUserState,
  setUserLastAction,
  getUserLastAction
} = require('../config/redis');

const {
  getLedgerEntries,
  findLedgerEntryByRef,
  updateLedgerEntryById,
  deleteLedgerEntryById,
  recordLedgerEntry
} = require('../config/database');

const { safeSendMessage } = require('../utils/messageHelpers');
const ledgerOrchestrator = require('../services/ledgerOrchestrator');


function ledgerRef(entry) {
  return `L${String(entry?.id || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase()}`;
}

function isYes(text) {
  return /^(yes|y|confirm|sure|ok|okay|delete it|go ahead)$/i.test(String(text || '').trim());
}

function isNo(text) {
  return /^(no|n|cancel|stop|dont|don't|do not|leave it)$/i.test(String(text || '').trim());
}

function entryLine(e) {
  return `${Number(e.quantity || 1)} x ${e.item} = ₦${Number(e.total || 0).toLocaleString()}`;
}

function cleanLedgerUpdates(updates) {
  const raw = updates && typeof updates === 'object' ? updates : {};
  const clean = {};

  if (typeof raw.item === 'string' && raw.item.trim()) clean.item = raw.item.trim();

  if (raw.type === 'sale' || raw.type === 'expense') clean.type = raw.type;

  if (raw.quantity !== undefined && raw.quantity !== null && Number(raw.quantity) > 0) {
    clean.quantity = Number(raw.quantity);
  }

  if (raw.unit_price !== undefined && raw.unit_price !== null && Number(raw.unit_price) >= 0) {
    clean.unit_price = Number(raw.unit_price);
  }

  if (raw.total !== undefined && raw.total !== null && Number(raw.total) >= 0) {
    clean.total = Number(raw.total);
  }

  if (clean.quantity && clean.unit_price !== undefined && clean.total === undefined) {
    clean.total = clean.quantity * clean.unit_price;
  }

  if (clean.total !== undefined && clean.quantity && clean.unit_price === undefined) {
    clean.unit_price = clean.total / clean.quantity;
  }

  return clean;
}

function updateSummary(updates) {
  const parts = [];
  if (updates.item !== undefined) parts.push(`item → ${updates.item}`);
  if (updates.type !== undefined) parts.push(`type → ${updates.type}`);
  if (updates.quantity !== undefined) parts.push(`quantity → ${updates.quantity}`);
  if (updates.unit_price !== undefined) parts.push(`unit price → ₦${Number(updates.unit_price).toLocaleString()}`);
  if (updates.total !== undefined) parts.push(`total → ₦${Number(updates.total).toLocaleString()}`);
  return parts.join(', ');
}

function resolveRefFromRecent(intent, context) {
  let targetRef = intent.target_ref;

  if (!targetRef && intent.target_item && Array.isArray(context.recentEntries)) {
    const wanted = String(intent.target_item || '').toLowerCase();

    const matches = context.recentEntries
      .filter(e => {
        const item = String(e.item || '').toLowerCase();
        return item.includes(wanted) || wanted.includes(item);
      })
      .sort((a, b) => {
        const at = new Date(a.created_at || a.createdAt || 0).getTime();
        const bt = new Date(b.created_at || b.createdAt || 0).getTime();
        return bt - at;
      });

    const match = matches[0];
    if (match) targetRef = ledgerRef(match);
  }

  if (!targetRef && Array.isArray(context.recentEntries) && /\blast\b/i.test(String(context.message || ''))) {
    const match = context.recentEntries[0];
    if (match) targetRef = ledgerRef(match);
  }

  return targetRef || null;
}

// Legacy pending delete reply removed. Planner/executor owns delete flow.


async function executeIntent(intent, context) {
  const { from, user, message } = context;

  const currentState = await getUserState(from);

  if (currentState?.state === 'pending_ledger_delete') {
    if (isNo(message)) {
      await deleteUserState(from);
      return { success: true, message: '✅ Delete cancelled.' };
    }

    if (isYes(message)) {
      const pending = currentState.data || {};
      const targetRef = pending.target_ref;

      const review = await ledgerOrchestrator.executePlan(
        user,
        {
          intent: 'ledger_delete',
          confirmed: true,
          target_ref: targetRef,
          search: { ref: targetRef },
          from
        }
      );

      await deleteUserState(from);

      return {
        success: review?.success !== false,
        message: review?.message || null
      };
    }

    return {
      success: true,
      message: 'Please reply YES to delete or CANCEL to keep it.'
    };
  }

  switch (intent.intent) {
    case 'ledger_undo':
      await deleteUserState(from);
      return { success: false, message: 'Undo is being moved to the new planner engine.' };

    case 'ledger_redo':
      await deleteUserState(from);
      return { success: false, message: 'Redo is being moved to the new planner engine.' };

    case 'ledger_cancel':
      await deleteUserState(from);
      return { success: true, message: '✅ Current ledger mode cleared.' };

    
    case 'ledger_edit': {

      const review =
        await ledgerOrchestrator.executePlan(
          user,
          {
            ...intent,
            from
          }
        );

      return {
        success: review?.success !== false,
        message:
          review?.message ||
          'Ledger edit processed.'
      };
    }


    case 'ledger_delete': {
      const targetRef = resolveRefFromRecent(intent, context);

      if (!targetRef) {
        return {
          success: false,
          message: 'Which transaction should I delete? Send the Ref, like DELETE L123ABC.'
        };
      }

      const entry = await findLedgerEntryByRef(user.id, targetRef);

      if (!entry) {
        return {
          success: false,
          message: `I could not find #${targetRef}.`
        };
      }

      if (!intent.confirmed) {
        await setUserState(from, 'pending_ledger_delete', {
          target_ref: targetRef,
          entry_id: entry.id,
          item: entry.item,
          quantity: entry.quantity,
          total: entry.total
        }, 900);

        return {
          success: true,
          message:
            `⚠️ Confirm delete #${targetRef}?\n` +
            `${Number(entry.quantity || 1)} x ${entry.item} = ₦${Number(entry.total || 0).toLocaleString()}\n\n` +
            `Reply YES to delete or CANCEL to keep it.`
        };
      }

      const review =
        await ledgerOrchestrator.executePlan(
          user,
          {
            ...intent,
            confirmed: true,
            target_ref: targetRef
          }
        );

      await deleteUserState(from);

      return {
        success: review?.success !== false,
        message: review?.message || null
      };
    }

    case 'ledger_report': {
      const review =
        await ledgerOrchestrator.executePlan(
          user,
          {
            ...intent,
            from
          }
        );

      return {
        success: review?.success !== false,
        message: review?.message || null
      };
    }

    case 'ledger_create': {
      await deleteUserState(from);

      const review =
        await ledgerOrchestrator.executePlan(
          user,
          {
            ...intent,
            from
          }
        );

      return {
        success: review?.success !== false,
        message: review?.message || null
      };
    }


    default:
      return {
        success: false,
        message: intent.clarification || 'I can help with sales, expenses, corrections, reports, receipts, undo, redo, search, or grouping. What should I do in the ledger?'
      };
  }
}

module.exports = { executeIntent };
