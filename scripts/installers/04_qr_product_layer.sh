#!/usr/bin/env bash
set -euo pipefail

echo "🧭 04_qr_product_layer"

mkdir -p src/services/qrPlatform

###############################################################################
# manifest.js
###############################################################################

cat > src/services/qrPlatform/manifest.js <<'EOF'
module.exports = {
  id: 'qr',
  name: 'TAI QR',
  version: '1.0.0',
  apiVersion: 'v1',
  status: 'platform_v1',
  capabilities: [
    'create',
    'list',
    'download',
    'stats',
    'pause',
    'activate',
    'delete',
    'tracking',
    'campaign_attribution',
    'scan_alerts',
    'design_customization',
    'access_control_stub'
  ]
};
EOF

###############################################################################
# qrMenu.js
###############################################################################

cat > src/services/qrPlatform/qrMenu.js <<'EOF'
const QR_MENU = {
  title: '🔳 TAI QR',
  subtitle: 'Create smart QR codes for WhatsApp, websites, products, campaigns and business tools.',
  items: [
    { key: '1', command: 'CREATE QR', label: 'Create QR' },
    { key: '2', command: 'MY QR', label: 'My QR Codes' },
    { key: '3', command: 'DOWNLOAD QR', label: 'Download QR' },
    { key: '4', command: 'EDIT QR', label: 'Edit QR' },
    { key: '5', command: 'QR STATS', label: 'QR Stats' }
  ],
  footer: 'Reply CREATE QR, MY QR, DOWNLOAD QR, EDIT QR or QR STATS.'
};

const QR_TYPE_OPTIONS = [
  { key: '1', value: 'whatsapp', label: 'WhatsApp' },
  { key: '2', value: 'website', label: 'Website' },
  { key: '3', value: 'phone', label: 'Phone Call' },
  { key: '4', value: 'email', label: 'Email' },
  { key: '5', value: 'telegram', label: 'Telegram' },
  { key: '6', value: 'inventory', label: 'Inventory/Product' },
  { key: '7', value: 'custom', label: 'Custom Link' }
];

const QR_SOURCE_OPTIONS = [
  { key: '1', value: 'business_card', label: 'Business Card' },
  { key: '2', value: 'flyer', label: 'Flyer / Poster' },
  { key: '3', value: 'receipt', label: 'Receipt / Invoice' },
  { key: '4', value: 'product_label', label: 'Product Label' },
  { key: '5', value: 'affiliate', label: 'Affiliate / Referral' },
  { key: '6', value: 'campaign', label: 'Marketing Campaign' },
  { key: '7', value: 'other', label: 'Other' }
];

function renderOptions(options) {
  return options.map((item) => `${item.key}. ${item.label}`).join('\n');
}

function qrMainMenu() {
  return [
    QR_MENU.title,
    '',
    QR_MENU.subtitle,
    '',
    ...QR_MENU.items.map((item) => `${item.key}. ${item.label}`),
    '',
    QR_MENU.footer
  ].join('\n');
}

function qrTypeMenu() {
  return [
    'What should this QR open?',
    '',
    renderOptions(QR_TYPE_OPTIONS),
    '',
    'Reply with a number or type name.'
  ].join('\n');
}

function qrSourceMenu() {
  return [
    'Where will this QR be used?',
    '',
    renderOptions(QR_SOURCE_OPTIONS),
    '',
    'This helps TAI track campaign source and performance.'
  ].join('\n');
}

module.exports = {
  QR_MENU,
  QR_TYPE_OPTIONS,
  QR_SOURCE_OPTIONS,
  qrMainMenu,
  qrTypeMenu,
  qrSourceMenu
};
EOF

###############################################################################
# qrWizard.js
###############################################################################

cat > src/services/qrPlatform/qrWizard.js <<'EOF'
const { setUserState, getUserState, deleteUserState } = require('../../config/redis');
const { QR_STATE } = require('./constants');
const QR = require('./qrSdk');
const { qrTypeMenu, qrSourceMenu, QR_TYPE_OPTIONS, QR_SOURCE_OPTIONS } = require('./qrMenu');
const { sendWhatsAppImage } = require('../whatsappSender');

