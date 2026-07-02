#!/usr/bin/env bash
set -euo pipefail

echo "🌍 27C_real_client_ip_for_geo"

mkdir -p backups
cp src/services/qrEngine/qrRegistry.js "backups/qrRegistry.before-real-client-ip.$(date +%Y%m%d_%H%M%S).js"

python3 <<'PY'
from pathlib import Path

p = Path("src/services/qrEngine/qrRegistry.js")
s = p.read_text()

old = """function clientIp(req = {}) {
  const forwarded = String(req?.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
  return forwarded || req?.ip || req?.connection?.remoteAddress || '';
}
"""

new = """function clientIp(req = {}) {
  const h = req?.headers || {};

  const cf = String(h['cf-connecting-ip'] || '').trim();
  if (cf) return cf;

  const real = String(h['x-real-ip'] || '').trim();
  if (real) return real;

  const forwarded = String(h['x-forwarded-for'] || '').split(',')[0].trim();
  if (forwarded) return forwarded;

  return req?.ip || req?.connection?.remoteAddress || '';
}
"""

if old not in s:
    raise SystemExit("clientIp block not found")

s = s.replace(old, new, 1)

# Improve checkpoint log for temporary proof
s = s.replace(
"""  console.log('QR_SCAN_BEFORE_RECORD', {
    code: qr.code,
    channel: scanInput.channel,
    referer: scanInput.referer,
    ua: scanInput.userAgent
  });
""",
"""  console.log('QR_SCAN_BEFORE_RECORD', {
    code: qr.code,
    ipAddress: scanInput.ipAddress,
    ipHash: scanInput.ipHash,
    cfConnectingIp: req?.headers?.['cf-connecting-ip'] || null,
    xForwardedFor: req?.headers?.['x-forwarded-for'] || null,
    xRealIp: req?.headers?.['x-real-ip'] || null,
    channel: scanInput.channel,
    referer: scanInput.referer,
    ua: scanInput.userAgent
  });
"""
)

p.write_text(s)
print("✅ qrRegistry now prioritizes Cloudflare real client IP")
PY

node -c src/services/qrEngine/qrRegistry.js

echo "✅ Module 27C installed."
