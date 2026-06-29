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
