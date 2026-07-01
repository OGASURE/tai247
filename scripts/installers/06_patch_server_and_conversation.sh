#!/usr/bin/env bash
set -euo pipefail

echo "🧩 06_patch_server_and_conversation"

python3 <<'PY'
from pathlib import Path
import re

# ---------- server.js ----------
server = Path("src/server.js")
s = server.read_text()

if "const qrApiRoutes = require('./routes/qrApi');" not in s:
    s = s.replace(
        "const qrRedirectRoutes = require('./routes/qrRedirect');",
        "const qrRedirectRoutes = require('./routes/qrRedirect');\nconst qrApiRoutes = require('./routes/qrApi');"
    )

if "app.use('/api/v1/qr', qrApiRoutes);" not in s:
    s = s.replace(
        "app.use('/q', qrRedirectRoutes);",
        "app.use('/q', qrRedirectRoutes);\napp.use('/api/v1/qr', qrApiRoutes);"
    )

server.write_text(s)

# ---------- conversationRouter.js ----------
p = Path("src/core/conversationRouter.js")
s = p.read_text()

if "const { handleQrProductRouter } = require('../services/qrPlatform/qrProductRouter');" not in s:
    s = s.replace(
        "const { handleMyBizRouter } = require('../services/identityEngine/myBizRouter');",
        "const { handleMyBizRouter } = require('../services/identityEngine/myBizRouter');\nconst { handleQrProductRouter } = require('../services/qrPlatform/qrProductRouter');"
    )

# Remove any existing QR Platform block wherever previous installers placed it.
qr_block_re = re.compile(
    r"\n\s*// QR Platform must beat MyBiz, ledger and LLM\.\n"
    r"\s*const qrProduct = await handleQrProductRouter\(\{ user, from, message \}\);\n"
    r"\s*if \(qrProduct\?\.handled\) \{\n"
    r"\s*if \(qrProduct\.message\) \{\n"
    r"\s*await safeSendMessage\(from, qrProduct\.message, 'qr_product_router'\);\n"
    r"\s*\}\n"
    r"\s*return \{ success: true, qrProduct \};\n"
    r"\s*\}\n",
    re.MULTILINE
)
s = qr_block_re.sub("\n", s)

qr_block = """
      // QR Platform must beat MyBiz, ledger and LLM.
      const qrProduct = await handleQrProductRouter({ user, from, message });
      if (qrProduct?.handled) {
        if (qrProduct.message) {
          await safeSendMessage(from, qrProduct.message, 'qr_product_router');
        }
        return { success: true, qrProduct };
      }

"""

anchor = "      // MyBiz journey must beat ledger/LLM.\n"
if anchor not in s:
    raise SystemExit("MyBiz anchor not found in conversationRouter.js")

s = s.replace(anchor, qr_block + anchor, 1)

p.write_text(s)
PY

# Remove duplicate legacy settings file created by early failed installer.
rm -f src/services/qrPlatform/adminSettings.js

node -c src/server.js
node -c src/core/conversationRouter.js

echo "✅ Module 06 passed."
