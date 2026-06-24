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

    
    case 'ledger_delete': {
      let targetRef = intent.target_ref;

      if (!targetRef && intent.target_item && Array.isArray(context.recentEntries)) {
        const wanted = String(intent.target_item || '').toLowerCase();

        const matches = context.recentEntries
          .filter(e =>
            String(e.item || '').toLowerCase().includes(wanted) ||
            wanted.includes(String(e.item || '').toLowerCase())
          )
          .sort((a, b) => {
            const aTime = new Date(a.created_at || a.createdAt || 0).getTime();
            const bTime = new Date(b.created_at || b.createdAt || 0).getTime();
            return bTime - aTime;
          });

        const match = matches[0];

        if (match) {
          targetRef = `L${String(match.id || '')
            .replace(/[^a-zA-Z0-9]/g, '')
            .slice(0, 6)
            .toUpperCase()}`;
        }
      }

      if (!targetRef) {
        return {
          success: false,
          message: 'Which transaction should I delete?'
        };
      }

      await handleLedgerDelete(
        from,
        user,
        `delete ${targetRef}`
      );

      return {
        success: true,
        message: null
      };
    }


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
