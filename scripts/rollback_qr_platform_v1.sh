#!/usr/bin/env bash
set -euo pipefail

LATEST="$(cat .qr_platform_v1_last_backup 2>/dev/null || true)"

if [ -z "$LATEST" ] || [ ! -d "$LATEST" ]; then
  LATEST="$(ls -dt backups/qr-platform-v1-* 2>/dev/null | head -1 || true)"
fi

if [ -z "$LATEST" ] || [ ! -d "$LATEST" ]; then
  echo "❌ No QR Platform backup found."
  exit 1
fi

echo "↩️ Rolling back QR Platform using: $LATEST"

cp "$LATEST/server.js" src/server.js
cp "$LATEST/conversationRouter.js" src/core/conversationRouter.js

if [ -f "$LATEST/gitignore" ]; then
  cp "$LATEST/gitignore" .gitignore
fi

rm -rf src/services/qrPlatform
rm -f src/routes/qrApi.js
rm -f docs/QR_PLATFORM.md

echo "✅ Rollback complete."