const CREATE_QR_FLOW = [
  {
    id: 'type',
    field: 'type',
    question: qrTypeMenu
  },
  {
    id: 'destination',
    field: 'destination',
    question: destinationPrompt
  },
  {
    id: 'source',
    field: 'source',
    question: qrSourceMenu
  },
  {
    id: 'campaign',
    field: 'campaignName',
    question: campaignPrompt
  },
  {
    id: 'title',
    field: 'title',
    question: titlePrompt
  },
  {
    id: 'tracking',
    field: 'tracking',
    question: trackingPrompt
  },
  {
    id: 'alerts',
    field: 'alerts',
    question: alertsPrompt
  },
  {
    id: 'design',
    field: 'design',
    question: designPrompt
  },
  {
    id: 'access',
    field: 'access',
    question: accessPrompt
  },
  {
    id: 'expiry',
    field: 'expiry',
    question: expiryPrompt
  }
];

function clean(text = '') {
  return String(text || '').trim();
}

function normalizeChoice(text = '') {
  return clean(text).toLowerCase().replace(/\s+/g, '');
}

function optionValue(options, text) {
  const normalized = normalizeChoice(text);
  const found = options.find((item) => {
    return item.key === normalized || normalizeChoice(item.value) === normalized || normalizeChoice(item.label) === normalized;
  });
  return found?.value || null;
}

function yes(text = '') {
  return /^(yes|y|true|on|enable|enabled|1)$/i.test(clean(text));
}

function no(text = '') {
  return /^(no|n|false|off|disable|disabled|0)$/i.test(clean(text));
}

function skip(text = '') {
  return /^(skip|none|no|n\/a|-|.)$/i.test(clean(text));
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

  return prompts[payload.type] || 'Send the destination for this QR.';
}

function campaignPrompt() {
  return [
    'Campaign/source name?',
    '',
    'Example: June flyer, Shop front sticker, CV promo, Affiliate Kunle.',
    '',
    'Reply SKIP if not needed.'
  ].join('\n');
}

function titlePrompt(payload = {}) {
  return [
    'Title for this QR?',
    '',
    `Example: ${payload.campaignName || payload.source || payload.type || 'Shop'} QR`
  ].join('\n');
}

function trackingPrompt() {
  return [
    'Enable tracking/analytics?',
    '',
    'This can help show:',
    '- Scan count',
    '- Scan time',
    '- Location insight when available',
    '- Campaign/source attribution',
    '',
    'Reply YES or NO.'
  ].join('\n');
}

function alertsPrompt() {
  return [
    'Do you want alerts when this QR is scanned?',
    '',
    'Reply YES for scan alerts, or NO.'
  ].join('\n');
}

function designPrompt() {
  return [
    'Design style?',
    '',
    '1. Branded TAI QR',
    '2. Plain QR',
    '',
    'Reply 1, 2, BRANDED or PLAIN.'
  ].join('\n');
}

function accessPrompt() {
  return [
    'Access control?',
    '',
    'For now:',
    '1. Open to everyone',
    '2. Password-protected later',
    '',
    'Reply 1 or OPEN for now.'
  ].join('\n');
}

function expiryPrompt() {
  return [
    'Permanent or 24-hour free?',
    '',
    'Reply PERMANENT or FREE.'
  ].join('\n');
}

function stepIndex(stepId) {
  const idx = CREATE_QR_FLOW.findIndex((step) => step.id === stepId);
  return idx < 0 ? 0 : idx;
}

function nextStep(stepId) {
  const idx = stepIndex(stepId);
  return CREATE_QR_FLOW[idx + 1]?.id || 'done';
}

function unpackState(state) {
  const data = state?.data || {};
  return {
    step: data.step || 'type',
    payload: data.payload || {}
  };
}

function questionFor(stepId, payload = {}) {
  const step = CREATE_QR_FLOW[stepIndex(stepId)];
  if (!step) return 'Send QR to start again.';
  return typeof step.question === 'function' ? step.question(payload) : step.question;
}

function applyDestination(payload, text) {
  payload.destination = text;

  if (payload.type === 'website' || payload.type === 'custom' || payload.type === 'inventory') payload.url = text;
  if (payload.type === 'whatsapp') payload.phone = text;
  if (payload.type === 'phone') payload.phone = text;
  if (payload.type === 'email') payload.email = text;
  if (payload.type === 'telegram') payload.username = text;

  return payload;
}

function buildMetadata(payload = {}) {
  return {
    source: payload.source || 'other',
    campaignName: payload.campaignName || '',
    trackingEnabled: payload.trackingEnabled !== false,
    scanCountEnabled: payload.trackingEnabled !== false,
    timeInsightsEnabled: payload.trackingEnabled !== false,
    locationTrackingEnabled: payload.locationTrackingEnabled !== false,
    attributionEnabled: payload.attributionEnabled !== false,
    scanAlertsEnabled: Boolean(payload.scanAlertsEnabled),
    alertChannel: payload.scanAlertsEnabled ? 'whatsapp' : 'none',
    accessControl: {
      enabled: Boolean(payload.accessControlEnabled),
      mode: payload.accessControlMode || 'open',
      passwordProtected: Boolean(payload.passwordProtected)
    },
    design: {
      branded: payload.branded !== false,
      topText: payload.topText || '',
      bottomText: payload.bottomText || '',
      accent: payload.accent || '',
      logoUrl: payload.logoUrl || ''
    }
  };
}

