#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-W12 : Secret Intelligence Delivery Router Engine =="

mkdir -p src/services/taiCore/secretIntelligenceDeliveryRouterEngine

cat > src/services/taiCore/secretIntelligenceDeliveryRouterEngine/index.js <<'JS'
'use strict';

const secretExecutive = require('../secretIntelligenceExecutiveCommandEngine');
const secretMonitoring = require('../secretIntelligenceMonitoringEngine');
const notifications = require('../notificationEngine');
const audit = require('../auditEngine');
const secretMemory = require('../secretIntelligenceMemoryEngine');

const CHANNELS = [
  'dashboard',
  'api',
  'in_app',
  'whatsapp',
  'telegram',
  'email',
  'sms',
  'webhook'
];

const DELIVERY_STATUS = [
  'queued',
  'delivered',
  'failed',
  'skipped',
  'unsupported'
];

const deliveryHistory = [];
const adapters = new Map();
const MAX_HISTORY = 500;

function now() {
  return new Date().toISOString();
}

function id(prefix = 'delivery') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function normalize(value = '') {
  return String(value || '').trim().toLowerCase();
}

function safeText(value = '') {
  return String(value || '').trim();
}

function compact(obj = {}) {
  return JSON.parse(JSON.stringify(obj, (_, value) => {
    if (typeof value === 'function') return undefined;
    return value;
  }));
}

function registerAdapter(channel, adapter = {}) {
  const key = normalize(channel);
  if (!CHANNELS.includes(key)) {
    return { registered: false, error: 'unsupported_channel', channel: key };
  }

  adapters.set(key, {
    channel: key,
    enabled: adapter.enabled !== false,
    mode: adapter.mode || 'stub',
    send: typeof adapter.send === 'function' ? adapter.send : null,
    validate: typeof adapter.validate === 'function' ? adapter.validate : null,
    metadata: adapter.metadata || {},
    registeredAt: now()
  });

  return { registered: true, channel: key };
}

function unregisterAdapter(channel) {
  const key = normalize(channel);
  return { unregistered: adapters.delete(key), channel: key };
}

function listAdapters() {
  return CHANNELS.map(channel => {
    const adapter = adapters.get(channel);
    return {
      channel,
      registered: Boolean(adapter),
      enabled: adapter?.enabled === true,
      mode: adapter?.mode || null,
      metadata: adapter?.metadata || {}
    };
  });
}

function resolveRecipient(input = {}, channel = '') {
  const c = normalize(channel);
  const recipients = input.recipients || input.deliveryRecipients || {};

  return (
    input[`${c}Recipient`] ||
    input[`${c}_recipient`] ||
    recipients[c] ||
    input.recipient ||
    input.to ||
    input.phone ||
    input.email ||
    input.target ||
    null
  );
}

function validateDelivery(input = {}) {
  const channel = normalize(input.channel);
  const recipient = input.recipient || null;

  if (!CHANNELS.includes(channel)) {
    return { valid: false, reason: 'unsupported_channel' };
  }

  if (['dashboard', 'api'].includes(channel)) {
    return { valid: true, reason: 'local_channel' };
  }

  if (channel === 'in_app') {
    return input.targetMemberId || input.target_member_id
      ? { valid: true, reason: 'target_member_available' }
      : { valid: false, reason: 'target_member_required' };
  }

  if (!recipient) {
    return { valid: false, reason: 'recipient_required' };
  }

  if (channel === 'email' && !String(recipient).includes('@')) {
    return { valid: false, reason: 'invalid_email' };
  }

  if (['whatsapp', 'sms'].includes(channel) && !/^\+?\d{7,16}$/.test(String(recipient))) {
    return { valid: false, reason: 'invalid_phone' };
  }

  return { valid: true, reason: 'ok' };
}

function recordDelivery(record = {}) {
  const row = {
    id: record.id || id('delivery_record'),
    createdAt: now(),
    ...record
  };

  deliveryHistory.push(row);
  while (deliveryHistory.length > MAX_HISTORY) deliveryHistory.shift();

  return row;
}

