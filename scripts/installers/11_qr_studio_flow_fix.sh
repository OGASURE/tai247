#!/usr/bin/env bash
set -euo pipefail

echo "🔧 11_qr_studio_flow_fix"

cp src/services/qrPlatform/constants.js "backups/constants.qr-flow-fix.$(date +%Y%m%d_%H%M%S).js"
cp src/services/qrPlatform/qrMenu.js "backups/qrMenu.qr-flow-fix.$(date +%Y%m%d_%H%M%S).js"
cp src/services/qrPlatform/qrWizard.js "backups/qrWizard.qr-flow-fix.$(date +%Y%m%d_%H%M%S).js"
cp src/services/qrPlatform/manifest.js "backups/manifest.qr-flow-fix.$(date +%Y%m%d_%H%M%S).js"

python3 <<'PY'
from pathlib import Path

# constants: recognize full command phrases with code after them
p = Path("src/services/qrPlatform/constants.js")
s = p.read_text()
old = """  if (QR_COMMANDS.includes(clean)) {
    return true;
  }

  return /^(QR|QRCODE)\\b/i.test(clean);
"""
new = """  if (QR_COMMANDS.includes(clean)) {
    return true;
  }

  if (/^(QR|QRCODE)\\b/i.test(clean)) return true;
  if (/^(DOWNLOAD|EDIT|DELETE|PAUSE|ACTIVATE)\\s+QR\\b/i.test(clean)) return true;
  if (/^QR\\s+STATS\\b/i.test(clean)) return true;

  return false;
"""
if old not in s:
    raise SystemExit("constants isQrCommand block not found")
p.write_text(s.replace(old, new))

# manifest: remove OTP wording, add affiliate/partner tracking
p = Path("src/services/qrPlatform/manifest.js")
s = p.read_text()
s = s.replace("'otp_qr'", "'otqr_one_time_qr'")
if "'affiliate_tracking'" not in s:
    s = s.replace("'geo_tracking',", "'geo_tracking',\n    'affiliate_tracking',\n    'partner_tracking',")
s = s.replace("TAI QR", "TAI QR Studio")
p.write_text(s)
PY

cat > src/services/qrPlatform/qrMenu.js <<'EOF'
const QR_MENU = {
  title: '🔳 TAI QR Studio',
  subtitle: 'Create smart QR codes for sales tracking, security tracking, geo tracking, affiliate tracking, partner tracking, one-time access, campaigns and business tools.',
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
  { key: '4', value: 'one_time_qr', label: 'OTQR / One-Time Access QR' },
  { key: '5', value: 'affiliate_tracking', label: 'Affiliate Tracking' },
  { key: '6', value: 'partner_tracking', label: 'Partner Tracking' },
  { key: '7', value: 'business_card', label: 'Business Card' },
  { key: '8', value: 'flyer', label: 'Flyer / Poster' },
  { key: '9', value: 'product_label', label: 'Product Label' },
  { key: '10', value: 'campaign', label: 'Marketing Campaign' },
  { key: '11', value: 'other', label: 'Other' }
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
  return ['What are you creating this QR for?', '', renderOptions(QR_PURPOSE_OPTIONS), '', 'Reply with a number or purpose.\nSend EDIT STEP at review, BACK, HOME or CANCEL anytime.'].join('\n');
}

function qrTypeMenu() {
  return ['What should this QR open?', '', renderOptions(QR_TYPE_OPTIONS), '', 'Reply with a number or type name.\nSend BACK, HOME or CANCEL anytime.'].join('\n');
}

