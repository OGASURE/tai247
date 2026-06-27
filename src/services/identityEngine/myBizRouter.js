const { getIdentity, saveIdentity, identitySummary } = require('./index');
const { maybeSendWelcomeGift } = require('../onboardingGiftService');
const { sendMyBizDemo } = require('../whatsappMenuService');
const { sendBusinessCardPreview } = require('./businessCardPreviewService');
const {
  startWizard,
  getWizard,
  saveWizard,
  pauseWizard,
  clearWizard
} = require('../wizardEngine');

const WIZARD = 'business_identity';

const STEPS = [
  {
    key: 'businessName',
    label: 'Business Name',
    required: true,
    ask:
      '🏢 Business Identity Builder\n\n' +
      'Step 1 of 8: Business Name\n\n' +
      'Send your business name.\n\n' +
      'Example: Oga Sure Auto Parts'
  },
  {
    key: 'phone',
    label: 'Phone',
    required: true,
    ask:
      'Step 2 of 8: Business Phone\n\n' +
      'Send your business phone number.\n\n' +
      'Example: 08023862081'
  },
  {
    key: 'address',
    label: 'Address',
    required: true,
    ask:
      'Step 3 of 8: Business Address\n\n' +
      'Send your business address.\n\n' +
      'Example: Lagos, Nigeria'
  },
  {
    key: 'email',
    label: 'Email',
    required: false,
    ask:
      'Step 4 of 8: Business Email\n\n' +
      'Send your business email.\n\n' +
      'Example: sales@example.com\n\n' +
      'Reply SKIP if none.'
  },
  {
    key: 'website',
    label: 'Website / Social Link',
    required: false,
    ask:
      'Step 5 of 8: Website or Social Link\n\n' +
      'Send your website, Instagram, Facebook, or WhatsApp catalogue link.\n\n' +
      'Reply SKIP if none.'
  },
  {
    key: 'data.business_type',
    label: 'Business Type',
    required: false,
    ask:
      'Step 6 of 8: Business Type\n\n' +
      'What type of business is it?\n\n' +
      'Examples: Auto parts, Fashion, Restaurant, School, Consultant.\n\n' +
      'Reply SKIP if unsure.'
  },
  {
    key: 'data.business_note',
    label: 'Business Note',
    required: false,
    ask:
      'Step 7 of 8: Business Note\n\n' +
      'Tell customers what your business does in one short sentence.\n\n' +
      'Example: We sell genuine auto parts and deliver nationwide.\n\n' +
      'Reply SKIP if you want to add this later.'
  },
  {
    key: 'logoUrl',
    label: 'Logo',
    required: false,
    ask:
      'Step 8 of 8: Logo\n\n' +
      'Logo upload will be added next.\n\n' +
      'For now, reply SKIP to finish your profile.'
  }
];

function progressBar(percent) {
  const blocks = Math.round(percent / 10);
  return '█'.repeat(blocks) + '░'.repeat(10 - blocks);
}

function profileScore(identity = {}) {
  const data = identity.data || {};
  const checks = [
    ['Business Name', !!identity.businessName],
    ['Phone', !!identity.phone],
    ['Address', !!identity.address],
    ['Email', !!identity.email],
    ['Website/Social Link', !!identity.website],
    ['Business Type', !!data.business_type],
    ['Business Note', !!data.business_note],
    ['Logo', !!identity.logoUrl]
  ];

  const done = checks.filter(([, ok]) => ok).length;
  const percent = Math.round((done / checks.length) * 100);
  return { checks, done, total: checks.length, percent };
}

