#!/usr/bin/env bash
set -euo pipefail

echo "💬 30_smart_whatsapp_prefilled_message"

mkdir -p backups
cp src/services/qrEngine/qrGenerator.js \
  "backups/qrGenerator.before-whatsapp-prefill.$(date +%Y%m%d_%H%M%S).js"
cp src/services/qrPlatform/qrWizard.js \
  "backups/qrWizard.before-whatsapp-prefill.$(date +%Y%m%d_%H%M%S).js"

python3 <<'PY'
from pathlib import Path

p = Path("src/services/qrEngine/qrGenerator.js")
s = p.read_text()

old = """function createWhatsAppLink({ phone, message = '', defaultCountryCode = '234' }) {
  const n = normalizePhone(phone, defaultCountryCode);
  if (!n) throw new Error('Invalid WhatsApp number');
  return `https://wa.me/${n}${message ? `?text=${encodeURIComponent(message)}` : ''}`;
}
"""

new = """function createWhatsAppLink({ phone, message = '', prefilledMessage = '', callToAction = '', title = '', campaignName = '', code = '', defaultCountryCode = '234' }) {
  const n = normalizePhone(phone, defaultCountryCode);
  if (!n) throw new Error('Invalid WhatsApp number');

  const text =
    prefilledMessage ||
    message ||
    callToAction ||
    (title ? `Hello, I scanned your QR code: ${title}. I would like to know more.` : '') ||
    (campaignName ? `Hello, I scanned your QR code for ${campaignName}. I would like to know more.` : '') ||
    (code ? `Hello, I scanned your QR code ${code}. I would like to know more.` : '');

  return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}
"""

if old not in s:
    raise SystemExit("createWhatsAppLink block not found")

s = s.replace(old, new, 1)
p.write_text(s)
print("✅ WhatsApp links now support smart prefilled messages")
PY

python3 <<'PY'
from pathlib import Path

p = Path("src/services/qrPlatform/qrWizard.js")
s = p.read_text()

# Ensure payload carries prefilledMessage if missing.
needle = """  if (payload.type === 'whatsapp' || payload.type === 'phone') payload.phone = normalizedPhone;
"""
replacement = """  if (payload.type === 'whatsapp' || payload.type === 'phone') payload.phone = normalizedPhone;

  if (payload.type === 'whatsapp' && !payload.prefilledMessage) {
    payload.prefilledMessage =
      payload.callToAction ||
      payload.metadata?.callToAction ||
      (payload.title ? `Hello, I scanned your QR code: ${payload.title}. I would like to know more.` : '');
  }
"""

if needle not in s:
    raise SystemExit("wizard phone payload insertion point not found")

if "payload.prefilledMessage =" not in s:
    s = s.replace(needle, replacement, 1)

p.write_text(s)
print("✅ QR Wizard now stores default WhatsApp prefilled message")
PY

node -c src/services/qrEngine/qrGenerator.js
node -c src/services/qrPlatform/qrWizard.js

node - <<'NODE'
const { createWhatsAppLink, buildQrPayload } = require('./src/services/qrEngine/qrGenerator');

console.log(createWhatsAppLink({
  phone: '+2348023862081',
  callToAction: 'connect test july 2|11:15am'
}));

console.log(buildQrPayload({
  type: 'whatsapp',
  phone: '+2348023862081',
  prefilledMessage: 'Hello, I scanned your QR and I am interested.'
}));
NODE

echo "✅ Module 30 passed."