function listDeliveries(input = {}) {
  const limit = Number(input.limit || 50);
  let rows = deliveryHistory.slice();

  if (input.channel) rows = rows.filter(r => r.channel === normalize(input.channel));
  if (input.status) rows = rows.filter(r => r.status === normalize(input.status));
  if (input.commandId || input.command_id) {
    const commandId = input.commandId || input.command_id;
    rows = rows.filter(r => r.commandId === commandId);
  }

  return rows.slice(-limit).reverse();
}

function deliverySummary(input = {}) {
  const rows = listDeliveries({ limit: input.limit || MAX_HISTORY });
  const byChannel = {};
  const byStatus = {};

  for (const row of rows) {
    byChannel[row.channel] = (byChannel[row.channel] || 0) + 1;
    byStatus[row.status] = (byStatus[row.status] || 0) + 1;
  }

  return {
    generatedAt: now(),
    total: rows.length,
    byChannel,
    byStatus,
    adapters: listAdapters()
  };
}

async function defaultSend(formatted = {}, input = {}) {
  const channel = normalize(formatted.channel);
  const recipient = input.recipient || resolveRecipient(input, channel);

  if (channel === 'dashboard' || channel === 'api') {
    return {
      success: true,
      delivered: true,
      local: true,
      channel,
      payload: formatted.payload
    };
  }

  if (channel === 'in_app') {
    if (!input.targetMemberId && !input.target_member_id) {
      return { success: false, delivered: false, error: 'target_member_required' };
    }

    const payload = formatted.payload || {};
    const title = payload.title || input.title || 'Secret Intelligence';
    const body = payload.body || formatted.payload?.body || input.body || 'Secret Intelligence update.';

    const saved = await notifications.dispatch({
      targetMemberId: input.targetMemberId || input.target_member_id,
      title,
      body,
      notificationType: input.notificationType || 'secret_delivery_router',
      metadata: payload.metadata || payload
    });

    return { success: true, delivered: true, channel, notification: saved };
  }

  return {
    success: false,
    delivered: false,
    channel,
    recipient,
    error: 'adapter_not_configured',
    payloadPreview:
      typeof formatted.payload === 'string'
        ? formatted.payload.slice(0, 300)
        : compact(formatted.payload)
  };
}

async function sendToChannel(input = {}) {
  const channel = normalize(input.channel || 'dashboard');
  const command = input.command || await secretExecutive.executiveCommandCenter(input);
  const formatted = input.formatted || secretExecutive.formatForChannel(command, channel);
  const recipient = resolveRecipient(input, channel);

  const validation = validateDelivery({
    ...input,
    channel,
    recipient
  });

  if (!validation.valid) {
    const skipped = recordDelivery({
      commandId: command.id,
      channel,
      status: 'skipped',
      recipient,
      reason: validation.reason,
      formatted
    });

    return { success: false, skipped: true, validation, record: skipped };
  }

  const adapter = adapters.get(channel);
  let result;

  try {
    if (adapter?.enabled && adapter.send) {
      if (adapter.validate) {
        const adapterValidation = await adapter.validate({ ...input, command, formatted, recipient });
        if (adapterValidation?.valid === false) {
          result = { success: false, delivered: false, error: adapterValidation.reason || 'adapter_validation_failed' };
        } else {
          result = await adapter.send({ ...input, command, formatted, recipient });
        }
      } else {
        result = await adapter.send({ ...input, command, formatted, recipient });
      }
    } else {
      result = await defaultSend(formatted, { ...input, recipient });
    }
  } catch (error) {
    result = { success: false, delivered: false, error: error.message };
  }

  const status =
    result?.delivered === true || result?.success === true
      ? 'delivered'
      : result?.error === 'adapter_not_configured'
        ? 'unsupported'
        : 'failed';

  const record = recordDelivery({
    commandId: command.id,
    channel,
    status,
    recipient,
    result: compact(result),
    formatted: compact(formatted)
  });

  secretMonitoring.publishEvent({
    type: `secret.delivery.${status}`,
    category: 'notification',
    level: status === 'delivered' ? 'notice' : status === 'unsupported' ? 'warning' : 'error',
    message: `Delivery ${status} on ${channel}.`,
    metadata: {
      commandId: command.id,
      channel,
      recipient,
      status
    }
  });

  audit.recordSecurityEvent({
    entityType: 'secret_delivery',
    entityId: record.id,
    action: `secret.delivery.${status}`,
    summary: `Secret delivery ${status} on ${channel}.`,
    metadata: {
      commandId: command.id,
      channel,
      recipient,
      status
    }
  }).catch(() => null);

  return {
    success: status === 'delivered',
    status,
    channel,
    recipient,
    record,
    result
  };
}