async function startQrWizard(from) {
  await setUserState(from, QR_STATE, { step: 'type', payload: {} }, 1800);
  return { handled: true, message: questionFor('type', {}) };
}

async function continueQrWizard({ user, from, message }) {
  const state = await getUserState(from);
  if (!state || state.state !== QR_STATE) return null;

  const text = clean(message);
  let { step, payload } = unpackState(state);

  if (/^(cancel|stop|exit)$/i.test(text)) {
    await deleteUserState(from);
    return { handled: true, message: '❌ QR creation cancelled.' };
  }

  if (step === 'type') {
    const type = optionValue(QR_TYPE_OPTIONS, text);

    if (!type) {
      return { handled: true, message: qrTypeMenu() };
    }

    payload.type = type;
  }

  else if (step === 'destination') {
    payload = applyDestination(payload, text);
  }

  else if (step === 'source') {
    payload.source = optionValue(QR_SOURCE_OPTIONS, text) || 'other';
  }

  else if (step === 'campaign') {
    payload.campaignName = skip(text) ? '' : text;
  }

  else if (step === 'title') {
    payload.title = text || `${payload.campaignName || payload.source || payload.type} QR`;
  }

  else if (step === 'tracking') {
    payload.trackingEnabled = !no(text);
    payload.locationTrackingEnabled = payload.trackingEnabled;
    payload.timeInsightsEnabled = payload.trackingEnabled;
    payload.attributionEnabled = payload.trackingEnabled;
  }

  else if (step === 'alerts') {
    payload.scanAlertsEnabled = yes(text);
  }

  else if (step === 'design') {
    const n = normalizeChoice(text);
    payload.branded = !(n === '2' || n === 'plain');
  }

  else if (step === 'access') {
    const n = normalizeChoice(text);
    payload.accessControlEnabled = n === '2' || n === 'password' || n === 'protected';
    payload.accessControlMode = payload.accessControlEnabled ? 'password_stub' : 'open';
    payload.passwordProtected = payload.accessControlEnabled;
  }

  else if (step === 'expiry') {
    payload.isPermanent = /^permanent$/i.test(text);
    payload.dynamic = true;
    payload.source = payload.source || 'whatsapp_qr_product';
    payload.metadata = buildMetadata(payload);

    const result = await QR.create({ user, input: payload, channel: 'whatsapp' });
    await deleteUserState(from);

    if (result.asset?.url) {
      await sendWhatsAppImage(
        from,
        result.asset.url,
        [
          `✅ ${result.qr?.title || 'QR created'}`,
          '',
          `Code: ${result.code}`,
          `Link: ${result.dynamicUrl || result.qr?.dynamic_url || ''}`,
          `Source: ${payload.metadata.source}`,
          `Tracking: ${payload.metadata.trackingEnabled ? 'ON' : 'OFF'}`,
          `Alerts: ${payload.metadata.scanAlertsEnabled ? 'ON' : 'OFF'}`
        ].join('\n')
      );
    }

    return {
      handled: true,
      message: [
        '✅ QR created successfully.',
        '',
        `Code: ${result.code}`,
        `Link: ${result.dynamicUrl || result.qr?.dynamic_url || ''}`,
        `Expiry: ${result.expiresAt || 'Permanent'}`,
        `Source: ${payload.metadata.source}`,
        `Tracking: ${payload.metadata.trackingEnabled ? 'ON' : 'OFF'}`,
        `Alerts: ${payload.metadata.scanAlertsEnabled ? 'ON' : 'OFF'}`
      ].join('\n')
    };
  }

  const next = nextStep(step);

  if (next === 'done') {
    await deleteUserState(from);
    return { handled: true, message: 'QR session ended. Send QR to start again.' };
  }

  await setUserState(from, QR_STATE, { step: next, payload }, 1800);

  return {
    handled: true,
    message: questionFor(next, payload)
  };
}

module.exports = {
  CREATE_QR_FLOW,
  startQrWizard,
  continueQrWizard,
  buildMetadata
};
EOF

###############################################################################
# qrProductRouter.js
###############################################################################

