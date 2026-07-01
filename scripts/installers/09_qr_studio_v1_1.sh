#!/usr/bin/env bash
set -euo pipefail

echo "🔥 09_qr_studio_v1_1"

cp src/core/conversationRouter.js "backups/conversationRouter.qr-studio-v1-1.$(date +%Y%m%d_%H%M%S).js"
cp src/routes/qrRedirect.js "backups/qrRedirect.qr-studio-v1-1.$(date +%Y%m%d_%H%M%S).js"

python3 <<'PY'
from pathlib import Path

# 1. Rename QR product in manifest
p = Path("src/services/qrPlatform/manifest.js")
s = p.read_text()
s = s.replace("name: 'TAI QR'", "name: 'TAI QR Studio'")
if "'password_protection'" not in s:
    s = s.replace("'access_control_stub'", "'access_control_stub',\n    'password_protection',\n    'sales_tracking',\n    'security_tracking',\n    'geo_tracking',\n    'otp_qr'")
p.write_text(s)

# 2. Upgrade constants with QR menu state
p = Path("src/services/qrPlatform/constants.js")
s = p.read_text()
if "QR_MENU_STATE" not in s:
    s = s.replace("const QR_STATE = 'qr_platform_wizard';", "const QR_STATE = 'qr_platform_wizard';\nconst QR_MENU_STATE = 'qr_platform_menu';")
    s = s.replace("QR_STATE,", "QR_STATE,\n  QR_MENU_STATE,")
p.write_text(s)

# 3. Move QR router before home menu so QR state owns numeric replies
p = Path("src/core/conversationRouter.js")
s = p.read_text()

qr_block = """    // QR Studio state and commands must beat Home, MyBiz, ledger and LLM.
    const qrProduct = await handleQrProductRouter({ user, from, message });
    if (qrProduct?.handled) {
      if (qrProduct.message) {
        await safeSendMessage(from, qrProduct.message, 'qr_product_router');
      }
      return { success: true, qrProduct };
    }

"""

# remove existing QR runtime block
import re
s = re.sub(
    r"\n\s*// QR Platform must beat MyBiz, ledger and LLM\.\n\s*const qrProduct = await handleQrProductRouter\(\{ user, from, message \}\);\n\s*if \(qrProduct\?\.handled\) \{\n\s*if \(qrProduct\.message\) \{\n\s*await safeSendMessage\(from, qrProduct\.message, 'qr_product_router'\);\n\s*\}\n\s*return \{ success: true, qrProduct \};\n\s*\}\n",
    "\n",
    s,
    flags=re.MULTILINE
)

if "QR Studio state and commands" not in s:
    marker = "    // Main menu choices must beat ledger/LLM after TAITAI.\n"
    if marker not in s:
        raise SystemExit("home menu marker not found")
    s = s.replace(marker, qr_block + marker, 1)

p.write_text(s)
PY

cat > src/services/qrPlatform/qrMenu.js <<'EOF'
const QR_MENU = {
  title: '🔳 TAI QR Studio',
  subtitle: 'Create smart QR codes for sales tracking, security tracking, geo tracking, OTP access, campaigns and business tools.',
  items: [
    { key: '1', command: 'CREATE QR', label: 'Create QR' },
    { key: '2', command: 'MY QR', label: 'My QR Codes' },
    { key: '3', command: 'DOWNLOAD QR', label: 'Download QR' },
    { key: '4', command: 'EDIT QR', label: 'Edit QR' },
    { key: '5', command: 'QR STATS', label: 'QR Stats' },
    { key: '6', command: 'HOME', label: 'Back to TAI Workspace' },
    { key: '7', command: 'CANCEL', label: 'Exit QR Studio' }
  ],
  footer: 'Reply with a number, or send CREATE QR, MY QR, DOWNLOAD QR, QR STATS, HOME or CANCEL.'
};