function journeyMessage(identity = {}) {
  const score = profileScore(identity);
  const data = identity.data || {};
  const requiredDone = !!(identity.businessName && identity.phone && identity.address);

  const lines = score.checks.map(([name, ok]) => `${ok ? '✅' : '⬜'} ${name}`);

  let unlock = '';

  if (!requiredDone) {
    unlock =
      '\n\n🎁 Complete Business Name, Phone and Address to unlock:\n' +
      '✓ Free Digital Business Card\n' +
      '✓ TAI Welcome Pack\n' +
      '✓ Branded Ledger Reports';
  } else if (!identity.logoUrl) {
    unlock =
      '\n\n🎉 You unlocked:\n' +
      '✓ Digital Business Card\n' +
      '✓ Welcome Pack\n\n' +
      'Next reward:\n' +
      'Upload your logo to unlock:\n' +
      '✓ Branded Receipts\n' +
      '✓ Branded Reports\n' +
      '✓ Professional Quotations';
  } else {
    unlock =
      '\n\n🏆 Strong business identity.\n' +
      'You are ready for branded receipts, invoices, reports and promotions.';
  }

  const missing = [];
  if (!identity.businessName) missing.push('Business Name');
  if (!identity.phone) missing.push('Phone');
  if (!identity.address) missing.push('Address');
  if (!identity.email) missing.push('Email');
  if (!identity.website) missing.push('Website/Social Link');
  if (!data.business_type) missing.push('Business Type');
  if (!data.business_note) missing.push('Business Note');
  if (!identity.logoUrl) missing.push('Logo');

  return (
    `🏢 Business Journey\n\n` +
    `${progressBar(score.percent)} ${score.percent}% complete\n\n` +
    lines.join('\n') +
    unlock +
    '\n\nReply:\n' +
    'NEXT - continue setup\n' +
    'LATER - continue another time\n' +
    'G - show profile\n' +
    'H - generate free card\n\n' +
    'Send TAITAI for main menu.'
  );
}

function getValue(identity, key) {
  if (key.startsWith('data.')) {
    return identity?.data?.[key.replace('data.', '')] || null;
  }
  return identity?.[key] || null;
}

function extractLinks(text = '') {
  const raw = String(text || '').trim();
  const parts = raw
    .split(/[,;\n]+/)
    .map(x => x.trim())
    .filter(Boolean);

  return parts.length ? parts : (raw ? [raw] : []);
}

async function saveStep(user, step, value) {
  const clean = String(value || '').trim();
  const identity = await getIdentity(user.id);
  const data = identity?.data || {};

  if (clean.toUpperCase() === 'SKIP') return identity;

  if (step.key === 'website') {
    const links = extractLinks(clean);
    return saveIdentity(user.id, {
      website: links[0] || clean,
      data: {
        ...data,
        social_links: links
      }
    });
  }

  if (step.key.startsWith('data.')) {
    const dataKey = step.key.replace('data.', '');
    return saveIdentity(user.id, {
      data: {
        ...data,
        [dataKey]: clean
      }
    });
  }

  return saveIdentity(user.id, {
    [step.key]: clean
  });
}

async function firstMissingStepIndex(user) {
  const identity = await getIdentity(user.id);

  for (let i = 0; i < STEPS.length; i++) {
    if (!getValue(identity, STEPS[i].key)) return i;
  }

  return STEPS.length;
}

async function askCurrentStep(from, wizard) {
  const step = STEPS[wizard.stepIndex];
  if (!step) return null;

  return (
    step.ask +
    '\n\nYou can reply:\n' +
    'SKIP - skip this step\n' +
    'LATER - pause setup\n' +
    'TAITAI - main menu'
  );
}

async function startMyBizJourney(user, from) {
  const identityAtStart = await getIdentity(user.id);
  if (!identityAtStart.businessName && !identityAtStart.phone && !identityAtStart.address) {
    await sendMyBizDemo(from).catch(() => null);
  }

  const stepIndex = await firstMissingStepIndex(user);

  if (stepIndex >= STEPS.length) {
    const identity = await getIdentity(user.id);
    return journeyMessage(identity);
  }

  await startWizard(from, WIZARD, { stepIndex }, 86400);

  return await askCurrentStep(from, { stepIndex });
}

async function finishOrContinue(user, from, nextIndex) {
  if (nextIndex >= STEPS.length) {
    await clearWizard(from);

    const gift = await maybeSendWelcomeGift(user, from).catch(() => null);
    const identity = await getIdentity(user.id);

    return (
      '🎉 Business Identity Builder complete.\n\n' +
      journeyMessage(identity) +
      (gift?.sent ? '\n\n🎁 Your free vCard and Welcome Pack have also been sent.' : '')
    );
  }

  await saveWizard(from, {
    wizardName: WIZARD,
    stepIndex: nextIndex
  }, 86400);

  return await askCurrentStep(from, { stepIndex: nextIndex });
}

