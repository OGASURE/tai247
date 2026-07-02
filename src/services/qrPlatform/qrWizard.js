const crypto = require('crypto');
const { setUserState, getUserState, deleteUserState } = require('../../config/redis');
const { QR_STATE, QR_MENU_STATE } = require('./constants');
const QR = require('./qrSdk');
const {
  qrPurposeMenu,
  qrTypeMenu,
  qrAlertMenu,
  QR_PURPOSE_OPTIONS,
  QR_TYPE_OPTIONS,
  QR_ALERT_OPTIONS
} = require('./qrMenu');
const { sendWhatsAppImage, sendWhatsAppDocument } = require('../whatsappSender');
const { generatePowerInYourQrGuide } = require('./powerInYourQrGenerator');

function clean(text = '') { return String(text || '').trim(); }
function norm(text = '') { return clean(text).toLowerCase().replace(/\s+/g, ''); }

function optionValues(options, text) {
  const raw = String(text || '').split(',').map((x) => x.trim()).filter(Boolean);
  const values = raw.map((x) => optionValue(options, x)).filter(Boolean);
  return [...new Set(values)];
}


function normalizePhoneForQr(value = '') {
  const raw = String(value || '').trim().replace(/[\s()-]/g, '');
  if (/^\+[1-9]\d{7,14}$/.test(raw)) return raw;
  if (/^0\d{10}$/.test(raw)) return '+234' + raw.slice(1);
  if (/^234\d{10}$/.test(raw)) return '+' + raw;
  return raw;
}

function isInternationalPhone(value = '') {
  return /^\+[1-9]\d{7,14}$/.test(String(value || '').replace(/[\s()-]/g, ''));
}

function optionValue(options, text) {
  const n = norm(text);
  return options.find((x) => x.key === n || norm(x.value) === n || norm(x.label) === n)?.value || null;
}
function isSkip(text) { return /^(skip|none|no|n\/a|-|\.)$/i.test(clean(text)); }
function isYes(text) { return /^(yes|y|true|on|1)$/i.test(clean(text)); }

function hashPassword(password, salt) {
  return crypto.createHash('sha256').update(`${salt}:${password}`).digest('hex');
}


function reviewPrompt(payload = {}) {
  return [
    'Review your QR before creation:',
    '',
    `Purpose: ${payload.purpose || '-'}`,
    `Type: ${payload.type || '-'}`,
    `Destination: ${payload.destination || '-'}`,
    `Campaign: ${payload.campaignName || '-'}`,
    `Title: ${payload.title || '-'}`,
    `CTA: ${payload.callToAction || '-'}`,
    `Tracking: ${payload.trackingEnabled ? 'ON' : 'OFF'}`,
    `Alert: ${payload.alertChannel || 'none'} ${payload.alertDestination ? '(' + payload.alertDestination + ')' : ''}`,
    `Design: ${payload.designMode || (payload.branded ? 'branded' : 'plain')}`,
    `Access: ${payload.passwordProtected ? 'password protected' : 'open'}`,
    `Expiry: ${payload.expiryLabel || '-'}`,
    '',
    'Reply DONE to create.',
    'Reply RE-EDIT PURPOSE, TYPE, DESTINATION, CAMPAIGN, TITLE, CTA, TRACKING, ALERTS, DESIGN, ACCESS or EXPIRY. You can also reply EDIT PURPOSE.',
    'Reply CANCEL to exit.'
  ].join('\n');
}


function destinationPrompt(payload = {}) {
  const prompts = {
    whatsapp: 'Send the WhatsApp number this QR should open.\nExample: 08023862081',
    website: 'Send the website link.\nExample: https://tai247.com',
    phone: 'Send the phone number this QR should call.',
    email: 'Send the email address.',
    telegram: 'Send the Telegram username.\nExample: tai247',
    inventory: 'Send the product/inventory link or product reference.',
    custom: 'Send the custom link this QR should open.'
  };
  return `${prompts[payload.type] || 'Send the destination for this QR.'}\n\nSend BACK, HOME or CANCEL anytime.`;
}

