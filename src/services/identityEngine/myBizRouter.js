const { getIdentity, saveIdentity, identitySummary } = require('./index');
const { maybeSendWelcomeGift } = require('../onboardingGiftService');
const { sendMyBizDemo, sendMainMenu } = require('../whatsappMenuService');
const { markHomeMenu } = require('../whatsappHomeRouter');
const { sendBusinessCardPreview } = require('./businessCardPreviewService');
const {
  startWizard,
  getWizard,
  saveWizard,
  pauseWizard,
  clearWizard
} = require('../wizardEngine');
const logger = require('../../utils/logger');

const WIZARD = 'business_identity';

const STEPS = [
  { key: 'businessName', label: 'Business Name', required: true, example: 'Example: Oga Sure Auto Parts' },
  { key: 'phone', label: 'Business Phone', required: true, example: 'Example: 08023862081' },
  { key: 'address', label: 'Business Address', required: true, example: 'Example: Lagos, Nigeria' },
  { key: 'email', label: 'Business Email', required: false, example: 'Example: sales@example.com' },
  { key: 'website', label: 'Website / Social Link', required: false, example: 'Example: tai247.com, facebook.com/yourbusiness' },
  { key: 'data.business_type', label: 'Business Type', required: false, example: 'Example: Auto parts, Fashion, Restaurant' },
  { key: 'data.business_note', label: 'Business Note', required: false, example: 'Example: We sell genuine auto parts and deliver nationwide.' },
  { key: 'logoUrl', label: 'Logo', required: false, example: 'Reply SKIP for now. Logo upload comes next.' }
];

function dataOf(identity = {}) {
  return identity.data || identity.profileData || {};
}

function getValue(identity, key) {
  if (key.startsWith('data.')) return dataOf(identity)[key.replace('data.', '')] || null;
  return identity?.[key] || null;
}

function shortStepCaption(stepIndex) {
  const step = STEPS[stepIndex];
  if (!step) return '🎉 Business identity complete.';

  return `Step ${stepIndex + 1} of ${STEPS.length}

${step.label}

${step.example}

Reply LATER to continue another time.`;
}

function nextLabelForStep(stepIndex) {
  return STEPS[stepIndex]?.label || null;
}

function editCommandToStepIndex(upper = '') {
  const map = {
    'EDIT NAME': 0,
    'EDIT BUSINESS NAME': 0,
    'EDIT PHONE': 1,
    'EDIT ADDRESS': 2,
    'EDIT EMAIL': 3,
    'EDIT WEBSITE': 4,
    'EDIT LINK': 4,
    'EDIT SOCIAL': 4,
    'EDIT TYPE': 5,
    'EDIT BUSINESS TYPE': 5,
    'EDIT NOTE': 6,
    'EDIT LOGO': 7
  };
  return Object.prototype.hasOwnProperty.call(map, upper) ? map[upper] : null;
}

async function firstMissingStepIndex(user) {
  const identity = await getIdentity(user.id);

  for (let i = 0; i < STEPS.length; i++) {
    if (!getValue(identity, STEPS[i].key)) return i;
  }

  return STEPS.length;
}

async function saveStep(user, step, value) {
  const clean = String(value || '').trim();
  const identity = await getIdentity(user.id);
  const data = dataOf(identity);

  if (clean.toUpperCase() === 'SKIP') return identity;

  if (step.key === 'website') {
    const links = clean.split(/[,;\n]+/).map(x => x.trim()).filter(Boolean);
    return saveIdentity(user.id, {
      website: links[0] || clean,
      data: {
        ...data,
        social_links: links.length ? links : [clean]
      }
    });
  }

  if (step.key.startsWith('data.')) {
    return saveIdentity(user.id, {
      data: {
        ...data,
        [step.key.replace('data.', '')]: clean
      }
    });
  }

  return saveIdentity(user.id, { [step.key]: clean });
}

async function sendPreviewSafe(from, identity, caption, options = {}) {
  try {
    await sendBusinessCardPreview(from, identity, caption, options);
    return true;
  } catch (error) {
    logger.error({ error: error.message, stack: error.stack }, 'MYBIZ_PREVIEW_FAILED');
    return false;
  }
}

async function setStep(from, stepIndex, extra = {}) {
  await saveWizard(from, {
    wizardName: WIZARD,
    stepIndex,
    ...extra
  }, 86400);
}