const QR_PURPOSE_OPTIONS = [
  { key: '1', value: 'sales_tracking', label: 'Sales Tracking' },
  { key: '2', value: 'security_tracking', label: 'Security / Access Tracking' },
  { key: '3', value: 'geo_tracking', label: 'Geo Tracking' },
  { key: '4', value: 'otp_qr', label: 'OTP / Expirable Access QR' },
  { key: '5', value: 'business_card', label: 'Business Card' },
  { key: '6', value: 'flyer', label: 'Flyer / Poster' },
  { key: '7', value: 'product_label', label: 'Product Label' },
  { key: '8', value: 'campaign', label: 'Marketing Campaign' },
  { key: '9', value: 'other', label: 'Other' }
];

const QR_TYPE_OPTIONS = [
  { key: '1', value: 'whatsapp', label: 'WhatsApp' },
  { key: '2', value: 'website', label: 'Website' },
  { key: '3', value: 'phone', label: 'Phone Call' },
  { key: '4', value: 'email', label: 'Email' },
  { key: '5', value: 'telegram', label: 'Telegram' },
  { key: '6', value: 'inventory', label: 'Inventory/Product' },
  { key: '7', value: 'custom', label: 'Custom Link' }
];

const QR_ALERT_OPTIONS = [
  { key: '1', value: 'whatsapp', label: 'WhatsApp Alert' },
  { key: '2', value: 'email', label: 'Email Alert' },
  { key: '3', value: 'sms', label: 'SMS Alert' },
  { key: '4', value: 'webhook', label: 'Webhook Alert' },
  { key: '5', value: 'none', label: 'No Alert' }
];

function renderOptions(options) {
  return options.map((item) => `${item.key}. ${item.label}`).join('\n');
}

function qrMainMenu() {
  return [QR_MENU.title, '', QR_MENU.subtitle, '', ...QR_MENU.items.map((x) => `${x.key}. ${x.label}`), '', QR_MENU.footer].join('\n');
}

function qrPurposeMenu() {
  return ['What are you creating this QR for?', '', renderOptions(QR_PURPOSE_OPTIONS), '', 'Reply with a number or purpose.\nSend HOME for TAI Workspace or CANCEL to exit.'].join('\n');
}

function qrTypeMenu() {
  return ['What should this QR open?', '', renderOptions(QR_TYPE_OPTIONS), '', 'Reply with a number or type name.\nSend BACK, HOME or CANCEL anytime.'].join('\n');
}

function qrAlertMenu() {
  return ['Where should scan alerts go?', '', renderOptions(QR_ALERT_OPTIONS), '', 'Reply with a number.\nChoose 5 for no alerts.'].join('\n');
}

module.exports = {
  QR_MENU,
  QR_PURPOSE_OPTIONS,
  QR_TYPE_OPTIONS,
  QR_ALERT_OPTIONS,
  qrMainMenu,
  qrPurposeMenu,
  qrTypeMenu,
  qrAlertMenu
};
EOF

cat > src/services/qrPlatform/qrWizard.js <<'EOF'
const crypto = require('crypto');
const { setUserState, getUserState, deleteUserState } = require('../../config/redis');
const { QR_STATE } = require('./constants');
const QR = require('./qrSdk');
const {
  qrPurposeMenu,
  qrTypeMenu,
  qrAlertMenu,
  QR_PURPOSE_OPTIONS,
  QR_TYPE_OPTIONS,
  QR_ALERT_OPTIONS
} = require('./qrMenu');
const { sendWhatsAppImage } = require('../whatsappSender');

function clean(text = '') { return String(text || '').trim(); }
function norm(text = '') { return clean(text).toLowerCase().replace(/\s+/g, ''); }
function optionValue(options, text) {
  const n = norm(text);
  return options.find((x) => x.key === n || norm(x.value) === n || norm(x.label) === n)?.value || null;
}
function isSkip(text) { return /^(skip|none|no|n\/a|-|\.)$/i.test(clean(text)); }
function isYes(text) { return /^(yes|y|true|on|1)$/i.test(clean(text)); }