function qrAlertMenu() {
  return [
    'Where should scan alerts go?',
    '',
    renderOptions(QR_ALERT_OPTIONS),
    '',
    'You may choose multiple, e.g. 1,2 or 1,3,4.',
    'Choose 5 for no alerts.'
  ].join('\n');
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

python3 <<'PY'
from pathlib import Path
p = Path("src/services/qrPlatform/qrWizard.js")
s = p.read_text()

# Remove OTP language
s = s.replace("OTP / Expirable Access QR", "OTQR / One-Time Access QR")
s = s.replace("otp_qr", "one_time_qr")
s = s.replace("OTP / 5 minutes", "OTQR / 5 minutes")
s = s.replace("OTP / 15 minutes", "OTQR / 15 minutes")
s = s.replace("OTP / 1 hour", "OTQR / 1 hour")
s = s.replace("OTP/expirable QR", "OTQR/expirable QR")
s = s.replace("otp: {", "oneTimeQr: {")

# Better tracking text
s = s.replace(
"salesTracking: payload.purpose === 'sales_tracking',\n      securityTracking: payload.purpose === 'security_tracking',\n      geoTracking: payload.purpose === 'geo_tracking'",
"salesTracking: payload.purpose === 'sales_tracking',\n      securityTracking: payload.purpose === 'security_tracking',\n      geoTracking: payload.purpose === 'geo_tracking',\n      affiliateTracking: payload.purpose === 'affiliate_tracking',\n      partnerTracking: payload.purpose === 'partner_tracking'"
)

# Access phrase bug: password protected should work
s = s.replace(
"payload.passwordProtected = n === '2' || n === 'password' || n === 'protected';",
"payload.passwordProtected = n === '2' || n === 'password' || n === 'protected' || n === 'passwordprotected';"
)

# International alert instruction
s = s.replace(
"if (p.alertChannel === 'whatsapp') return 'Send WhatsApp number for scan alerts.\\nReply ME to use this chat number.';",
"if (p.currentAlertChannel === 'whatsapp') return 'Send WhatsApp number for scan alerts in international format.\\nExample: +2348023862081\\nReply ME to use this chat number.';"
)
s = s.replace(
"if (p.alertChannel === 'email') return 'Send email address for scan alerts.';",
"if (p.currentAlertChannel === 'email') return 'Send email address for scan alerts.';"
)
s = s.replace(
"if (p.alertChannel === 'sms') return 'Send phone number for SMS alerts.';",
"if (p.currentAlertChannel === 'sms') return 'Send phone number for SMS alerts in international format.\\nExample: +2348023862081';"
)
s = s.replace(
"if (p.alertChannel === 'webhook') return 'Send webhook URL for scan alerts.';",
"if (p.currentAlertChannel === 'webhook') return 'Send webhook URL for scan alerts.';"
)

# Alert parsing helpers after optionValue
anchor = "function optionValue(options, text) {\n"
insert = """
function optionValues(options, text) {
  const raw = String(text || '').split(',').map((x) => x.trim()).filter(Boolean);
  const values = raw.map((x) => optionValue(options, x)).filter(Boolean);
  return [...new Set(values)];
}

function isInternationalPhone(value = '') {
  return /^\\+[1-9]\\d{7,14}$/.test(String(value || '').replace(/[\\s()-]/g, ''));
}

"""
if "function optionValues(options, text)" not in s:
    s = s.replace(anchor, insert + anchor)

# Replace alert step
s = s.replace(
"""  } else if (step === 'alerts') {
    payload.alertChannel = optionValue(QR_ALERT_OPTIONS, text) || 'none';
  } else if (step === 'alertDestination') {
    payload.alertDestination = /^me$/i.test(text) ? from : text;
  } else if (step === 'design') {""",
"""  } else if (step === 'alerts') {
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
  } else if (step === 'design') {"""
)

# nextStep: alertDestination skip logic
s = s.replace(
"if (n === 'alertDestination' && (!payload.alertChannel || payload.alertChannel === 'none')) continue;",
"if (n === 'alertDestination' && (!payload.alertChannels || payload.alertChannels.includes('none'))) continue;"
)

# metadata alert fields
s = s.replace(
"scanAlertsEnabled: payload.alertChannel && payload.alertChannel !== 'none',\n    alertChannel: payload.alertChannel || 'none',\n    alertDestination: payload.alertDestination || '',",
"scanAlertsEnabled: payload.alertChannels && !payload.alertChannels.includes('none'),\n    alertChannel: payload.alertChannel || 'none',\n    alertChannels: payload.alertChannels || ['none'],\n    alertDestination: payload.alertDestination || '',\n    alertDestinations: payload.alertDestinations || {},"
)

# Review prompt: include EDIT STEP and one-time wording
s = s.replace(
"Reply RE-EDIT PURPOSE, TYPE, DESTINATION, CAMPAIGN, TITLE, CTA, TRACKING, ALERTS, DESIGN, ACCESS or EXPIRY.",
"Reply RE-EDIT PURPOSE, TYPE, DESTINATION, CAMPAIGN, TITLE, CTA, TRACKING, ALERTS, DESIGN, ACCESS or EXPIRY. You can also reply EDIT PURPOSE."
)

# Re-edit command: support EDIT also
s = s.replace(
"if (/^re-edit\\s+/i.test(text)) {",
"if (/^(re-edit|edit)\\s+/i.test(text)) {"
)
s = s.replace(
"const target = norm(text.replace(/^re-edit\\s+/i, ''));",
"const target = norm(text.replace(/^(re-edit|edit)\\s+/i, ''));"
)

# After re-edit: return to review after single updated field unless password requires more
s = s.replace(
"""  if (step === 'purpose') {
    payload.purpose = optionValue(QR_PURPOSE_OPTIONS, text);
    if (!payload.purpose) return { handled: true, message: qrPurposeMenu() };""",
"""  if (step === 'purpose') {
    payload.purpose = optionValue(QR_PURPOSE_OPTIONS, text);
    if (!payload.purpose) return { handled: true, message: qrPurposeMenu() };"""
)

# Add post-edit return before final next set
old = """  const next = nextStep(step, payload);
  await setUserState(from, QR_STATE, { step: next, payload }, 1800);
  return { handled: true, message: QUESTIONS[next](payload) };
"""
new = """  if (payload.returnToReview && !['access','password','confirmPassword','alerts','alertDestination'].includes(step)) {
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
"""
if old not in s:
    raise SystemExit("final next block not found")
s = s.replace(old, new)

# When entering re-edit, flag return to review
s = s.replace(
"await setUserState(from, QR_STATE, { step: go, payload }, 1800);",
"payload.returnToReview = true;\n      await setUserState(from, QR_STATE, { step: go, payload }, 1800);"
)

p.write_text(s)
PY

node -c src/services/qrPlatform/constants.js
node -c src/services/qrPlatform/manifest.js
node -c src/services/qrPlatform/qrMenu.js
node -c src/services/qrPlatform/qrWizard.js

echo "✅ Module 11 passed."