const QUESTIONS = {
  purpose: () => qrPurposeMenu(),
  type: () => qrTypeMenu(),
  destination: destinationPrompt,
  campaign: () => 'Campaign/source name?\nExample: June flyer, Shop front sticker, Affiliate Kunle.\n\nReply SKIP to use default.',
  title: () => 'Internal title for this QR?\nExample: Shop WhatsApp QR\n\nReply SKIP to auto-name it.',
  cta: () => 'Text to appear with/on the QR?\nExamples:\nScan to connect\nScan to order\nScan to get CV in 3 minutes\n\nReply SKIP for default.',
  tracking: () => 'Enable analytics/tracking?\nThis supports scan count, timeline, geo insight, device/browser, referral, campaign, affiliate and conversion metadata.\n\nReply YES or NO.',
  alerts: () => qrAlertMenu(),
  alertDestination: (p) => {
    if (p.currentAlertChannel === 'whatsapp') return 'Send WhatsApp number for scan alerts in international format.\nExample: +2348023862081\nReply ME to use this chat number.';
    if (p.currentAlertChannel === 'email') return 'Send email address for scan alerts.';
    if (p.currentAlertChannel === 'sms') return 'Send phone number for SMS alerts in international format.\nExample: +2348023862081';
    if (p.currentAlertChannel === 'webhook') return 'Send webhook URL for scan alerts.';
    return 'Reply SKIP.';
  },
  design: () => 'Design style?\n1. Branded TAI QR\n2. Plain QR\n3. Customized Branded QR (Paid)\n\nReply 1, 2, 3, BRANDED, PLAIN or CUSTOM.',
  customBrand: () => 'Customized brand details?\nSend brand name and color, e.g. Zain Fashion, gold\n\nReply SKIP to continue.',
  access: () => 'Access control?\n1. Open to everyone\n2. Password protected\n\nReply 1 or 2.',
  password: () => 'Set password for this QR.\nMinimum 4 characters.',
  confirmPassword: () => 'Confirm password.',
  expiry: () => 'Expiry?\n1. Free / 24 hours\n2. Permanent\n3. OTQR / 5 minutes\n4. OTQR / 15 minutes\n5. OTQR / 1 hour\n\nReply with a number.',
  review: reviewPrompt
};

const FLOW = [
  'purpose','type','destination','campaign','title','cta','tracking','alerts',
  'alertDestination','design','customBrand','access','password','confirmPassword','expiry','review'
];

function nextStep(step, payload) {
  let i = FLOW.indexOf(step);
  while (++i < FLOW.length) {
    const n = FLOW[i];
    if (n === 'alertDestination' && (!payload.alertChannels || payload.alertChannels.includes('none'))) continue;
    if (n === 'customBrand' && payload.designMode !== 'customized_paid') continue;
    if ((n === 'password' || n === 'confirmPassword') && !payload.passwordProtected) continue;
    return n;
  }
  return 'done';
}

function unpack(state) {
  const d = state?.data || {};
  return { step: d.step || 'purpose', payload: d.payload || {} };
}

function applyDestination(payload, text) {
  const normalizedPhone = normalizePhoneForQr(text);

  payload.destination =
    (payload.type === 'whatsapp' || payload.type === 'phone')
      ? normalizedPhone
      : text;

  if (['website','custom','inventory'].includes(payload.type)) payload.url = text;
  if (payload.type === 'whatsapp' || payload.type === 'phone') payload.phone = normalizedPhone;

  if (payload.type === 'whatsapp' && !payload.prefilledMessage) {
    payload.prefilledMessage =
      payload.callToAction ||
      payload.metadata?.callToAction ||
      (payload.title ? `Hello, I scanned your QR code: ${payload.title}. I would like to know more.` : '');
  }
  if (payload.type === 'email') payload.email = text;
  if (payload.type === 'telegram') payload.username = text;

  return payload;
}

