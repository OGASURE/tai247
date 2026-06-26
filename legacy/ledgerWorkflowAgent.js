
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
const { getLedgerEntries } = require('../config/database');
const {
  handleLedger,
  handleBulkLedger,
  handleReport,
  handleLedgerEdit,
  handleLedgerDelete,
  handleLedgerUndo,
  handleLedgerRedo,
  handleLedgerReceipt,
  handlePendingLedgerEdit, handlePendingLedgerDelete, handlePendingLedgerCorrectionConfirm, handleLedgerAmbiguityConfirmation, handleBulkLedgerAmbiguityConfirmation
} = require('../handlers/ledgerHandler');
const { safeSendMessage } = require('../utils/messageHelpers');
const { classifyLedgerFollowup } = require('../services/groqClient');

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


function ledgerRefFromEntry(entry) {
  const id = String(entry?.id || '');
  return id ? `L${id.slice(0, 6).toUpperCase()}` : '';
}

function looksLikeLedgerErrorComplaint(text) {
  const raw = String(text || '').trim().toLowerCase();
  return /\b(error|mistake|wrong|not correct|incorrect|you missed|misunderstood|i meant|i mean|change|correct|correction|wait|oh|look|unit price|price is|total should|qty should|quantity should)\b/i.test(raw);
}


function parseMoneyCorrectionAmount(text) {
  const raw = String(text || '').toLowerCase();

  const kMatch = raw.match(/(\d+(?:\.\d+)?)\s*k\b/);
  if (kMatch) return Number(kMatch[1]) * 1000;

  const m = raw.match(/(?:unit price|price|per|each|one|na)\D*(\d[\d,]*)/i);
  if (m) return Number(String(m[1]).replace(/,/g, ''));

  return 0;
}

function matchCorrectionEntry(entries, complaint) {
  const raw = String(complaint || '').toLowerCase();

  let best = null;
  let bestScore = 0;

  for (const e of entries || []) {
    const item = String(e.item || '').toLowerCase();
    const words = item.split(/\s+/).filter(w => w.length >= 4);

    let score = 0;
    if (item && raw.includes(item)) score += 10;

    for (const w of words) {
      if (raw.includes(w)) score += 4;
      // ground should match grounded
      if (w.endsWith('ed') && raw.includes(w.replace(/ed$/, ''))) score += 3;
    }

    if (score > bestScore) {
      best = e;
      bestScore = score;
    }
  }

  return bestScore >= 3 ? best : null;
}


