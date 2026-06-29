const MAIN_MENU_PHRASES = [
  'TAI',
  'TAITAI',
  'MENU',
  'START',
  'MAIN MENU',
  'HELLO TAI',
  'TAI IS WAITING TO WORK FOR YOU HIT SEND TO START'
];

function normalizeMenuText(text = '') {
  return String(text || '')
    .trim()
    .replace(/[.!?]+$/g, '')
    .replace(/\s+/g, ' ')
    .toUpperCase();
}

function isMainMenuTrigger(text = '') {
  return MAIN_MENU_PHRASES.includes(normalizeMenuText(text));
}

module.exports = {
  MAIN_MENU_PHRASES,
  normalizeMenuText,
  isMainMenuTrigger
};
