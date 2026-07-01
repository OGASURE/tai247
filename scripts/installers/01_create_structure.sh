#!/usr/bin/env bash
set -euo pipefail

echo "📁 01_create_structure"

TS="$(date +%Y%m%d_%H%M%S)"
BACKUP_DIR="backups/qr-platform-v1-$TS"

if [ ! -f "src/server.js" ]; then
  echo "❌ Run from project root ~/tai247"
  exit 1
fi

mkdir -p "$BACKUP_DIR"
mkdir -p scripts/installers docs src/services/qrPlatform src/routes public/qrcodes

cp src/server.js "$BACKUP_DIR/server.js"
cp src/core/conversationRouter.js "$BACKUP_DIR/conversationRouter.js"
cp .gitignore "$BACKUP_DIR/gitignore" 2>/dev/null || true

echo "$BACKUP_DIR" > .qr_platform_v1_last_backup

echo "✅ Structure ready"
echo "Backup: $BACKUP_DIR"
