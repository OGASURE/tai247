#!/usr/bin/env bash
set -euo pipefail

echo "📍 29_safe_location_presentation"

mkdir -p backups
cp src/services/qrPlatform/qrSdk.js \
  "backups/qrSdk.before-safe-location.$(date +%Y%m%d_%H%M%S).js"

python3 <<'PY'
from pathlib import Path

p = Path("src/services/qrPlatform/qrSdk.js")
s = p.read_text()

if "growth_events" not in s:
    s = s.replace(
        "const { supabase } = require('../../config/database');",
        "const { supabase } = require('../../config/database');"
    )

insert = r"""
async function growthLocationSummary(code) {
  const { data, error } = await supabase
    .from('growth_events')
    .select('country,region,city,location_accuracy,geo_provider')
    .eq('qr_code', code)
    .order('created_at', { ascending: false })
    .limit(500);

  if (error || !data?.length) {
    return {
      countries: {},
      regions: {},
      cities: {},
      accuracy: null,
      provider: null
    };
  }

  const count = (field) => data.reduce((acc, row) => {
    const key = row[field];
    if (key) acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});

  return {
    countries: count('country'),
    regions: count('region'),
    cities: count('city'),
    accuracy: data.find(r => r.location_accuracy)?.location_accuracy || 'ip_approx',
    provider: data.find(r => r.geo_provider)?.geo_provider || null
  };
}
"""

if "async function growthLocationSummary" not in s:
    marker = "function topEntries"
    pos = s.find(marker)
    if pos == -1:
        raise SystemExit("topEntries marker not found")
    s = s[:pos] + insert + "\n" + s[pos:]

# Add location summary into stats object
old = """  return {
    code: qr.code,
"""
new = """  const locationSummary = await growthLocationSummary(qr.code);

  return {
    code: qr.code,
"""
if old not in s:
    raise SystemExit("stats return block not found")
s = s.replace(old, new, 1)

old2 = """    topReferrers: topEntries(countBy(enriched, s => s.referer)),
    recentScans: enriched.slice(0, 10)
  };
"""
new2 = """    topReferrers: topEntries(countBy(enriched, s => s.referer)),
    locationSummary,
    recentScans: enriched.slice(0, 10)
  };
"""
if old2 not in s:
    raise SystemExit("stats tail block not found")
s = s.replace(old2, new2, 1)

p.write_text(s)
print("✅ qrSdk now includes safe location summary")
PY

node -c src/services/qrPlatform/qrSdk.js

node - <<'NODE'
const QR = require('./src/services/qrPlatform');

(async () => {
  const stats = await QR.stats({ code: 'QR-5E2D2F3B', user: null });
  console.log(JSON.stringify(stats.locationSummary, null, 2));
})();
NODE

echo "✅ Module 29 passed."
