#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-W13 : Secret Intelligence Channel Adapter Engine =="

mkdir -p src/services/taiCore/secretIntelligenceChannelAdapterEngine

cat > src/services/taiCore/secretIntelligenceChannelAdapterEngine/index.js <<'JS'
'use strict';

const axios = require('axios');
const delivery = require('../secretIntelligenceDeliveryRouterEngine');
const audit = require('../auditEngine');
const monitoring = require('../secretIntelligenceMonitoringEngine');

let safeSendMessage = null;
try {
  safeSendMessage = require('../../../utils/messageHelpers').safeSendMessage;
} catch (_) {
  safeSendMessage = null;
}

const ADAPTER_CHANNELS = [
  'whatsapp',
  'telegram',
  'email',
  'sms',
  'webhook'
];

const adapterHealth = new Map();

function now() {
  return new Date().toISOString();
}

function normalize(value = '') {
  return String(value || '').trim().toLowerCase();
}

function textPayload(formatted = {}) {
  if (typeof formatted.payload === 'string') return formatted.payload;
  if (formatted.payload?.body) return formatted.payload.body;
  if (formatted.payload?.text) return formatted.payload.text;
  return JSON.stringify(formatted.payload || {});
}

function recordHealth(channel, result = {}) {
  const row = {
    channel,
    checkedAt: now(),
    healthy: result.success === true || result.delivered === true,
    mode: result.mode || null,
    error: result.error || null
  };

  adapterHealth.set(channel, row);
  return row;
}

function adapterStatus() {
  return ADAPTER_CHANNELS.map(channel => adapterHealth.get(channel) || {
    channel,
    checkedAt: null,
    healthy: false,
    mode: null,
    error: 'not_checked'
  });
}

function validatePhone(value) {
  return /^\+?\d{7,16}$/.test(String(value || ''));
}

function validateEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || ''));
}

function validateUrl(value) {
  try {
    const url = new URL(String(value || ''));
    return ['http:', 'https:'].includes(url.protocol);
  } catch (_) {
    return false;
  }
}

function whatsappAdapter() {
  return {
    enabled: true,
    mode: safeSendMessage ? 'safeSendMessage' : 'missing_safeSendMessage',
    validate: async ({ recipient }) => ({
      valid: validatePhone(recipient),
      reason: validatePhone(recipient) ? 'ok' : 'invalid_phone'
    }),
    send: async ({ recipient, formatted }) => {
      if (!safeSendMessage) {
        const result = { success: false, delivered: false, error: 'safeSendMessage_not_available', mode: 'missing_safeSendMessage' };
        recordHealth('whatsapp', result);
        return result;
      }

      const message = textPayload(formatted);
      await safeSendMessage(recipient, message, 'secret_intelligence_delivery');

      const result = { success: true, delivered: true, channel: 'whatsapp', mode: 'safeSendMessage' };
      recordHealth('whatsapp', result);
      return result;
    }
  };
}

function telegramAdapter() {
  return {
    enabled: true,
    mode: process.env.TELEGRAM_BOT_TOKEN ? 'telegram_bot_api' : 'not_configured',
    validate: async ({ recipient }) => ({
      valid: Boolean(recipient),
      reason: recipient ? 'ok' : 'telegram_chat_id_required'
    }),
    send: async ({ recipient, formatted }) => {
      if (!process.env.TELEGRAM_BOT_TOKEN) {
        const result = { success: false, delivered: false, error: 'telegram_bot_token_missing', mode: 'not_configured' };
        recordHealth('telegram', result);
        return result;
      }

      const url = `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`;
      const res = await axios.post(url, {
        chat_id: recipient,
        text: textPayload(formatted)
      }, { timeout: 7000 });

      const result = { success: true, delivered: true, channel: 'telegram', mode: 'telegram_bot_api', response: res.data };
      recordHealth('telegram', result);
      return result;
    }
  };
}

function emailAdapter() {
  return {
    enabled: true,
    mode: process.env.EMAIL_WEBHOOK_URL ? 'email_webhook' : 'not_configured',
    validate: async ({ recipient }) => ({
      valid: validateEmail(recipient),
      reason: validateEmail(recipient) ? 'ok' : 'invalid_email'
    }),
    send: async ({ recipient, formatted }) => {
      if (!process.env.EMAIL_WEBHOOK_URL) {
        const result = { success: false, delivered: false, error: 'email_webhook_missing', mode: 'not_configured' };
        recordHealth('email', result);
        return result;
      }

      const payload = formatted.payload || {};
      const res = await axios.post(process.env.EMAIL_WEBHOOK_URL, {
        to: recipient,
        subject: payload.subject || 'Secret Intelligence Command',
        body: payload.body || textPayload(formatted),
        metadata: payload.metadata || {}
      }, { timeout: 7000 });

      const result = { success: true, delivered: true, channel: 'email', mode: 'email_webhook', response: res.data };
      recordHealth('email', result);
      return result;
    }
  };
}

