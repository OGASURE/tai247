const logger = require('../../../utils/logger');
const { safeSendMessage } = require('../../../utils/messageHelpers');
const { enrichScanEvent } = require('../../growthIntelligence/scanEnrichment');
const { getGrowthSettings } = require('../../growthIntelligence/growthConfig');

const memoryCooldown = new Map();

function alertDefaults(meta = {}) {
  return {
    scanAlertsEnabled: meta.scanAlertsEnabled === true,
    alertChannels: Array.isArray(meta.alertChannels) ? meta.alertChannels : [],
    alertDestinations: meta.alertDestinations || {},
    alertDestination: meta.alertDestination || '',
    alertCooldownSeconds: Number(meta.alertCooldownSeconds || 30),
    alertOnlyFirstScan: Boolean(meta.alertOnlyFirstScan || false),
    alertLanguage: meta.alertLanguage || 'en',
    alertTemplate: meta.alertTemplate || null,
    alertMuteUntil: meta.alertMuteUntil || null,
    alertGroup: meta.alertGroup || null,
    alertWebhookUrl: meta.alertWebhookUrl || null,
    alertWebhookEnabled: Boolean(meta.alertWebhookEnabled || false),
    alertSmsEnabled: Boolean(meta.alertSmsEnabled || false),
    alertSmsNumber: meta.alertSmsNumber || null,
    alertEmailTemplate: meta.alertEmailTemplate || null
  };
}

function getQrAlertMeta(qr = {}) {
  const original = qr.metadata?.original_input || {};
  const nested = original.metadata || {};
  return alertDefaults({
    ...nested,
    alertChannel: original.alertChannel || nested.alertChannel,
    alertChannels: original.alertChannels || nested.alertChannels,
    alertDestination: original.alertDestination || nested.alertDestination,
    alertDestinations: original.alertDestinations || nested.alertDestinations,
    scanAlertsEnabled:
      nested.scanAlertsEnabled !== undefined
        ? nested.scanAlertsEnabled
        : original.scanAlertsEnabled
  });
}

function normalizeWhatsapp(value = '') {
  const raw = String(value || '').trim().replace(/[\s()+-]/g, '');
  if (!raw) return '';
  if (raw.startsWith('234')) return raw;
  if (/^0\d{10}$/.test(raw)) return '234' + raw.slice(1);
  return raw;
}

function cooldownKey(qrCode, destination) {
  return `${qrCode}:${destination}`;
}

function isMuted(meta) {
  if (!meta.alertMuteUntil) return false;
  const until = new Date(meta.alertMuteUntil).getTime();
  return !Number.isNaN(until) && Date.now() < until;
}

function isOnCooldown(key, seconds) {
  const last = memoryCooldown.get(key);
  if (!last) return false;
  return Date.now() - last < seconds * 1000;
}

function setCooldown(key) {
  memoryCooldown.set(key, Date.now());
}

async function renderAlert(event, meta) {
  const settings = await getGrowthSettings();
  const enrichment = enrichScanEvent(event, settings);
  const qr = event.qr || {};
  const scan = event.scan || {};
  if (meta.alertTemplate) {
    return String(meta.alertTemplate)
      .replaceAll('{{code}}', qr.code || '')
      .replaceAll('{{title}}', qr.title || '')
      .replaceAll('{{time}}', event.timestamp || '')
      .replaceAll('{{device}}', detectDevice(ua))
      .replaceAll('{{browser}}', detectBrowser(ua));
  }

  return [
    '🔔 QR Scan Alert',
    '',
    `Code: ${qr.code || '-'}`,
    `Title: ${qr.title || '-'}`,
    `Time: ${event.timestamp || new Date().toISOString()}`,
    `Device: ${detectDevice(ua)} / ${detectOS(ua)} / ${detectBrowser(ua)}`,
    `Referrer: ${scan.referer || 'Direct'}`,
    `Channel: ${scan.channel || 'unknown'}`,
    '',
    'Send QR STATS ' + (qr.code || '') + ' for full analytics.'
  ].join('\n');
}

async function handleScanAlert(event = {}) {
  if (event.type !== 'qr.scan') return { ignored: true, reason: 'not_qr_scan' };

  const qr = event.qr || {};
  const meta = getQrAlertMeta(qr);

  if (!meta.scanAlertsEnabled) return { alerted: false, reason: 'alerts_disabled' };
  if (isMuted(meta)) return { alerted: false, reason: 'muted' };

  const channels = meta.alertChannels.length ? meta.alertChannels : [];
  if (!channels.includes('whatsapp')) {
    return { alerted: false, reason: 'whatsapp_not_enabled' };
  }

  const destination = normalizeWhatsapp(
    meta.alertDestinations.whatsapp ||
    meta.alertDestination ||
    ''
  );

  if (!destination) return { alerted: false, reason: 'missing_whatsapp_destination' };

  const key = cooldownKey(qr.code || qr.id || 'unknown', destination);
  if (isOnCooldown(key, meta.alertCooldownSeconds)) {
    return { alerted: false, reason: 'cooldown' };
  }

  const message = await renderAlert(event, meta);
  await safeSendMessage(destination, message, 'qr_scan_alert');
  setCooldown(key);

  logger.info({
    code: qr.code,
    destination: destination.slice(-6)
  }, 'QR WhatsApp scan alert sent');

  return { alerted: true, channel: 'whatsapp' };
}

module.exports = {
  handleScanAlert,
  getQrAlertMeta,
  alertDefaults
};
