#!/usr/bin/env bash
set -euo pipefail

echo "🚀 Installing TAI QR Platform v1..."

cd "$(dirname "$0")/.."

for installer in scripts/installers/*.sh; do
  echo ""
  echo "▶ Running $installer"
  bash "$installer"
done

echo ""
echo "🧪 Running QR Platform certification..."
bash scripts/test_qr_platform_v1.sh

echo ""
echo "✅ QR Platform v1 install pipeline completed."
git diff --stat
git status --short