async function startMyBizJourney(user, from) {
  const identity = await getIdentity(user.id);
  const stepIndex = await firstMissingStepIndex(user);

  if (stepIndex >= STEPS.length) {
    const sent = await sendPreviewSafe(
      from,
      identity,
      '🏆 Your business card is ready.\n\nSend EDIT NAME, EDIT PHONE, EDIT EMAIL, EDIT ADDRESS, EDIT WEBSITE, EDIT TYPE, or EDIT NOTE anytime.',
      { previewMode: false }
    );
    return sent ? null : '🏆 Your business card is ready.';
  }

  await setStep(from, stepIndex);

  const isFreshStart =
    stepIndex === 0 &&
    !identity.businessName &&
    !identity.phone &&
    !identity.address;

  if (isFreshStart && !dataOf(identity).mybiz_demo_sent) {
    await sendMyBizDemo(from).catch(error =>
      logger.error({ error: error.message }, 'MYBIZ_DEMO_FAILED')
    );

    await saveIdentity(user.id, {
      data: {
        ...dataOf(identity),
        mybiz_demo_sent: true,
        mybiz_demo_sent_at: new Date().toISOString()
      }
    });

    return null;
  }

  const sent = await sendPreviewSafe(
    from,
    identity,
    shortStepCaption(stepIndex),
    { nextLabel: nextLabelForStep(stepIndex) }
  );

  return sent ? null : shortStepCaption(stepIndex);
}
async function completeOrMoveNext(user, from, nextIndex, changedKey = null) {
  const identity = await getIdentity(user.id);

  if (nextIndex >= STEPS.length) {
    await clearWizard(from);

    const previewSent = await sendPreviewSafe(
      from,
      identity,
      '🎉 Business identity complete.\n\nYour final card is ready.',
      { changedKey, nextLabel: null }
    );

    await maybeSendWelcomeGift(user, from).catch(error =>
      logger.error({ error: error.message }, 'MYBIZ_WELCOME_GIFT_FAILED')
    );

    return { handled: true, silent: true };
  }

  await setStep(from, nextIndex);

  const sent = await sendPreviewSafe(
    from,
    identity,
    `🎉 Nice! Your card is growing.

${shortStepCaption(nextIndex)}`,
    {
      changedKey,
      nextLabel: nextLabelForStep(nextIndex)
    }
  );

  return sent
    ? { handled: true, silent: true }
    : { handled: true, message: `🎉 Saved.\n\n${shortStepCaption(nextIndex)}` };
}

async function handleMyBizRouter({ user, from, message }) {
  const text = String(message || '').trim();
  const upper = text.toUpperCase();

  if (upper === 'TAITAI') {
    await clearWizard(from);
    await sendMainMenu(from);
    await markHomeMenu(from);
    return { handled: true, silent: true };
  }

  if (/^(EXIT|CANCEL|STOP|DONE)$/i.test(text)) {
    await clearWizard(from);
    return { handled: true, message: '✅ Business setup closed. Send TAITAI anytime for the main menu.' };
  }

  if (/^mybiz$/i.test(text)) {
    return { handled: true, message: await startMyBizJourney(user, from) };
  }

  const editStep = editCommandToStepIndex(upper);
  if (editStep !== null) {
    await setStep(from, editStep, { editing: true });

    const identity = await getIdentity(user.id);
    await sendPreviewSafe(
      from,
      identity,
      shortStepCaption(editStep),
      { nextLabel: nextLabelForStep(editStep) }
    );

    return { handled: true, silent: true };
  }

  if (upper === 'G' || upper === 'SHOW PROFILE' || upper === 'PROFILE' || upper === 'SHOW CARD') {
    const identity = await getIdentity(user.id);
    await sendPreviewSafe(
      from,
      identity,
      '🏢 Current business profile.\n\nEdit anytime: EDIT NAME, EDIT PHONE, EDIT EMAIL, EDIT ADDRESS, EDIT WEBSITE, EDIT TYPE, EDIT NOTE.'
    );
    return { handled: true, silent: true };
  }

  if (upper === 'H' || upper === 'GENERATE CARD' || upper === 'FREE CARD') {
    await maybeSendWelcomeGift(user, from).catch(error =>
      logger.error({ error: error.message }, 'MYBIZ_GENERATE_CARD_FAILED')
    );
    return { handled: true, message: '🎁 Card/Welcome Pack request processed.' };
  }

  if (upper === 'LATER') {
    const paused = await pauseWizard(from);
    return {
      handled: true,
      message: paused
        ? '✅ Saved. Send MyBiz anytime to continue.'
        : 'No active setup to pause. Send MyBiz to start.'
    };
  }

  const wizard = await getWizard(from);
  if (!wizard || wizard.wizardName !== WIZARD) return null;

  if (upper === 'NEXT') {
    return completeOrMoveNext(user, from, wizard.stepIndex, null);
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
        `You are currently editing: ${step.label}.\n\n` +
        `Please type the actual ${step.label.toLowerCase()}, or send EDIT PHONE, EDIT EMAIL, LATER, or TAITAI.`
    };
  }

  if (upper === 'SKIP' && step.required) {
    return {
      handled: true,
      message: `${step.label} is needed to unlock your free business card.\n\n${shortStepCaption(wizard.stepIndex)}`
    };
  }

  if (upper !== 'SKIP') {
    await saveStep(user, step, text);
  }

  const nextIndex = wizard.stepIndex + 1;
  return completeOrMoveNext(user, from, nextIndex, upper === 'SKIP' ? null : step.key);
}

module.exports = {
  handleMyBizRouter,
  startMyBizJourney
};
