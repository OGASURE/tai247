
function looksLikeBareLedgerEntry(text) {
  const raw = String(text || '').trim();
  if (!raw) return false;

  // coke 5 1000
  // bread 10 for 15000
  // coke 5 1000 and bread 10 for 15000
  const pattern = /[a-zA-ZÀ-ÿ][a-zA-ZÀ-ÿ\s-]*\s+\d+\s*(?:pcs?|packs?|loafs?|loaves?|bags?|cartons?|crates?|bottles?|kegs?)?\s*(?:for\s*)?[#₦]?\s*\d[\d,]*/i;

  return pattern.test(raw);
}

const { setUserState, deleteUserState } = require('../config/redis');
const {
  handleLedger,
  handleBulkLedger,
  handleReport,
  handleLedgerEdit,
  handleLedgerDelete,
  handleLedgerUndo,
  handleLedgerRedo,
  handleLedgerReceipt,
  handlePendingLedgerEdit, handlePendingLedgerDelete, handleLedgerAmbiguityConfirmation, handleBulkLedgerAmbiguityConfirmation
} = require('../handlers/ledgerHandler');
const { safeSendMessage } = require('../utils/messageHelpers');

const BARE_COMMANDS = new Set(['sale', 'sales', 'sell', 'expense', 'expenses', 'ledger', 'bookkeeping', 'record']);
const END_COMMANDS = new Set(['end', 'stop', 'cancel', 'quit']);
const RESTART_COMMANDS = new Set(['restart', 'restart ledger', 'start ledger']);

function sessionState(agent) {
  return `agent_session:${agent.id}`;
}

function ledgerHelp(agent) {
  const name = agent?.name || 'Alhaji';

  return (
    `📒 ${name} is ready.\n\n` +
    `Send sales or expenses naturally:\n\n` +
    `Sales:\n` +
    `• I sold 2 bags of rice each at 20000\n` +
    `• Mo ta eja aro 4, each 15000\n\n` +
    `Expenses:\n` +
    `• I bought 1 dozen packaging bags for 500\n` +
    `• expense transport 3000\n\n` +
    `Commands:\n` +
    `• REPORT\n` +
    `• EDIT L123ABC\n` +
    `• DELETE L123ABC\n` +
    `• PRINT L123ABC RECEIPT\n` +
    `• UNDO / REDO\n` +
    `• DONE\n` +
    `• END`
  );
}

function looksLikeExpense(text) {
  return /\b(expense|expenses|bought|buy|paid|spend|spent|purchase|transport|rent|fuel|salary|wages|repair|packaging|nylon)\b/i.test(text);
}

function looksLikeReport(text) {
  return /\b(report|summary|balance|profit|loss)\b/i.test(text);
}

class LedgerWorkflowAgent {
  async process(from, user, message, messageId, agent) {
    const raw = String(message || '').trim();
    const text = raw.toLowerCase();
    const stateKey = sessionState(agent || { id: 'ledger' });

    if (text === 'ledger') {
      await setUserState(from, stateKey, { agentId: agent?.id || 'ledger', workflowType: 'ledger', updatedAt: Date.now() }, 86400);
      await safeSendMessage(from, ledgerHelp(agent || { name: 'Alhaji' }), 'ledger_help_fastpath');
      return true;
    }

    // MUST be first: bulk ambiguity confirmation owns the next reply.
    if (await handleBulkLedgerAmbiguityConfirmation(from, user, raw)) {
      return true;
    }

    if (looksLikeBareLedgerEntry(raw)) {
      return await handleBulkLedger(from, user, raw, 'sale');
    }

    // MUST be first: ambiguity confirmation owns the next reply.
    if (await handleLedgerAmbiguityConfirmation(from, user, raw)) {
      return true;
    }

    // MUST be first: pending conversational states own the next message.
    if (await handlePendingLedgerEdit(from, user, raw)) {
      return true;
    }

    if (await handlePendingLedgerDelete(from, user, raw)) {
      return true;
    }

    if (END_COMMANDS.has(text)) {
      await deleteUserState(from);
      await safeSendMessage(from, '✅ Ledger session ended. Type LEDGER anytime to start again.', 'ledger_ended');
      return true;
    }

    if (RESTART_COMMANDS.has(text)) {
      await setUserState(from, stateKey, { agentId: agent?.id || 'ledger', workflowType: 'ledger', startedAt: Date.now() }, 86400);
      await safeSendMessage(from, ledgerHelp(agent), 'ledger_restarted');
      return true;
    }

    await setUserState(from, stateKey, { agentId: agent?.id || 'ledger', workflowType: 'ledger', updatedAt: Date.now() }, 86400);

    if (!raw || BARE_COMMANDS.has(text)) {
      await safeSendMessage(from, ledgerHelp(agent), 'ledger_help');
      return true;
    }

    // Hard command routing before any sales parser.
    if (/^edit\b/i.test(raw)) {
      await handleLedgerEdit(from, user, raw);
      return true;
    }

    if (/^(delete|remove)\b/i.test(raw)) {
      await handleLedgerDelete(from, user, raw);
      return true;
    }

    if (/^undo$/i.test(raw)) {
      await handleLedgerUndo(from, user);
      return true;
    }

    if (/^redo$/i.test(raw)) {
      await handleLedgerRedo(from, user);
      return true;
    }

    if (/^(print|receipt|invoice|show|view|generate|send)\b/i.test(raw)) {
      await handleLedgerReceipt(from, user, raw);
      return true;
    }

    if (looksLikeReport(text)) {
      await handleReport(from, user, raw);
      return true;
    }

    if (looksLikeExpense(text)) {
      await handleLedger(from, user, raw, 'expense');
      return true;
    }

    await handleLedger(from, user, raw, 'sales');
    return true;
  }
}

module.exports = new LedgerWorkflowAgent();
