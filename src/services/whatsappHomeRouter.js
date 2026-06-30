const { getUserState, setUserState } = require('../config/redis');

const HOME_STATE = 'main_menu';

async function markHomeMenu(from) {
  await setUserState(from, HOME_STATE, {}, 900);
}

async function handleHomeMenuChoice({ user, from, message }) {
  const state = await getUserState(from);
  if (state?.state !== HOME_STATE) return null;

  const choice = String(message || '').trim().toUpperCase();

  if (choice === 'A') {
    // Lazy require prevents circular dependency with myBizRouter.
    const { startMyBizJourney } = require('./identityEngine/myBizRouter');
    return { handled: true, message: await startMyBizJourney(user, from) };
  }

  if (choice === 'B') {
    return {
      handled: true,
      message:
        '📒 Ledger\n\nSend your sale or expense naturally.\n\nExample:\nI sold 3 tyres for 150000 at 50000 each\n\nSend TAITAI for TAI Workspace.'
    };
  }

  if (choice === 'C') {
    return {
      handled: true,
      message:
        '📄 CV Builder\n\nSend: CV\n\nTAI will guide you to create your professional CV.\n\nSend TAITAI for TAI Workspace.'
    };
  }

  if (choice === 'D') return { handled: true, message: '🧾 Receipts & Invoices are coming into this menu next.\n\nSend TAITAI for TAI Workspace.' };
  if (choice === 'E') return { handled: true, message: '🎨 Designs & Promotions are coming into this menu next.\n\nSend TAITAI for TAI Workspace.' };
  if (choice === 'F') return { handled: true, message: '📊 Reports\n\nSend: show ledger\n\nSend TAITAI for TAI Workspace.' };
  if (choice === 'G') return { handled: true, message: '🎧 Help / Support\n\nTell me what you need help with.\n\nSend TAITAI for TAI Workspace.' };
  if (choice === 'H') return { handled: true, message: '🔎 Search\n\nSearch is coming next.\n\nSend TAITAI for TAI Workspace.' };

  // Unknown/non-menu commands should pass through to product routers.
  // This prevents commands like SHOW CARD, QR, CV, receipt, etc. from being swallowed.
  return { handled: false };
}

module.exports = {
  markHomeMenu,
  handleHomeMenuChoice
};
