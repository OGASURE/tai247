const { QR_STATE, QR_MENU_STATE, isQrCommand } = require('./constants');
const { qrMainMenu } = require('./qrMenu');
const { startQrWizard, continueQrWizard } = require('./qrWizard');
const QR = require('./qrSdk');
const { getUserState, setUserState, deleteUserState } = require('../../config/redis');
const { sendWhatsAppImage } = require('../whatsappSender');

function extractCode(text = '') {
  const match = String(text || '').match(/QR-[A-Z0-9]+/i);
  return match ? match[0].toUpperCase() : null;
}

async function showMenu(from) {
  await setUserState(from, QR_MENU_STATE, {}, 900);
  return { handled: true, message: qrMainMenu() };
}

function fmt(obj = {}) {
  return Object.entries(obj)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([k, v]) => `${k}: ${v}`)
    .join(', ') || '-';
}


function formatLocationSummary(location = {}) {
  if (!location || !Object.keys(location.countries || {}).length) {
    return ['Location', 'No location intelligence yet.'].join('\n');
  }

  const accuracy =
    location.accuracy === 'ip_approx_reverse' || location.accuracy === 'ip_approx'
      ? 'Approximate IP location'
      : (location.accuracy || 'Approximate');

  return [
    'Location',
    `Countries: ${fmt(location.countries)}`,
    `Regions: ${fmt(location.regions)}`,
    `Cities: ${fmt(location.cities)}`,
    `Accuracy: ${accuracy}`
  ].join('\n');
}

function formatRichStats(s) {
  const daily = Object.entries(s.timelineDaily || {})
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-7)
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n') || '-';

  const recent = (s.recentScans || [])
    .slice(0, 5)
    .map((x, i) =>
      `${i + 1}. ${x.createdAt} • ${x.device}/${x.os}/${x.browser} • ${x.channel} • ${x.referer}`
    )
    .join('\n') || 'No scan timeline yet.';

  return [
    '📊 QR Analytics',
    '',
    `Code: ${s.code}`,
    `Title: ${s.title || '-'}`,
    `Purpose: ${s.purpose || '-'}`,
    `Campaign: ${s.campaignName || '-'}`,
    `CTA: ${s.callToAction || '-'}`,
    `Destination: ${s.destinationUrl || '-'}`,
    '',
    'Performance',
    `Total scans: ${s.scanCount}`,
    `Unique visitors: ${s.uniqueScans}`,
    `Malformed scans: ${s.malformedScans}`,
    `First scan: ${s.firstScanAt || 'Never'}`,
    `Last scan: ${s.lastScanAt || 'Never'}`,
    `Expires: ${s.expiresAt || 'Permanent'}`,
    '',
    'Configuration',
    `Status: ${s.status}`,
    `Tracking: ${s.trackingEnabled ? 'ON' : 'OFF'}`,
    `Alerts: ${s.alertChannel || 'none'}`,
    `Access: ${s.accessMode || 'open'}`,
    `Design: ${s.designMode || '-'}`,
    `Brand: ${s.customBrandDetails || '-'}`,
    '',
    'Breakdown',
    `Channels: ${fmt(s.byChannel)}`,
    `Devices: ${fmt(s.byDevice)}`,
    `OS: ${fmt(s.byOS)}`,
    `Browsers: ${fmt(s.byBrowser)}`,
    `Referrers: ${fmt(s.byReferrer)}`,
    '',
    formatLocationSummary(s.locationSummary),
    '',
    'Daily timeline',
    daily,
    '',
    'Recent scans',
    recent,
    '',
    'Next:',
    `DOWNLOAD QR ${s.code}`,
    `EDIT QR ${s.code}`,
    `QR STATS ${s.code}`,
    'HOME'
  ].join('\n');
}

