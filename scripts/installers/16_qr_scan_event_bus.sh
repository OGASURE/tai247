#!/usr/bin/env bash
set -euo pipefail

echo "🧩 16_qr_scan_event_bus"

mkdir -p backups
cp src/services/qrEngine/qrRegistry.js "backups/qrRegistry.before-scan-event-bus.$(date +%Y%m%d_%H%M%S).js"

mkdir -p src/services/qrEngine/events

cat > src/services/qrEngine/events/scanEventBus.js <<'EOF'
const logger = require('../../../utils/logger');

const subscribers = new Map();

function subscribeScanEvent(name, handler) {
  if (!name || typeof handler !== 'function') {
    throw new Error('Scan event subscriber requires name and handler');
  }

  subscribers.set(name, handler);
  logger.info({ subscriber: name }, 'QR scan subscriber registered');
}

function getScanSubscribers() {
  return Array.from(subscribers.keys());
}

async function dispatchScanEvent(event = {}) {
  const results = [];

  for (const [name, handler] of subscribers.entries()) {
    try {
      const result = await Promise.resolve(handler(event));
      results.push({ name, success: true, result });
    } catch (error) {
      logger.error({ subscriber: name, code: event?.qr?.code, error: error.message }, 'QR scan subscriber failed');
      results.push({ name, success: false, error: error.message });
    }
  }

  return results;
}

module.exports = {
  subscribeScanEvent,
  dispatchScanEvent,
  getScanSubscribers
};
EOF

cat > src/services/qrEngine/events/index.js <<'EOF'
const {
  subscribeScanEvent,
  dispatchScanEvent,
  getScanSubscribers
} = require('./scanEventBus');

module.exports = {
  subscribeScanEvent,
  dispatchScanEvent,
  getScanSubscribers
};
EOF

python3 <<'PY'
from pathlib import Path

p = Path("src/services/qrEngine/qrRegistry.js")
s = p.read_text()

if "const { dispatchScanEvent } = require('./events');" not in s:
    s = s.replace(
        "} = require('./qrGenerator');",
        "} = require('./qrGenerator');\nconst { dispatchScanEvent } = require('./events');",
        1
    )

old = """  await recordQRScan({
    qrCodeId: qr.id,
    code: qr.code,
    userAgent: req?.headers?.['user-agent'] || null,
    ipHash: ipHash(req?.ip || req?.connection?.remoteAddress || ''),
    referer: req?.headers?.referer || null,
    channel: req?.query?.ch || qr.metadata?.channel || null,
    metadata: {
      query: req?.query || {}
    }
  }).catch(() => null);
"""

new = """  const scanInput = {
    qrCodeId: qr.id,
    code: qr.code,
    userAgent: req?.headers?.['user-agent'] || null,
    ipHash: ipHash(req?.ip || req?.connection?.remoteAddress || ''),
    referer: req?.headers?.referer || null,
    channel: req?.query?.ch || qr.metadata?.channel || null,
    metadata: {
      query: req?.query || {}
    }
  };

  await recordQRScan(scanInput).catch(() => null);

  dispatchScanEvent({
    type: 'qr.scan',
    timestamp: new Date().toISOString(),
    qr,
    scan: scanInput,
    request: {
      method: req?.method || null,
      path: req?.originalUrl || req?.url || null,
      userAgent: scanInput.userAgent,
      referer: scanInput.referer,
      channel: scanInput.channel
    }
  }).catch(() => null);
"""

if old not in s:
    raise SystemExit("exact recordQRScan block not found")

p.write_text(s.replace(old, new, 1))
print("✅ qrRegistry wired to scan event bus")
PY

node -c src/services/qrEngine/events/scanEventBus.js
node -c src/services/qrEngine/events/index.js
node -c src/services/qrEngine/qrRegistry.js

node - <<'NODE'
const { subscribeScanEvent, dispatchScanEvent, getScanSubscribers } = require('./src/services/qrEngine/events');

subscribeScanEvent('test', async (event) => {
  if (event.type !== 'qr.scan') throw new Error('bad event type');
  return true;
});

(async () => {
  const result = await dispatchScanEvent({
    type: 'qr.scan',
    qr: { code: 'QR-TEST' },
    scan: {}
  });

  console.log({ subscribers: getScanSubscribers(), result });
})();
NODE

echo "✅ Module 16 passed."
