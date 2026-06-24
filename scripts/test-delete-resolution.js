// Mock the intentExecutor with context
const context = {
  from: '2348023862081',
  user: { id: 'test-user' },
  recentEntries: [
    { id: '5c3302-test', item: 'GID Bag', quantity: 5, total: 10000 },
    { id: '4a9cd5-test', item: 'Garri', quantity: 5, total: 2500 },
    { id: '3b8e4f-test', item: 'Coke', quantity: 10, total: 10000 }
  ]
};

// Test cases
const testCases = [
  { intent: 'ledger_delete', target_ref: null, target_item: 'GID Bag' },
  { intent: 'ledger_delete', target_ref: null, target_item: 'Garri' },
  { intent: 'ledger_delete', target_ref: null, target_item: 'Coke' },
  { intent: 'ledger_delete', target_ref: 'L5C3302', target_item: null },
  { intent: 'ledger_delete', target_ref: null, target_item: 'NotExist' },
];

console.log('Testing target_item resolution:\n');

for (const test of testCases) {
  let targetRef = test.target_ref;
  
  if (!targetRef && test.target_item && Array.isArray(context.recentEntries)) {
    const wanted = String(test.target_item || '').toLowerCase();
    const match = context.recentEntries.find(e =>
      String(e.item || '').toLowerCase().includes(wanted) ||
      wanted.includes(String(e.item || '').toLowerCase())
    );

    if (match) {
      targetRef = `L${String(match.id || '')
        .replace(/[^a-zA-Z0-9]/g, '')
        .slice(0, 6)
        .toUpperCase()}`;
    }
  }

  console.log(`Input: target_item="${test.target_item}"`);
  console.log(`Resolved: ${targetRef || '❌ No match'}`);
  console.log('-'.repeat(30));
}
