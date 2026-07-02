#!/usr/bin/env bash
set -euo pipefail

echo "📍 29D_qr_stats_location_exact_patch"

mkdir -p backups
cp src/services/qrPlatform/qrProductRouter.js \
  "backups/qrProductRouter.before-location-exact.$(date +%Y%m%d_%H%M%S).js"

python3 <<'PY'
from pathlib import Path

p = Path("src/services/qrPlatform/qrProductRouter.js")
s = p.read_text()

helper = """
function formatLocationSummary(location = {}) {
  if (!location || !Object.keys(location.countries || {}).length) {
    return ['Location', 'No location intelligence yet.'].join('\\n');
  }

  const accuracy =
    location.accuracy === 'ip_approx_reverse' || location.accuracy === 'ip_approx'
      ? 'Approximate IP location'
      : (location.accuracy || 'Approximate');

  return [
    'Location',
    `Countries: ${fmt(location.countries)}`,
    `Regions: ${fmt(location.regions)}`,
    `Cities: ${fmt(location.cities)}`,
    `Accuracy: ${accuracy}`
  ].join('\\n');
}

"""

if "function formatLocationSummary" not in s:
    s = s.replace("function formatRichStats(s) {", helper + "function formatRichStats(s) {", 1)

old = """    `Referrers: ${fmt(s.byReferrer)}`,
    '',
    'Daily timeline',
"""

new = """    `Referrers: ${fmt(s.byReferrer)}`,
    '',
    formatLocationSummary(s.locationSummary),
    '',
    'Daily timeline',
"""

if "formatLocationSummary(s.locationSummary)" not in s:
    if old not in s:
        raise SystemExit("Exact insertion point not found")
    s = s.replace(old, new, 1)

p.write_text(s)
print("✅ location inserted into exact QR stats formatter")
PY

node -c src/services/qrPlatform/qrProductRouter.js

grep -n "formatLocationSummary\|Location\|Daily timeline" -A8 -B8 \
src/services/qrPlatform/qrProductRouter.js

echo "✅ Module 29D passed."