function buildMetadata(payload = {}) {
  return {
    purpose: payload.purpose || 'other',
    source: payload.purpose || 'other',
    campaignName: payload.campaignName || '',
    callToAction: payload.callToAction || '',
    trackingEnabled: payload.trackingEnabled !== false,
    analytics: {
      scanCount: true,
      timeline: true,
      country: true,
      state: true,
      city: true,
      device: true,
      browser: true,
      referrer: true,
      campaign: true,
      affiliate: true,
      conversion: true,
      salesTracking: payload.purpose === 'sales_tracking',
      securityTracking: payload.purpose === 'security_tracking',
      geoTracking: payload.purpose === 'geo_tracking',
      affiliateTracking: payload.purpose === 'affiliate_tracking',
      partnerTracking: payload.purpose === 'partner_tracking'
    },
    scanAlertsEnabled: payload.alertChannels && !payload.alertChannels.includes('none'),
    alertChannel: payload.alertChannel || 'none',
    alertChannels: payload.alertChannels || ['none'],
    alertDestination: payload.alertDestination || '',
    alertDestinations: payload.alertDestinations || {},

    // Alert Engine metadata defaults
    alertCooldownSeconds: Number(payload.alertCooldownSeconds || 30),
    alertOnlyFirstScan: Boolean(payload.alertOnlyFirstScan || false),
    alertLanguage: payload.alertLanguage || 'en',
    alertTemplate: payload.alertTemplate || null,
    alertMuteUntil: payload.alertMuteUntil || null,
    alertGroup: payload.alertGroup || payload.campaignName || null,

    // Future alert channels
    alertWebhookUrl: payload.alertWebhookUrl || null,
    alertWebhookEnabled: Boolean(payload.alertWebhookEnabled || false),
    alertSmsEnabled: Boolean(payload.alertSmsEnabled || false),
    alertSmsNumber: payload.alertSmsNumber || null,
    alertEmailTemplate: payload.alertEmailTemplate || null,

    accessControl: {
      enabled: Boolean(payload.passwordProtected),
      mode: payload.passwordProtected ? 'password' : 'open',
      passwordProtected: Boolean(payload.passwordProtected),
      passwordSalt: payload.passwordSalt || '',
      passwordHash: payload.passwordHash || ''
    },
    design: {
      mode: payload.designMode || 'tai_branded',
      customizedPaid: Boolean(payload.customBrandPaid),
      customBrandDetails: payload.customBrandDetails || '',
      branded: payload.branded !== false,
      topText: payload.callToAction || '',
      bottomText: payload.bottomText || 'Powered by TAI',
      accent: payload.accent || ''
    },
    oneTimeQr: {
      enabled: payload.purpose === 'one_time_qr' || Boolean(payload.otpExpiryMinutes),
      expiryMinutes: payload.otpExpiryMinutes || null
    }
  };
}

async function startQrWizard(from) {
  await setUserState(from, QR_STATE, { step: 'purpose', payload: {} }, 1800);
  return { handled: true, message: QUESTIONS.purpose({}) };
}

