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
const { createReference, initializePaystackTransaction } = require('../paystackClient');
const { showBusinessHub, shareBusinessCard, downloadQr } = require('../businessIdentity/businessHub');
const { isMainMenuTrigger } = require('../mainMenuTrigger');

const WIZARD = 'business_identity';

const STEPS = [
  { key: 'businessName', label: 'Business Name', required: true, example: 'Example: Oga Sure Auto Parts' },
  { key: 'phone', label: 'Business Phone', required: true, example: 'Example: 08023862081' },
  { key: 'data.whatsapp', label: 'Business WhatsApp', required: false, example: 'Example: 08023862081. This makes your QR open your WhatsApp chat.' },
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
    'EDIT ADDRESS': 3,
    'EDIT EMAIL': 4,
    'EDIT WEBSITE': 5,
    'EDIT LINK': 5,
    'EDIT SOCIAL': 5,
    'EDIT TYPE': 6,
    'EDIT BUSINESS TYPE': 6,
    'EDIT NOTE': 7,
    'EDIT WHATSAPP': 2,
    'EDIT BUSINESS WHATSAPP': 2,
    'EDIT LOGO': 8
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

  const colorMatch = text.match(/^(?:SET\s+COLOR|SET\s+COLOUR|COLOR|COLOUR|BRAND\s+COLOR|BRAND\s+COLOUR)\s+(.+)$/i);
  if (colorMatch) {
    const raw = colorMatch[1].trim().toLowerCase();

    const palette = {
      teal: '#14b8a6',
      blue: '#3b82f6',
      gold: '#facc15',
      green: '#22c55e',
      purple: '#a855f7',
      pink: '#ec4899',
      red: '#ef4444',
      orange: '#f97316',
      cyan: '#06b6d4',
      black: '#111827'
    };

    const chosen = /^#[0-9a-f]{6}$/i.test(raw)
      ? raw
      : palette[raw];

    if (!chosen) {
      return {
        handled: true,
        message:
          'Unsupported color.\n\nTry:\nSET COLOR teal\nSET COLOR blue\nSET COLOR gold\nSET COLOR purple\nor SET COLOR #14b8a6'
      };
    }

    const identity = await getIdentity(user.id);

    await saveIdentity(user.id, {
      brandColor: chosen,
      data: {
        ...(identity?.data || {}),
        brand_color: chosen,
        brand_color_updated_at: new Date().toISOString()
      }
    });

    const updated = await getIdentity(user.id);

    await sendPreviewSafe(
      from,
      updated,
      `✅ Brand colour updated to ${chosen}.`,
      { previewMode: false }
    );

    return { handled: true, silent: true };
  }


  if (/^(REMOVE BRANDING|REMOVE TAI BRANDING|CLEAN CARD|PAY CARD)$/i.test(text)) {
    const identity = await getIdentity(user.id);

    if (identity?.data?.branding_removed) {
      await sendPreviewSafe(
        from,
        identity,
        '✅ TAI branding is already removed from your card.',
        { previewMode: false }
      );
      return { handled: true, silent: true };
    }

    const amount = Number(process.env.PRICE_BUSINESS_CARD_CLEAN || 500);
    const reference = createReference('bizcard');

    const payment = await initializePaystackTransaction({
      email: user.email || identity.email || null,
      amount,
      reference,
      metadata: {
        service: 'business_card_branding_removal',
        user_id: user.id,
        phone: from,
        amount,
        source: 'whatsapp'
      }
    });

    return {
      handled: true,
      message:
        `💳 Remove TAI branding from your business card: ₦${amount.toLocaleString()}\n\n` +
        `Pay here:\n${payment.authorization_url}\n\n` +
        `After payment, TAI will send your clean card automatically.`
    };
  }


  const whatsappMatch = text.match(/^(?:SET\s+WHATSAPP|WHATSAPP|MY\s+WHATSAPP\s+IS)\s+(.+)$/i);
  if (whatsappMatch) {
    const rawWhatsapp = whatsappMatch[1].trim();
    const identity = await getIdentity(user.id);

    await saveIdentity(user.id, {
      data: {
        ...(identity?.data || {}),
        whatsapp: rawWhatsapp,
        whatsapp_added_at: new Date().toISOString()
      }
    });

    const updated = await getIdentity(user.id);

    await sendPreviewSafe(
      from,
      updated,
      '✅ WhatsApp number added.\n\nYour QR code now opens your WhatsApp chat.',
      { previewMode: false, nextLabel: 'WhatsApp QR' }
    );

    return { handled: true, silent: true };
  }


  if (isMainMenuTrigger(text)) {
    await clearWizard(from);
    await sendMainMenu(from);
    await markHomeMenu(from);
    return { handled: true, silent: true };
  }

  if (/^(EXIT|CANCEL|STOP|DONE)$/i.test(text)) {
    await clearWizard(from);
    return { handled: true, message: '✅ Business setup closed. Send TAITAI anytime for TAI Workspace.' };
  }

  if (/^mybiz$/i.test(text)) {
    return { handled: true, message: await startMyBizJourney(user, from) };
  }
  if (/^(MY BUSINESS|BUSINESS HUB|HUB)$/i.test(text)) {
    return showBusinessHub({ user, from });
  }

  if (/^(SHARE CARD|SHARE|CARD)$/i.test(text) || upper === '1') {
    return shareBusinessCard({ user, from });
  }

  if (/^(DOWNLOAD QR|QR|GET QR)$/i.test(text) || upper === '2') {
    return downloadQr({ user, from });
  }

  if (upper === '6' || /^UPLOAD LOGO$/i.test(text)) {
    await setStep(from, 8, { editing: true });
    const identity = await getIdentity(user.id);
    await sendPreviewSafe(
      from,
      identity,
      '🖼️ Upload your business logo now.\n\nPNG or clear JPG works best. Your card will regenerate automatically after upload.',
      { previewMode: false, nextLabel: 'Upload Logo' }
    );
    return { handled: true, silent: true };
  }

  if (upper === '7' || /^EDIT PROFILE$/i.test(text)) {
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
