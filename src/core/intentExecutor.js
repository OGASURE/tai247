const {
  getUserState,
  deleteUserState,
  setUserLastAction,
  getUserLastAction
} = require('../config/redis');

const {
  getLedgerEntries,
  findLedgerEntryByRef,
  deleteLedgerEntryById,
  recordLedgerEntry
} = require('../config/database');

const { safeSendMessage } = require('../utils/messageHelpers');

const {
  handleLedger,
  handleLedgerUndo,
  handleLedgerRedo,
  handleReport
} = require('../handlers/ledgerHandler');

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

async function executePendingDeleteReply(intent, context) {
  const { from, user, message } = context;
  const state = await getUserState(from);

  if (!state || state.state !== 'pending_ledger_delete') return null;

  const ref = state.data?.ref;

  if (isNo(message) || intent.intent === 'ledger_cancel') {
    await deleteUserState(from);
    return {
      success: true,
      message: `❌ Delete cancelled for #${ref}.`
    };
  }

  if (isYes(message) || intent.intent === 'ledger_delete') {
    const entry = await findLedgerEntryByRef(user.id, ref);

    if (!entry) {
      await deleteUserState(from);
      return {
        success: false,
        message: `I could not find #${ref}.`
      };
    }

    const deleted = await deleteLedgerEntryById(user.id, entry.id);
    await deleteUserState(from);

    await setUserLastAction(from, {
      action: 'delete',
      entry: deleted,
      at: Date.now()
    }, 3600);

    return {
      success: true,
      message: `🗑️ Deleted #${ledgerRef(deleted)}\nUNDO → restore`
    };
  }

  return null;
}

async function executeIntent(intent, context) {
  const { from, user, message } = context;

  const pendingDeleteResult = await executePendingDeleteReply(intent, context);
  if (pendingDeleteResult) return pendingDeleteResult;

  switch (intent.intent) {
    case 'ledger_undo':
      await deleteUserState(from);
      await handleLedgerUndo(from, user);
      return { success: true, message: null };

    case 'ledger_redo':
      await deleteUserState(from);
      await handleLedgerRedo(from, user);
      return { success: true, message: null };

    case 'ledger_cancel':
      await deleteUserState(from);
      return { success: true, message: '✅ Current ledger mode cleared.' };

    case 'ledger_delete': {
      const targetRef = resolveRefFromRecent(intent, context);

      if (!targetRef) {
        return {
          success: false,
          message: 'Which transaction should I delete?'
        };
      }

      const entry = await findLedgerEntryByRef(user.id, targetRef);

      if (!entry) {
        return {
          success: false,
          message: `I could not find #${targetRef}.`
        };
      }

      await require('../config/redis').setUserState(from, 'pending_ledger_delete', {
        ref: ledgerRef(entry),
        entryId: entry.id,
        startedAt: Date.now()
      }, 1800);

      return {
        success: true,
        message: `⚠️ Delete #${ledgerRef(entry)}?\n\n${entryLine(entry)}\n\nYES → delete\nNO → cancel`
      };
    }

    case 'ledger_report':
      await handleReport(from, user);
      return { success: true, message: null };

    case 'ledger_create': {
      await deleteUserState(from);

      const rawType = String(intent.metadata?.type || '').toLowerCase();
      const intentType = rawType === 'expense' ? 'expense' : 'sales';

      await handleLedger(from, user, message, intentType);
      return { success: true, message: null };
    }

    case 'ledger_clarify':
      return {
        success: true,
        message: intent.clarification || 'Please explain that a little more.'
      };

    default:
      return {
        success: false,
        message: 'I did not understand that yet.'
      };
  }
}

module.exports = { executeIntent };
