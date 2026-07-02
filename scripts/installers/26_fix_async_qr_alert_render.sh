#!/usr/bin/env bash
set -euo pipefail

echo "🧩 26_fix_async_qr_alert_render"

mkdir -p backups
cp src/services/qrEngine/events/alertSubscriber.js \
  "backups/alertSubscriber.before-async-render-fix.$(date +%Y%m%d_%H%M%S).js"

python3 <<'PY'
from pathlib import Path

p = Path("src/services/qrEngine/events/alertSubscriber.js")
s = p.read_text()

s = s.replace(
  "const message = renderAlert(event, meta);",
  "const message = await renderAlert(event, meta);"
)

if "const message = renderAlert(event, meta);" in s:
    raise SystemExit("async renderAlert await patch failed")

p.write_text(s)
print("✅ alert render is now awaited")
PY

node -c src/services/qrEngine/events/alertSubscriber.js

echo "✅ Module 26 passed."