function hashPassword(password, salt) {
  return crypto.createHash('sha256').update(`${salt}:${password}`).digest('hex');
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
    if (p.alertChannel === 'whatsapp') return 'Send WhatsApp number for scan alerts.\nReply ME to use this chat number.';
    if (p.alertChannel === 'email') return 'Send email address for scan alerts.';
    if (p.alertChannel === 'sms') return 'Send phone number for SMS alerts.';
    if (p.alertChannel === 'webhook') return 'Send webhook URL for scan alerts.';
    return 'Reply SKIP.';
  },
  design: () => 'Design style?\n1. Branded TAI QR\n2. Plain QR\n\nReply 1, 2, BRANDED or PLAIN.',
  access: () => 'Access control?\n1. Open to everyone\n2. Password protected\n\nReply 1 or 2.',
  password: () => 'Set password for this QR.\nMinimum 4 characters.',
  confirmPassword: () => 'Confirm password.',
  expiry: () => 'Expiry?\n1. Free / 24 hours\n2. Permanent\n3. OTP / 5 minutes\n4. OTP / 15 minutes\n5. OTP / 1 hour\n\nReply with a number.'
};

const FLOW = [
  'purpose','type','destination','campaign','title','cta','tracking','alerts',
  'alertDestination','design','access','password','confirmPassword','expiry'
];

function nextStep(step, payload) {
  let i = FLOW.indexOf(step);
  while (++i < FLOW.length) {
    const n = FLOW[i];
    if (n === 'alertDestination' && (!payload.alertChannel || payload.alertChannel === 'none')) continue;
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
  payload.destination = text;
  if (['website','custom','inventory'].includes(payload.type)) payload.url = text;
  if (payload.type === 'whatsapp' || payload.type === 'phone') payload.phone = text;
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
      geoTracking: payload.purpose === 'geo_tracking'
    },
    scanAlertsEnabled: payload.alertChannel && payload.alertChannel !== 'none',
    alertChannel: payload.alertChannel || 'none',
    alertDestination: payload.alertDestination || '',
    accessControl: {
      enabled: Boolean(payload.passwordProtected),
      mode: payload.passwordProtected ? 'password' : 'open',
      passwordProtected: Boolean(payload.passwordProtected),
      passwordSalt: payload.passwordSalt || '',
      passwordHash: payload.passwordHash || ''
    },
    design: {
      branded: payload.branded !== false,
      topText: payload.callToAction || '',
      bottomText: payload.bottomText || 'Powered by TAI',
      accent: payload.accent || ''
    },
    otp: {
      enabled: payload.purpose === 'otp_qr' || Boolean(payload.otpExpiryMinutes),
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
    payload.alertChannel = optionValue(QR_ALERT_OPTIONS, text) || 'none';
  } else if (step === 'alertDestination') {
    payload.alertDestination = /^me$/i.test(text) ? from : text;
  } else if (step === 'design') {
    const n = norm(text);
    payload.branded = !(n === '2' || n === 'plain');
  } else if (step === 'access') {
    const n = norm(text);
    payload.passwordProtected = n === '2' || n === 'password' || n === 'protected';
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
    if (n === '3') payload.expiryHours = 5 / 60;
    if (n === '4') payload.expiryHours = 15 / 60;
    if (n === '5') payload.expiryHours = 1;
    if (payload.expiryHours) payload.otpExpiryMinutes = Math.round(payload.expiryHours * 60);

    payload.dynamic = true;
    payload.metadata = buildMetadata(payload);

    const result = await QR.create({ user, input: payload, channel: 'whatsapp' });
    await deleteUserState(from);

    if (result.asset?.url) {
      await sendWhatsAppImage(from, result.asset.url, [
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
        '📷 Your QR code has been sent above.',
        '',
        'Commands:',
        'DOWNLOAD QR ' + result.code,
        'MY QR',
        'QR STATS ' + result.code,
        'CREATE QR',
        'HOME'
      ].join('\n'));
    }

    return {
      handled: true,
      message: '✅ QR Studio finished.\nYour QR PNG has been delivered above.\nSend QR to create or manage more.'
    };
  }

  const next = nextStep(step, payload);
  await setUserState(from, QR_STATE, { step: next, payload }, 1800);
  return { handled: true, message: QUESTIONS[next](payload) };
}

module.exports = { startQrWizard, continueQrWizard, buildMetadata, hashPassword };
EOF