async function routeCommand(input = {}) {
  const command = input.command || await secretExecutive.executiveCommandCenter(input);
  const channels = input.channels || input.deliveryChannels || ['dashboard'];
  const results = [];

  for (const channel of channels) {
    results.push(await sendToChannel({
      ...input,
      command,
      channel
    }));
  }

  const routed = {
    generatedAt: now(),
    commandId: command.id,
    total: results.length,
    delivered: results.filter(r => r.success).length,
    failed: results.filter(r => !r.success && !r.skipped).length,
    skipped: results.filter(r => r.skipped).length,
    results
  };

  secretMemory.remember({
    ...input,
    type: 'delivery_routing',
    topic: 'secret_delivery_router',
    importance: routed.failed ? 80 : 55,
    content: `Executive command routed to ${routed.total} channel(s): ${routed.delivered} delivered.`,
    metadata: {
      commandId: command.id,
      total: routed.total,
      delivered: routed.delivered,
      failed: routed.failed,
      skipped: routed.skipped
    }
  });

  return routed;
}

async function routeExecutiveBrief(input = {}) {
  const command = await secretExecutive.executiveCommandCenter({
    ...input,
    level: 'brief'
  });

  return routeCommand({
    ...input,
    command,
    channels: input.channels || input.deliveryChannels || ['dashboard', 'api']
  });
}

async function routeCriticalCommand(input = {}) {
  const command = await secretExecutive.executiveCommandCenter({
    ...input,
    level: 'critical'
  });

  const channels = input.channels || input.deliveryChannels || ['dashboard', 'api', 'in_app'];

  return routeCommand({
    ...input,
    command,
    channels
  });
}

function deliveryDashboard(input = {}) {
  return {
    generatedAt: now(),
    title: 'Secret Intelligence Delivery Router Dashboard',
    summary: deliverySummary(input),
    recent: listDeliveries({ limit: input.limit || 20 })
  };
}

function installDefaultAdapters() {
  registerAdapter('dashboard', {
    mode: 'local',
    enabled: true,
    send: async ({ formatted }) => ({
      success: true,
      delivered: true,
      local: true,
      payload: formatted.payload
    })
  });

  registerAdapter('api', {
    mode: 'local',
    enabled: true,
    send: async ({ formatted }) => ({
      success: true,
      delivered: true,
      local: true,
      payload: formatted.payload
    })
  });

  registerAdapter('in_app', {
    mode: 'notificationEngine',
    enabled: true,
    send: async ({ formatted, targetMemberId, target_member_id }) => {
      const target = targetMemberId || target_member_id;
      if (!target) return { success: false, delivered: false, error: 'target_member_required' };

      const payload = formatted.payload || {};

      const saved = await notifications.dispatch({
        targetMemberId: target,
        title: payload.title || 'Secret Intelligence',
        body: payload.body || 'Secret Intelligence command update.',
        notificationType: 'secret_delivery_router',
        metadata: payload.metadata || payload
      });

      return { success: true, delivered: true, notification: saved };
    }
  });

  return listAdapters();
}

installDefaultAdapters();

module.exports = {
  engine: 'secretIntelligenceDeliveryRouterEngine',
  version: '1.0.0',
  initialized: true,

  CHANNELS,
  DELIVERY_STATUS,

  registerAdapter,
  unregisterAdapter,
  listAdapters,
  resolveRecipient,
  validateDelivery,

  sendToChannel,
  routeCommand,
  routeExecutiveBrief,
  routeCriticalCommand,

  recordDelivery,
  listDeliveries,
  deliverySummary,
  deliveryDashboard,
  installDefaultAdapters
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()

if "secretDelivery:" not in s:
    s = s.replace(
        "  secretExecutive: require('./secretIntelligenceExecutiveCommandEngine')",
        "  secretExecutive: require('./secretIntelligenceExecutiveCommandEngine'),\n  secretDelivery: require('./secretIntelligenceDeliveryRouterEngine')"
    )

p.write_text(s)
PY

node -c src/services/taiCore/secretIntelligenceDeliveryRouterEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-W12 installed successfully."
