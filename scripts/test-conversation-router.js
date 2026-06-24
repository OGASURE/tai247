require('dotenv').config();

const { routeIntent } = require('../src/services/intentRouter');

const message = process.argv.slice(2).join(' ') || 'undo';

const context = {
  from: '2348023862081',
  user: { id: 'test-user' },
  message,
  workflowState: {
    state: 'pending_ledger_delete',
    data: { ref: 'L5C3302' }
  },
  lastAction: {
    state: 'ledger_last_action',
    data: {
      action: 'delete',
      entry: {
        id: '5c3302-test',
        type: 'sale',
        item: 'GID Bag',
        quantity: 5,
        unit_price: 2000,
        total: 10000
      }
    }
  },
  recentEntries: [
    { id: '5c3302-test', item: 'GID Bag', quantity: 5, total: 10000 }
  ],
  timestamp: Date.now()
};

(async () => {
  const intent = await routeIntent(message, context);
  console.log(JSON.stringify(intent, null, 2));
  process.exit(0);
})();
