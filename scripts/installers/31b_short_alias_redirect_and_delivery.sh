#!/usr/bin/env bash
set -euo pipefail

echo "🔗 31B_short_alias_redirect_and_delivery"

mkdir -p backups
cp src/services/qrEngine/qrRegistry.js "backups/qrRegistry.before-alias-export.$(date +%Y%m%d_%H%M%S).js"
cp src/routes/qrRedirect.js "backups/qrRedirect.before-alias-route.$(date +%Y%m%d_%H%M%S).js"
cp src/services/qrPlatform/qrWizard.js "backups/qrWizard.before-short-link-delivery.$(date +%Y%m%d_%H%M%S).js"

python3 <<'PY'
from pathlib import Path

p = Path("src/services/qrEngine/qrRegistry.js")
s = p.read_text()

if "getQRCodeByCodeOrAlias" not in s.split("module.exports = {")[-1]:
    s = s.replace(
"""  resolveQRCode,
  getQRCodeByCode,
""",
"""  resolveQRCode,
  getQRCodeByCode,
  getQRCodeByCodeOrAlias,
""",
    )

p.write_text(s)
print("✅ exported getQRCodeByCodeOrAlias")
PY

python3 <<'PY'
from pathlib import Path

p = Path("src/routes/qrRedirect.js")
s = p.read_text()

s = s.replace(
"const { resolveQRCode, getQRCodeByCode } = require('../services/qrEngine/qrRegistry');",
"const { resolveQRCode, getQRCodeByCodeOrAlias } = require('../services/qrEngine/qrRegistry');"
)

s = s.replace(
"      const qr = await getQRCodeByCode(code);",
"      const qr = await getQRCodeByCodeOrAlias(code);"
)

p.write_text(s)
print("✅ qrRedirect now accepts short alias")
PY

python3 <<'PY'
from pathlib import Path

p = Path("src/services/qrPlatform/qrWizard.js")
s = p.read_text()

old = """          `Expires: ${result.expiresAt || 'Permanent'}`,
          '',
          '📷 Your QR PNG has been sent above.'
"""

new = """          `Expires: ${result.expiresAt || 'Permanent'}`,
          '',
          result.shortUrl ? `Alternative link: ${result.shortUrl}` : null,
          '',
          '📷 Your QR PNG has been sent above.'
"""

if old not in s:
    raise SystemExit("QR image caption insertion point not found")

s = s.replace(old, new, 1)

# Remove null lines from caption array safely
s = s.replace("        ].join('\\n'));", "        ].filter(Boolean).join('\\n'));", 1)

p.write_text(s)
print("✅ QR delivery caption now includes short link")
PY

node -c src/services/qrEngine/qrRegistry.js
node -c src/routes/qrRedirect.js
node -c src/services/qrPlatform/qrWizard.js

echo "✅ Module 31B passed."