async function handleMyBizRouter({ user, from, message }) {
  const text = String(message || '').trim();
  const upper = text.toUpperCase();

  if (upper === 'TAITAI') {
    await clearWizard(from);

    const { sendMainMenu } = require('../whatsappMenuService');
    const { markHomeMenu } = require('../whatsappHomeRouter');

    await sendMainMenu(from);
    await markHomeMenu(from);

    return { handled: true, silent: true };
  }

  if (/^(EXIT|CANCEL|STOP|DONE)$/i.test(text)) {
    await clearWizard(from);
    return {
      handled: true,
      message: '✅ Business setup closed. Send TAITAI anytime for the main menu.'
    };
  }

  if (/^mybiz$/i.test(text)) {
    return { handled: true, message: await startMyBizJourney(user, from) };
  }

  if (upper === 'G' || upper === 'SHOW PROFILE' || upper === 'PROFILE') {
    const identity = await getIdentity(user.id);
    await maybeSendWelcomeGift(user, from).catch(() => null);
    return {
      handled: true,
      message: `🏢 Business Identity\n\n${identitySummary(identity)}\n\n${journeyMessage(identity)}`
    };
  }

  if (upper === 'H' || upper === 'GENERATE CARD' || upper === 'FREE CARD') {
    const gift = await maybeSendWelcomeGift(user, from).catch(() => null);
    const identity = await getIdentity(user.id);

    return {
      handled: true,
      message: gift?.sent
        ? '🎁 Your free vCard and Welcome Pack have been sent.'
        : `Your profile is not complete yet.\n\n${journeyMessage(identity)}`
    };
  }

  if (upper === 'LATER') {
    const paused = await pauseWizard(from);
    return {
      handled: true,
      message: paused
        ? '✅ Business setup paused. Send MyBiz anytime to continue.'
        : 'No active setup to pause. Send MyBiz to start.'
    };
  }

  const wizard = await getWizard(from);
  if (!wizard || wizard.wizardName !== WIZARD) return null;

  if (upper === 'NEXT') {
    return {
      handled: true,
      message: await finishOrContinue(user, from, wizard.stepIndex)
    };
  }

  const step = STEPS[wizard.stepIndex];
  if (!step) {
    await clearWizard(from);
    return { handled: true, message: await startMyBizJourney(user, from) };
  }

  if (/^[A-H]$/.test(upper)) {
    return {
      handled: true,
      message:
        `You are currently on: ${step.label}.\n\n` +
        `Please type the actual ${step.label.toLowerCase()}, or reply SKIP, LATER, SHOW PROFILE, or TAITAI.`
    };
  }

  if (upper === 'SHOW PROFILE' || upper === 'PROFILE') {
    const identity = await getIdentity(user.id);
    return {
      handled: true,
      message: `🏢 Business Identity\n\n${identitySummary(identity)}\n\n${journeyMessage(identity)}`
    };
  }

  if (upper === 'GENERATE CARD' || upper === 'FREE CARD') {
    const gift = await maybeSendWelcomeGift(user, from).catch(() => null);
    const identity = await getIdentity(user.id);

    return {
      handled: true,
      message: gift?.sent
        ? '🎁 Your free vCard and Welcome Pack have been sent.'
        : `Your profile is not complete yet.\n\n${journeyMessage(identity)}`
    };
  }

  if (upper === 'SKIP' && step.required) {
    return {
      handled: true,
      message: `${step.label} is needed to unlock your free business card.\n\n${step.ask}`
    };
  }

  if (upper !== 'SKIP') {
    await saveStep(user, step, text);

    const identityAfterSave = await getIdentity(user.id);
    await sendBusinessCardPreview(
      from,
      identityAfterSave,
      `✨ Saved ${step.label}. Your business card is taking shape.`
    ).catch(() => null);
  }

  return {
    handled: true,
    message:
      (upper === 'SKIP' ? `⏭️ Skipped ${step.label}.\n\n` : `✅ Saved ${step.label}.\n\n`) +
      await finishOrContinue(user, from, wizard.stepIndex + 1)
  };
}

module.exports = {
  handleMyBizRouter,
  startMyBizJourney,
  profileScore,
  journeyMessage
};