async function continueQrWizard({ user, from, message }) {
  const text = clean(message);
  const state = await getUserState(from);
  if (!state || state.state !== QR_STATE) return null;

  if (/^(cancel|exit|stop)$/i.test(text)) {
    await deleteUserState(from);
    return { handled: true, message: '✅ Exited TAI QR Studio.\nSend TAITAI to open TAI Workspace.' };
  }

  if (/^(home|menu|main menu|workspace|taitai)$/i.test(text)) {
    await deleteUserState(from);
    return { handled: true, message: 'Send TAITAI to open TAI Workspace.' };
  }

  let { step, payload } = unpack(state);

  if (/^back$/i.test(text)) {
    const idx = FLOW.indexOf(step);
    const prev = FLOW[Math.max(0, idx - 1)] || 'purpose';
    await setUserState(from, QR_STATE, { step: prev, payload }, 1800);
    return { handled: true, message: QUESTIONS[prev](payload) };
  }

  if (step === 'purpose') {
    payload.purpose = optionValue(QR_PURPOSE_OPTIONS, text);
    if (!payload.purpose) return { handled: true, message: qrPurposeMenu() };
  } else if (step === 'type') {
    payload.type = optionValue(QR_TYPE_OPTIONS, text);
    if (!payload.type) return { handled: true, message: qrTypeMenu() };
  } else if (step === 'destination') {
    payload = applyDestination(payload, text);
  } else if (step === 'campaign') {
    payload.campaignName = isSkip(text) ? '' : text;
  } else if (step === 'title') {
    payload.title = isSkip(text) ? `${payload.purpose || payload.type} QR` : text;
  } else if (step === 'cta') {
    payload.callToAction = isSkip(text) ? 'Scan to connect' : text;
    payload.topText = payload.callToAction;
  } else if (step === 'tracking') {
    payload.trackingEnabled = isYes(text);
  } else if (step === 'alerts') {
    const channels = optionValues(QR_ALERT_OPTIONS, text);
    payload.alertChannels = channels.includes('none') || !channels.length ? ['none'] : channels.filter((x) => x !== 'none');
    payload.alertDestinations = payload.alertDestinations || {};
    payload.alertIndex = 0;
    payload.alertChannel = payload.alertChannels[0] || 'none';
    payload.currentAlertChannel = payload.alertChannel;
  } else if (step === 'alertDestination') {
    const ch = payload.currentAlertChannel || payload.alertChannel;
    const value = /^me$/i.test(text) ? from : text;

    if ((ch === 'whatsapp' || ch === 'sms') && !isInternationalPhone(value)) {
      return { handled: true, message: 'Please send the number in international format, e.g. +2348023862081' };
    }

    payload.alertDestinations = payload.alertDestinations || {};
    payload.alertDestinations[ch] = value;
    payload.alertIndex = Number(payload.alertIndex || 0) + 1;

    if (payload.alertChannels && payload.alertIndex < payload.alertChannels.length) {
      payload.currentAlertChannel = payload.alertChannels[payload.alertIndex];
      await setUserState(from, QR_STATE, { step: 'alertDestination', payload }, 1800);
      return { handled: true, message: QUESTIONS.alertDestination(payload) };
    }

    payload.alertChannel = payload.alertChannels?.join(',') || 'none';
    delete payload.currentAlertChannel;
  } else if (step === 'design') {
    const n = norm(text);
    payload.designMode = (n === '3' || n === 'custom' || n === 'customized') ? 'customized_paid' : ((n === '2' || n === 'plain') ? 'plain' : 'tai_branded');
    payload.branded = payload.designMode !== 'plain';
    payload.customBrandPaid = payload.designMode === 'customized_paid';
  } else if (step === 'customBrand') {
    payload.customBrandDetails = isSkip(text) ? '' : text;
  } else if (step === 'access') {
    const n = norm(text);
    payload.passwordProtected = n === '2' || n === 'password' || n === 'protected' || n === 'passwordprotected';
  } else if (step === 'password') {
    if (text.length < 4) return { handled: true, message: 'Password is too short. Use at least 4 characters.' };
    payload.passwordPlain = text;
  } else if (step === 'confirmPassword') {
    if (text !== payload.passwordPlain) return { handled: true, message: 'Passwords do not match. Enter the password again.' };
    payload.passwordSalt = crypto.randomBytes(8).toString('hex');
    payload.passwordHash = hashPassword(text, payload.passwordSalt);
    delete payload.passwordPlain;
  } else if (step === 'expiry') {
    const n = norm(text);
    payload.isPermanent = n === '2' || n === 'permanent';
    payload.expiryLabel = '24 hours';
    if (n === '2' || n === 'permanent') payload.expiryLabel = 'Permanent';
    if (n === '3') { payload.expiryHours = 5 / 60; payload.expiryLabel = 'OTQR / 5 minutes'; }
    if (n === '4') { payload.expiryHours = 15 / 60; payload.expiryLabel = 'OTQR / 15 minutes'; }
    if (n === '5') { payload.expiryHours = 1; payload.expiryLabel = 'OTQR / 1 hour'; }
    if (payload.expiryHours) payload.otpExpiryMinutes = Math.round(payload.expiryHours * 60);

    const review = nextStep(step, payload);
    await setUserState(from, QR_STATE, { step: review, payload }, 1800);
    return { handled: true, message: QUESTIONS[review](payload) };
  } else if (step === 'review') {
    if (/^(re-edit|edit)\s+/i.test(text)) {
      const target = norm(text.replace(/^(re-edit|edit)\s+/i, ''));
      const map = { purpose:'purpose', type:'type', destination:'destination', campaign:'campaign', title:'title', cta:'cta', tracking:'tracking', alerts:'alerts', alert:'alerts', design:'design', access:'access', expiry:'expiry' };
      const go = map[target];
      if (!go) return { handled: true, message: QUESTIONS.review(payload) };
      payload.returnToReview = true;
      await setUserState(from, QR_STATE, { step: go, payload }, 1800);
      return { handled: true, message: QUESTIONS[go](payload) };
    }
    if (!/^done$/i.test(text)) return { handled: true, message: QUESTIONS.review(payload) };

    payload.dynamic = true;

    if (payload.type === 'whatsapp') {
      payload.prefilledMessage =
        payload.prefilledMessage ||
        payload.callToAction ||
        payload.metadata?.callToAction ||
        (payload.title ? `Hello, I scanned your QR code: ${payload.title}. I would like to know more.` : '');
    }

    payload.metadata = buildMetadata(payload);

    let result;
    try {
      result = await QR.create({ user, input: payload, channel: 'whatsapp' });
    } catch (error) {
      console.error('QR_STUDIO_CREATE_FAILED', {
        message: error.message,
        payload
      });

      return {
        handled: true,
        message:
          '❌ QR creation failed before saving.\n\n' +
          'Please send DONE again, or send CANCEL to exit.\n\n' +
          'Error: ' + error.message
      };
    }

    await setUserState(from, QR_MENU_STATE, {}, 900);

    console.log('QR_STUDIO_CREATE_RESULT', {
      code: result.code,
      hasQr: !!result.qr,
      assetUrl: result.asset?.url || result.artifact?.url || null,
      dynamicUrl: result.dynamicUrl
    });

    if (result.asset?.url || result.artifact?.url) {
      const imageUrl = result.asset?.url || result.artifact?.url;

      // 1. Send the QR PNG first for instant viewing.
      await sendWhatsAppImage(from, imageUrl, [
        '✅ QR Created',
        '',
        `Purpose: ${payload.purpose}`,
        `Destination: ${payload.destination}`,
        `Campaign: ${payload.campaignName || '-'}`,
        `Tracking: ${payload.metadata.trackingEnabled ? 'Enabled' : 'Disabled'}`,
        `Alerts: ${payload.alertChannel || 'none'}`,
        `Access: ${payload.passwordProtected ? 'Password protected' : 'Open'}`,
        `Expires: ${result.expiresAt || 'Permanent'}`,
        '',
        '📷 Your QR PNG has been sent above.'
      ].join('\n'));

      // 2. Send the starter package separately.
      try {
        const guide = await generatePowerInYourQrGuide({
          qr: result.qr,
          payload,
          result
        });

        if (guide?.artifact?.url) {
          await sendWhatsAppDocument(
            from,
            guide.artifact.url,
            guide.filename || `Power-In-Your-QR-${result.code}.pdf`,
            '📘 Power In Your QR\n\nYour starter guide and growth ideas are attached.'
          );
        }
      } catch (guideError) {
        console.error('QR_POWER_GUIDE_FAILED', {
          message: guideError.message,
          code: result.code
        });
      }
    }

    return {
      handled: true,
      message: [
        '✅ QR Studio finished.',
        'Your QR PNG has been delivered above.',
        '',
        'Upgrade options:',
        '• Remove TAI branding',
        '• Customized branded QR',
        '• Advanced analytics dashboard',
        '• Password/security QR',
        '• OTQR/expirable QR',
        '',
        'You are still inside QR Studio.\n\n1. Create QR\n2. My QR Codes\n3. Download QR\n4. Edit QR\n5. QR Stats\n6. TAI Workspace\n7. Exit QR Studio'
      ].join('\n')
    };
  }

  if (payload.returnToReview && !['access','password','confirmPassword','alerts','alertDestination'].includes(step)) {
    delete payload.returnToReview;
    await setUserState(from, QR_STATE, { step: 'review', payload }, 1800);
    return { handled: true, message: QUESTIONS.review(payload) };
  }

  if (payload.returnToReview && step === 'confirmPassword') {
    delete payload.returnToReview;
    await setUserState(from, QR_STATE, { step: 'review', payload }, 1800);
    return { handled: true, message: QUESTIONS.review(payload) };
  }

  const next = nextStep(step, payload);
  await setUserState(from, QR_STATE, { step: next, payload }, 1800);
  return { handled: true, message: QUESTIONS[next](payload) };
}

module.exports = { startQrWizard, continueQrWizard, buildMetadata, hashPassword };
