const {
  handleLedger,
  handleLedgerDelete,
  handleLedgerUndo,
  handleLedgerRedo,
  handleReport
} = require('../handlers/ledgerHandler');

async function executeIntent(intent, context) {
  const { from, user, message } = context;

  switch (intent.intent) {
    case 'ledger_undo':
      await handleLedgerUndo(from, user);
      return { success: true, message: null };

    case 'ledger_redo':
      await handleLedgerRedo(from, user);
      return { success: true, message: null };

    case 'ledger_delete':
      if (!intent.target_ref) {
        return { success: false, message: 'Which transaction should I delete?' };
      }
      await handleLedgerDelete(from, user, `delete ${intent.target_ref}`);
      return { success: true, message: null };

    case 'ledger_report':
      await handleReport(from, user);
      return { success: true, message: null };

    case 'ledger_create':
      await handleLedger(from, user, message, intent.metadata?.type || 'sales');
      return { success: true, message: null };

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