async function handleQrProductRouter({ user, from, message }) {
  const text = String(message || '').trim();
  const upper = text.toUpperCase();
  const state = await getUserState(from);

  if (state?.state === QR_STATE) {
    return continueQrWizard({ user, from, message });
  }

  if (state?.state === QR_MENU_STATE) {
    if (/^(cancel|exit)$/i.test(text)) {
      await deleteUserState(from);
      return { handled: true, message: '✅ Exited TAI QR Studio.\nSend TAITAI to open TAI Workspace.' };
    }

    if (/^(home|menu|main menu|workspace|taitai)$/i.test(text)) {
      await deleteUserState(from);
      return { handled: true, message: 'Send TAITAI to open TAI Workspace.' };
    }

    if (text === '1') return startQrWizard(from);
    if (text === '2') return handleQrProductRouter({ user, from, message: 'MY QR' });
    if (text === '3') return { handled: true, message: 'Send: DOWNLOAD QR QR-CODE' };
    if (text === '4') return { handled: true, message: 'Send: EDIT QR QR-CODE' };
    if (text === '5') return { handled: true, message: 'Send: QR STATS QR-CODE' };

    if (text === '6') {
      await deleteUserState(from);
      return { handled: true, message: 'Send TAITAI to open TAI Workspace.' };
    }

    if (text === '7') {
      await deleteUserState(from);
      return { handled: true, message: '✅ Exited TAI QR Studio.' };
    }
  }

  if (!isQrCommand(text)) return null;

  if (/^(QR|QRCODE)$/i.test(text)) return showMenu(from);
  if (/^(CREATE QR|MAKE QR)$/i.test(upper)) return startQrWizard(from);

  if (/^(MY QR|MY QRCODES)$/i.test(upper)) {
    const rows = await QR.list({ user, limit: 10 });
    if (!rows.length) return { handled: true, message: 'You do not have QR codes yet.\n\nSend CREATE QR to make one.' };

    await setUserState(from, QR_MENU_STATE, {}, 900);
    return {
      handled: true,
      message: '🔳 Your QR Codes\n\n' + rows.map((q, i) =>
        `${i + 1}. ${q.code} — ${q.title || q.qr_type} — ${q.status} — scans: ${q.scan_count || 0}`
      ).join('\n') + '\n\nSend QR STATS QR-CODE or DOWNLOAD QR QR-CODE.'
    };
  }

  if (/^DOWNLOAD QR/i.test(upper)) {
    const code = extractCode(text);
    if (!code) return { handled: true, message: 'Send the QR code like:\nDOWNLOAD QR QR-ABC12345' };

    const result = await QR.download({ code, user, branded: true });
    if (!result?.asset?.url) return { handled: true, message: 'QR not found or could not be downloaded.' };

    try {
      const sent = await sendWhatsAppImage(from, result.asset.url, `🔳 ${code}`);
      console.log('QR_DOWNLOAD_IMAGE_SENT', { code, url: result.asset.url, response: sent });
      await setUserState(from, QR_MENU_STATE, {}, 900);
      return { handled: true, message: '✅ QR PNG sent above.' };
    } catch (error) {
      console.error('QR_DOWNLOAD_IMAGE_FAILED', { code, url: result.asset.url, error: error.message });
      await setUserState(from, QR_MENU_STATE, {}, 900);
      return { handled: true, message: '⚠️ I could not send the QR image directly.\n\nDownload it here:\n' + result.asset.url };
    }
  }

  if (/^QR STATS/i.test(upper)) {
    const code = extractCode(text);
    if (!code) return { handled: true, message: 'Send the QR code like:\nQR STATS QR-ABC12345' };

    const stats = await QR.stats({ code, user });
    if (!stats) return { handled: true, message: 'QR not found.' };

    await setUserState(from, QR_MENU_STATE, {}, 900);
    return { handled: true, message: formatRichStats(stats) };
  }

  if (/^PAUSE QR/i.test(upper)) {
    const code = extractCode(text);
    if (!code) return { handled: true, message: 'Send: PAUSE QR QR-ABC12345' };
    await QR.pause({ code, user });
    await setUserState(from, QR_MENU_STATE, {}, 900);
    return { handled: true, message: `⏸️ ${code} paused.` };
  }

  if (/^ACTIVATE QR/i.test(upper)) {
    const code = extractCode(text);
    if (!code) return { handled: true, message: 'Send: ACTIVATE QR QR-ABC12345' };
    await QR.activate({ code, user });
    await setUserState(from, QR_MENU_STATE, {}, 900);
    return { handled: true, message: `✅ ${code} activated.` };
  }

  if (/^DELETE QR/i.test(upper)) {
    const code = extractCode(text);
    if (!code) return { handled: true, message: 'Send: DELETE QR QR-ABC12345' };
    await QR.delete({ code, user });
    await setUserState(from, QR_MENU_STATE, {}, 900);
    return { handled: true, message: `🗑️ ${code} deleted.` };
  }

  return showMenu(from);
}

module.exports = { handleQrProductRouter, extractCode };
