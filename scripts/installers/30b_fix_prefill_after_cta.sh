#!/usr/bin/env bash
set -euo pipefail

echo "💬 30B_fix_prefill_after_cta"

mkdir -p backups
cp src/services/qrPlatform/qrWizard.js \
  "backups/qrWizard.before-prefill-after-cta.$(date +%Y%m%d_%H%M%S).js"

python3 <<'PY'
from pathlib import Path

p = Path("src/services/qrPlatform/qrWizard.js")
s = p.read_text()

old = """    payload.dynamic = true;
    payload.metadata = buildMetadata(payload);

    let result;
"""

new = """    payload.dynamic = true;

    if (payload.type === 'whatsapp') {
      payload.prefilledMessage =
        payload.prefilledMessage ||
        payload.callToAction ||
        payload.metadata?.callToAction ||
        (payload.title ? `Hello, I scanned your QR code: ${payload.title}. I would like to know more.` : '');
    }

    payload.metadata = buildMetadata(payload);

    let result;
"""

if old not in s:
    raise SystemExit("DONE creation insertion point not found")

s = s.replace(old, new, 1)
p.write_text(s)
print("✅ prefilledMessage now finalized after CTA")
PY

node -c src/services/qrPlatform/qrWizard.js

echo "✅ Module 30B passed."