function smsAdapter() {
  return {
    enabled: true,
    mode: process.env.SMS_WEBHOOK_URL ? 'sms_webhook' : 'not_configured',
    validate: async ({ recipient }) => ({
      valid: validatePhone(recipient),
      reason: validatePhone(recipient) ? 'ok' : 'invalid_phone'
    }),
    send: async ({ recipient, formatted }) => {
      if (!process.env.SMS_WEBHOOK_URL) {
        const result = { success: false, delivered: false, error: 'sms_webhook_missing', mode: 'not_configured' };
        recordHealth('sms', result);
        return result;
      }

      const res = await axios.post(process.env.SMS_WEBHOOK_URL, {
        to: recipient,
        message: textPayload(formatted)
      }, { timeout: 7000 });

      const result = { success: true, delivered: true, channel: 'sms', mode: 'sms_webhook', response: res.data };
      recordHealth('sms', result);
      return result;
    }
  };
}

function webhookAdapter() {
  return {
    enabled: true,
    mode: 'generic_webhook',
    validate: async ({ recipient }) => ({
      valid: validateUrl(recipient),
      reason: validateUrl(recipient) ? 'ok' : 'invalid_webhook_url'
    }),
    send: async ({ recipient, command, formatted }) => {
      const res = await axios.post(recipient, {
        commandId: command?.id || null,
        channel: 'webhook',
        payload: formatted.payload,
        format: formatted.format,
        sentAt: now()
      }, { timeout: 7000 });

      const result = { success: true, delivered: true, channel: 'webhook', mode: 'generic_webhook', response: res.data };
      recordHealth('webhook', result);
      return result;
    }
  };
}

function installChannelAdapters() {
  const installed = [];

  installed.push(delivery.registerAdapter('whatsapp', whatsappAdapter()));
  installed.push(delivery.registerAdapter('telegram', telegramAdapter()));
  installed.push(delivery.registerAdapter('email', emailAdapter()));
  installed.push(delivery.registerAdapter('sms', smsAdapter()));
  installed.push(delivery.registerAdapter('webhook', webhookAdapter()));

  monitoring.publishEvent({
    type: 'secret.channel_adapters.installed',
    category: 'notification',
    level: 'notice',
    message: 'Secret intelligence channel adapters installed.',
    metadata: { installed }
  });

  audit.recordSecurityEvent({
    entityType: 'secret_channel_adapter',
    action: 'secret.channel_adapters.installed',
    summary: 'Secret intelligence channel adapters installed.',
    metadata: { installed }
  }).catch(() => null);

  return installed;
}

function channelAdapterDashboard() {
  return {
    generatedAt: now(),
    title: 'Secret Intelligence Channel Adapter Dashboard',
    adapters: delivery.listAdapters(),
    health: adapterStatus()
  };
}

async function testAdapter(channel, input = {}) {
  const c = normalize(channel);

  if (!ADAPTER_CHANNELS.includes(c)) {
    return { success: false, error: 'unsupported_adapter_channel', channel: c };
  }

  const command = input.command || {
    id: `test_${Date.now()}`,
    summary: { health: 'test', healthScore: 100 },
    priorities: [{ title: 'Adapter test', action: 'adapter_test', reason: 'Testing adapter.' }]
  };

  return delivery.sendToChannel({
    ...input,
    command,
    channel: c
  });
}

installChannelAdapters();

module.exports = {
  engine: 'secretIntelligenceChannelAdapterEngine',
  version: '1.0.0',
  initialized: true,

  ADAPTER_CHANNELS,

  whatsappAdapter,
  telegramAdapter,
  emailAdapter,
  smsAdapter,
  webhookAdapter,

  installChannelAdapters,
  channelAdapterDashboard,
  adapterStatus,
  testAdapter
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()

if "secretChannels:" not in s:
    s = s.replace(
        "  secretDelivery: require('./secretIntelligenceDeliveryRouterEngine')",
        "  secretDelivery: require('./secretIntelligenceDeliveryRouterEngine'),\n  secretChannels: require('./secretIntelligenceChannelAdapterEngine')"
    )

p.write_text(s)
PY

node -c src/services/taiCore/secretIntelligenceChannelAdapterEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-W13 installed successfully."
