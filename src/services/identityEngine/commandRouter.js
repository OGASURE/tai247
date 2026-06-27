const { getIdentity, saveIdentity, identitySummary } = require('./index');
const { maybeSendWelcomeGift } = require('../onboardingGiftService');

function cleanValue(v) {
  return String(v || '').trim().replace(/^[:=\-\s]+/, '').trim();
}

function parseIdentityCommand(message = '') {
  const text = String(message || '').trim();
  let m;

  if (/^(show|view)\s+(business\s+)?(profile|identity)$/i.test(text)) {
    return { action: 'show' };
  }

  if (/^(business\s+setup|setup\s+business|set\s+up\s+business|my\s+business)$/i.test(text)) {
    return { action: 'help' };
  }

  m = text.match(/^set\s+business\s+name\s+(.+)$/i) || text.match(/^my\s+business\s+(name\s+)?is\s+(.+)$/i);
  if (m) return { action: 'save', updates: { businessName: cleanValue(m[m.length - 1]), sourceChannel: 'whatsapp' } };

  m = text.match(/^set\s+(business\s+)?phone\s+(.+)$/i) || text.match(/^my\s+(business\s+)?phone\s+(is\s+)?(.+)$/i);
  if (m) return { action: 'save', updates: { phone: cleanValue(m[m.length - 1]), sourceChannel: 'whatsapp' } };

  m = text.match(/^set\s+(business\s+)?email\s+(.+)$/i) || text.match(/^my\s+(business\s+)?email\s+(is\s+)?(.+)$/i);
  if (m) return { action: 'save', updates: { email: cleanValue(m[m.length - 1]), sourceChannel: 'whatsapp' } };

  m = text.match(/^set\s+(business\s+)?address\s+(.+)$/i) || text.match(/^(our|my)\s+(business\s+)?address\s+(is\s+)?(.+)$/i);
  if (m) return { action: 'save', updates: { address: cleanValue(m[m.length - 1]), sourceChannel: 'whatsapp' } };

  m = text.match(/^set\s+(business\s+)?website\s+(.+)$/i) || text.match(/^my\s+(business\s+)?website\s+(is\s+)?(.+)$/i);
  if (m) return { action: 'save', updates: { website: cleanValue(m[m.length - 1]), sourceChannel: 'whatsapp' } };

  return null;
}

function helpMessage() {
  return (
    '🏢 My Business Setup\n\n' +
    'Send:\n' +
    '• set business name Oga Sure Auto Parts\n' +
    '• set business phone 08023862081\n' +
    '• set business address Lagos, Nigeria\n' +
    '• set business email sales@example.com\n' +
    '• show business profile\n\n' +
    'Once your name, phone and address are set, TAITAI will send your free vCard and Welcome Pack.'
  );
}

async function handleIdentityCommand({ user, message, from }) {
  const parsed = parseIdentityCommand(message);
  if (!parsed) return null;

  if (parsed.action === 'help') {
    return { handled: true, message: helpMessage() };
  }

  if (parsed.action === 'show') {
    const identity = await getIdentity(user.id);
    await maybeSendWelcomeGift(user, from).catch(() => null);
    return { handled: true, message: `🏢 Business Identity\n\n${identitySummary(identity)}` };
  }

  if (parsed.action === 'save') {
    const identity = await saveIdentity(user.id, parsed.updates);
    const gift = await maybeSendWelcomeGift(user, from).catch(() => null);

    return {
      handled: true,
      message:
        `✅ Business identity updated.\n\n${identitySummary(identity)}` +
        (gift?.sent ? '\n\n🎁 Your welcome gift has also been sent.' : '')
    };
  }

  return null;
}

module.exports = {
  parseIdentityCommand,
  handleIdentityCommand,
  helpMessage
};
