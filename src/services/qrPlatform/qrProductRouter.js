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
