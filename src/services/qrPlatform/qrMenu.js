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