class LedgerWorkflowAgent {
  async process(from, user, message, messageId, agent) {
    const raw = String(message || '').trim();
    const text = raw.toLowerCase();
    const stateKey = sessionState(agent || { id: 'ledger' });

    const activeState = await getUserState(from);

    // GLOBAL ESCAPE: must work from any ledger sub-state.
    if (/^(cancel|done|exit|stop|end|quit|reset)$/i.test(raw)) {
      await deleteUserState(from);
      await safeSendMessage(from, '✅ Cleared current ledger mode. Send LEDGER to start fresh.', 'ledger_global_escape');
      return true;
    }


    // Confirmation states MUST own the next reply before LLM follow-up routing.
    if (
      activeState &&
      (
        activeState.state === 'pending_ledger_ambiguity' ||
        activeState.state === 'pending_bulk_ledger_ambiguity'
      )
    ) {
      if (await handleBulkLedgerAmbiguityConfirmation(from, user, raw)) return true;
      if (await handleLedgerAmbiguityConfirmation(from, user, raw)) return true;
    }

    if (activeState && activeState.state === 'pending_ledger_edit') {
      const looksLikeNewEntryWhileEditing = looksLikeBareLedgerEntry(raw) || /\b(i sell|i sold|just sell|sold|sell|bought|expense|paid|spent|mo ta|mo ra)\b/i.test(raw);
      const looksLikeCorrectionWhileEditing = looksLikeLedgerErrorComplaint(raw);

      if (looksLikeNewEntryWhileEditing || looksLikeCorrectionWhileEditing) {
        await deleteUserState(from);

        if (looksLikeCorrectionWhileEditing) {
          // Continue below into correction flow, not pending edit.
        } else {
          return await handleLedger(from, user, raw, 'sales');
        }
      } else {
        return await handlePendingLedgerEdit(from, user, raw);
      }
    }

    if (activeState && activeState.state === 'pending_ledger_delete') {
      return await handlePendingLedgerDelete(from, user, raw);
    }

    if (activeState && activeState.state === 'pending_ledger_correction_confirm') {
      return await handlePendingLedgerCorrectionConfirm(from, user, raw);
    }

    if (activeState && activeState.state === 'pending_ledger_correction') {
      if (/^(done|cancel|stop|end|quit)$/i.test(raw)) {
        await deleteUserState(from);
        await safeSendMessage(from, '✅ Correction mode closed.', 'ledger_correction_closed');
        return true;
      }

      if (/^ledger$/i.test(raw)) {
        await deleteUserState(from);
        await setUserState(from, stateKey, { agentId: agent?.id || 'ledger', workflowType: 'ledger', updatedAt: Date.now() }, 86400);
        await safeSendMessage(from, ledgerHelp(agent || { name: 'Alhaji' }), 'ledger_help_fastpath');
        return true;
      }

      if (
        looksLikeBareLedgerEntry(raw) ||
        /\b(i sell|i sold|just sell|now now|sold|sell|bought|expense|paid|spent|mo ta|mo ra|come sell)\b/i.test(raw)
      ) {
        await deleteUserState(from);
        return await handleLedger(from, user, raw, 'sales');
      }

      if (/\b(new entry|fresh entry|record it|save it|not correction|no correction|this one is new|na new sale|new sale)\b/i.test(raw)) {
        const original = activeState.data?.rawInput;
        await deleteUserState(from);

        if (original && looksLikeBareLedgerEntry(original)) {
          return await handleLedger(from, user, original, 'sales');
        }

        await safeSendMessage(from, 'Okay, send the new sale again and I will record it.', 'ledger_correction_cancel_new_entry');
        return true;
      }

      const entries = Array.isArray(activeState.data?.entries) ? activeState.data.entries : [];
      const pickedNumber = raw.match(/^\s*(\d+)\s*$/);
      let picked = null;

      const refMatch = raw.match(/\bL[A-Z0-9]{4,12}\b/i);

      if (/^(yes|y|correct|that one|na that)$/i.test(raw) && entries.length === 1) {
        picked = entries[0];
      } else if (pickedNumber) {
        picked = entries[Number(pickedNumber[1]) - 1];
      } else if (refMatch) {
        const ref = refMatch[0].toUpperCase();
        const found = await findLedgerEntryByFuzzyRef(user.id, ref);

        if (found?.entry) {
          const actualRef = ledgerRefFromEntry(found.entry);

          if (!found.exact) {
            await safeSendMessage(
              from,
              `I could not find #${found.wanted} exactly. Did you mean #${actualRef}?\n\n${found.entry.quantity} x ${found.entry.item} = ₦${Number(found.entry.total || 0).toLocaleString()}\n\nReply YES to edit this one, or send another reference.`,
              'ledger_fuzzy_ref_confirm'
            );

            await setUserState(from, 'pending_ledger_correction', {
              entries: [found.entry],
              rawInput: raw,
              suggestedRef: actualRef,
              startedAt: Date.now()
            }, 600);

            return true;
          }

          await deleteUserState(from);
          await handleLedgerEdit(from, user, `EDIT ${actualRef}`);
          return true;
        }

        await safeSendMessage(from, `I could not find #${ref}. Send the correct reference or reply with the item name.`, 'ledger_ref_not_found');
        return true;
      } else {
        const lowerRaw = raw.toLowerCase();
        picked = entries.find(e => String(e.item || '').toLowerCase().includes(lowerRaw) || lowerRaw.includes(String(e.item || '').toLowerCase()));
      }

      if (picked) {
        const ref = ledgerRefFromEntry(picked);
        await deleteUserState(from);
        await handleLedgerEdit(from, user, `EDIT ${ref}`);
        return true;
      }

      await safeSendMessage(from, `I hear you. Reply with the entry number, the item name, or the reference like L123ABC.`, 'ledger_correction_pick_invalid');
      return true;
    }

    if (looksLikeLedgerErrorComplaint(raw)) {
      const recent = await getLedgerEntries(user.id, 10);
      const entries = Array.isArray(recent) ? recent.slice(0, 10) : [];

      if (!entries.length) {
        await safeSendMessage(from, `I hear you. Send EDIT followed by the reference, for example EDIT L123ABC.`, 'ledger_correction_no_recent');
        return true;
      }

      const matched = matchCorrectionEntry(entries, raw);

      if (!matched) {
        const shortEntries = entries.slice(0, 3);
        await setUserState(from, 'pending_ledger_correction', {
          entries: shortEntries,
          rawInput: raw,
          startedAt: Date.now()
        }, 600);

        const lines = shortEntries.map((e, i) => {
          const item = String(e.item || 'item').slice(0, 32);
          return `${i + 1}. #${ledgerRefFromEntry(e)}: ${e.quantity} x ${item} = ₦${Number(e.total || 0).toLocaleString()}`;
        }).join('\n');

        await safeSendMessage(
          from,
          `I’m checking the recent ledger records. Which one has the error?\n\n${lines}\n\nReply with the number, like 1 or 2.`,
          'ledger_correction_pick_entry'
        );
        return true;
      }

      const unitPrice = parseMoneyCorrectionAmount(raw);

      if (!unitPrice) {
        await handleLedgerEdit(from, user, `EDIT ${ledgerRefFromEntry(matched)}`);
        return true;
      }

      const qty = Number(matched.quantity || 1);
      const total = qty * unitPrice;

      const updates = {
        quantity: qty,
        unit_price: unitPrice,
        total
      };

      await setUserState(from, 'pending_ledger_correction_confirm', {
        entryId: matched.id,
        ref: ledgerRefFromEntry(matched),
        previous: matched,
        updates,
        rawInput: raw,
        startedAt: Date.now()
      }, 600);

      await safeSendMessage(
        from,
        `I understand. You want to correct #${ledgerRefFromEntry(matched)}:\n\nCurrent:\n${matched.quantity} x ${matched.item} = ₦${Number(matched.total || 0).toLocaleString()}\n\nChange to:\n${qty} x ${matched.item} @ ₦${unitPrice.toLocaleString()} each\nTotal: ₦${total.toLocaleString()}\n\nReply YES to apply, or NO to cancel.`,
        'ledger_correction_confirm'
      );
      return true;
    }


    if (text === 'ledger') {
      await setUserState(from, stateKey, { agentId: agent?.id || 'ledger', workflowType: 'ledger', updatedAt: Date.now() }, 86400);
      await safeSendMessage(from, ledgerHelp(agent || { name: 'Alhaji' }), 'ledger_help_fastpath');
      return true;
    }

    // LLM-first follow-up routing for natural merchant complaints/corrections.
    // Do NOT run this for obvious new ledger entries.
    const clearlyNewLedgerEntry =
      looksLikeBareLedgerEntry(raw) ||
      /\b(i sell|i sold|just sell|now now|sold|sell|bought|expense|paid|spent|mo ta|mo ra|come sell)\b/i.test(raw);

    if (!clearlyNewLedgerEntry && !/^\s*(edit|delete|report|summary|undo|redo|done|cancel|ledger)\b/i.test(raw)) {
      try {
        const recentForIntent = await getLedgerEntries(user.id, 5);
        const followup = await classifyLedgerFollowup(raw, recentForIntent, activeState);

        if (
          followup?.intent === 'correction' &&
          ['high', 'medium'].includes(String(followup.confidence || '').toLowerCase())
        ) {
          const entries = Array.isArray(recentForIntent) ? recentForIntent.slice(0, 5) : [];

          await setUserState(from, 'pending_ledger_correction', {
            entries,
            rawInput: raw,
            llmFollowup: followup,
            startedAt: Date.now()
          }, 600);

          const lines = entries.slice(0, 3).map((e, i) => {
            const item = String(e.item || 'item').slice(0, 32);
            return `${i + 1}. #${ledgerRefFromEntry(e)}: ${e.quantity} x ${item} = ₦${Number(e.total || 0).toLocaleString()}`;
          }).join('\n');

          await safeSendMessage(
            from,
            `${followup.natural_reply || 'I hear you. Let’s find the wrong record.'}\n\nWhich entry should we correct?\n\n${lines}\n\nReply with the number, like 1 or 2.`,
            'ledger_llm_followup_correction'
          );
          return true;
        }
      } catch (error) {
        // Fall through to normal ledger handling if classifier fails.
      }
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