cat > src/services/qrPlatform/qrProductRouter.js <<'EOF'
const { QR_STATE, isQrCommand } = require('./constants');
const { qrMainMenu } = require('./qrMenu');
const { startQrWizard, continueQrWizard } = require('./qrWizard');
const QR = require('./qrSdk');
const { getUserState } = require('../../config/redis');
const { sendWhatsAppImage } = require('../whatsappSender');

function extractCode(text = '') {
  const match = String(text || '').match(/QR-[A-Z0-9]+/i);
  return match ? match[0].toUpperCase() : null;
}

function formatQrList(rows = []) {
  return rows.map((q, i) => {
    const source = q.metadata?.source || q.metadata?.campaignName || q.source || '-';
    return `${i + 1}. ${q.code} — ${q.title || q.qr_type} — ${q.status} — scans: ${q.scan_count || 0} — source: ${source}`;
  }).join('\n');
}

async function handleQrProductRouter({ user, from, message }) {
  const text = String(message || '').trim();
  const upper = text.toUpperCase();

  const state = await getUserState(from);
  if (state?.state === QR_STATE) {
    return continueQrWizard({ user, from, message });
  }

  if (!isQrCommand(text)) return null;

  if (/^(QR|QRCODE)$/i.test(text)) {
    return { handled: true, message: qrMainMenu() };
  }

  if (/^(CREATE QR|MAKE QR)$/i.test(upper)) {
    return startQrWizard(from);
  }

  if (/^(MY QR|MY QRCODES)$/i.test(upper)) {
    const rows = await QR.list({ user, limit: 10 });

    if (!rows.length) {
      return {
        handled: true,
        message: 'You do not have QR codes yet.\n\nSend CREATE QR to make one.'
      };
    }

    return {
      handled: true,
      message: [
        '🔳 Your QR Codes',
        '',
        formatQrList(rows),
        '',
        'Send QR STATS QR-CODE or DOWNLOAD QR QR-CODE.'
      ].join('\n')
    };
  }

  if (/^DOWNLOAD QR/i.test(upper)) {
    const code = extractCode(text);
    if (!code) return { handled: true, message: 'Send the QR code like:\nDOWNLOAD QR QR-ABC12345' };

    const result = await QR.download({ code, user, branded: true });
    if (!result?.asset?.url) return { handled: true, message: 'QR not found or could not be downloaded.' };

    await sendWhatsAppImage(from, result.asset.url, `🔳 ${code}`);
    return { handled: true, message: `✅ QR download sent.\n${result.asset.url}` };
  }

  if (/^QR STATS/i.test(upper)) {
    const code = extractCode(text);
    if (!code) return { handled: true, message: 'Send the QR code like:\nQR STATS QR-ABC12345' };

    const s = await QR.stats({ code, user });
    if (!s) return { handled: true, message: 'QR not found.' };

    return {
      handled: true,
      message: [
        '📊 QR Stats',
        '',
        `Code: ${s.code}`,
        `Title: ${s.title || '-'}`,
        `Status: ${s.status}`,
        `Scans: ${s.scanCount}`,
        `Last scan: ${s.lastScanAt || 'Never'}`,
        `Expires: ${s.expiresAt || 'Permanent'}`,
        `Destination: ${s.destinationUrl || '-'}`
      ].join('\n')
    };
  }

  if (/^PAUSE QR/i.test(upper)) {
    const code = extractCode(text);
    if (!code) return { handled: true, message: 'Send: PAUSE QR QR-ABC12345' };

    await QR.pause({ code, user });
    return { handled: true, message: `⏸️ ${code} paused.` };
  }

  if (/^ACTIVATE QR/i.test(upper)) {
    const code = extractCode(text);
    if (!code) return { handled: true, message: 'Send: ACTIVATE QR QR-ABC12345' };

    await QR.activate({ code, user });
    return { handled: true, message: `✅ ${code} activated.` };
  }

  if (/^DELETE QR/i.test(upper)) {
    const code = extractCode(text);
    if (!code) return { handled: true, message: 'Send: DELETE QR QR-ABC12345' };

    await QR.delete({ code, user });
    return { handled: true, message: `🗑️ ${code} deleted.` };
  }

  if (/^EDIT QR/i.test(upper)) {
    return {
      handled: true,
      message: 'Edit is available through the SDK/API now. Guided WhatsApp edit comes after create/list/stats testing.'
    };
  }

  return { handled: true, message: qrMainMenu() };
}

module.exports = {
  handleQrProductRouter,
  extractCode
};
EOF

node -c src/services/qrPlatform/manifest.js
node -c src/services/qrPlatform/qrMenu.js
node -c src/services/qrPlatform/qrWizard.js
node -c src/services/qrPlatform/qrProductRouter.js

echo "✅ Module 04 passed."
