
function looksLikePostSaveLedgerCorrection(text) {
  const raw = String(text || '').trim().toLowerCase();
  return /\b(wrong|mistake|error|look there is an error|there is an error|there is an error|look there is an error|no|not correct|incorrect|why|why did|i meant|i mean|change it|correct it|that is not|na wrong)\b/i.test(raw);
}





function looksLikeBareLedgerEntry(text) {
  const raw = String(text || '').trim();
  if (!raw) return false;

  const chunks = raw
    .split(/\r?\n|,|\band\b/gi)
    .map(x => x.trim())
    .filter(Boolean);

  function chunkLooksLedger(chunk) {
    // Needs at least one word and at least two numbers: item + qty + amount
    const hasWord = /[a-zA-ZÀ-ÿ]/.test(chunk);
    const nums = chunk.match(/[₦#]?\s*\d[\d,]*/g) || [];
    return hasWord && nums.length >= 2;
  }

  if (chunks.length >= 2 && chunks.some(chunkLooksLedger)) return true;

  return chunkLooksLedger(raw);
}

const { getUserState, setUserState, deleteUserState } = require('../config/redis');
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

    const activeState = await getUserState(from);

    if (activeState && activeState.state === 'pending_ledger_edit') {
      return await handlePendingLedgerEdit(from, user, raw);
    }

    if (activeState && activeState.state === 'pending_ledger_delete') {
      return await handlePendingLedgerDelete(from, user, raw);
    }

    if (text === 'ledger') {
      await setUserState(from, stateKey, { agentId: agent?.id || 'ledger', workflowType: 'ledger', updatedAt: Date.now() }, 86400);
      await safeSendMessage(from, ledgerHelp(agent || { name: 'Alhaji' }), 'ledger_help_fastpath');
      return true;
    }

    // MUST be first: bulk ambiguity confirmation owns the next reply.
    if (/^edit\s+L[A-Z0-9]+/i.test(raw)) {
      return await handleLedgerEdit(from, user, raw);
    }

    if (/^delete\s+L[A-Z0-9]+/i.test(raw)) {
      return await handleLedgerDelete(from, user, raw);
    }

    if (/\b(error|mistake|wrong|not correct|incorrect|i meant|i mean|unit price|price is|total should|quantity should|qty should|there is an error|look there is an error)\b/i.test(raw)) {
      await safeSendMessage(
        from,
        `I hear you. Let’s correct the last ledger entry.\n\nPlease tell me the exact change, for example:\n• edit LB4E531\n• unit price for Grounded Pepper is 4000\n• quantity is 4\n• total is 16000\n• delete LB4E531`,
        'ledger_error_correction_prompt'
      );
      return true;
    }

    if (await handleBulkLedgerAmbiguityConfirmation(from, user, raw)) {
      return true;
    }

    if (looksLikePostSaveLedgerCorrection(raw)) {
      const state = await getUserState(from);
      if (state && state.state === 'ledger_last_action') {
        const entries = Array.isArray(state.data?.entries) ? state.data.entries : [];
        const lastLines = entries.map((e, i) => {
          return `${i + 1}. #${e.ref || ''}: ${e.quantity || ''} x ${e.item || ''} = ₦${Number(e.total || 0).toLocaleString()}`;
        }).join('\n');

        await safeSendMessage(
          from,
          `I’m checking the last ledger record.\n\n${lastLines || 'I found your last saved entry.'}\n\nWhat should I change?\n\nExamples:\n• price should be 1500 each\n• total should be 40000\n• quantity should be 10\n• delete it\n• it is correct`,
          'ledger_post_save_correction_help'
        );
        return true;
      }
    }

    if (looksLikePostSaveLedgerCorrection(raw)) {
      const state = await require('../config/redis').getUserState(from);
      if (state && state.state === 'ledger_last_action') {
        await safeSendMessage(
          from,
          `I can help correct the last ledger entry.\n\nReply with what should change, for example:\n• price should be 1500 each\n• total should be 40000\n• quantity should be 10\n• delete it`,
          'ledger_post_save_correction_help'
        );
        return true;
      }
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
