require('dotenv').config();
const { deleteUserState, getUserState } = require('../src/config/redis');

const phone = process.argv[2];

if (!phone) {
  console.error('Usage: node scripts/reset-user-state.js 2348023862081');
  process.exit(1);
}

const candidates = Array.from(new Set([
  phone,
  String(phone).replace(/^234/, '0'),
  String(phone).replace(/^234/, ''),
].filter(Boolean)));

(async () => {
  for (const p of candidates) {
    const before = await getUserState(p);
    console.log(`Before ${p}:`, before);
    await deleteUserState(p);
    const after = await getUserState(p);
    console.log(`After ${p}:`, after);
  }

  console.log(`✅ Cleared possible state keys for ${phone}`);
  process.exit(0);
})();
