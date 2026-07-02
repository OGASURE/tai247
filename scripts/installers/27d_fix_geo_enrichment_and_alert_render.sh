#!/usr/bin/env bash
set -euo pipefail

echo "🌍 27D_fix_geo_enrichment_and_alert_render"

mkdir -p backups
cp src/services/growthIntelligence/growthEventService.js "backups/growthEventService.before-geo-fix.$(date +%Y%m%d_%H%M%S).js"
cp src/services/qrEngine/events/alertSubscriber.js "backups/alertSubscriber.before-render-fix.$(date +%Y%m%d_%H%M%S).js"

python3 <<'PY'
from pathlib import Path

p = Path("src/services/growthIntelligence/growthEventService.js")
s = p.read_text()

old = """  const query = scan.metadata?.query || {};

  const occurredAt = event.timestamp || new Date().toISOString();
"""

new = """  const query = scan.metadata?.query || {};

  const geo = await enrichGeoFromIp({
    ip: scan.ipAddress,
    ipHash: scan.ipHash,
    settings: settings.geo || {}
  });

  if (geo) {
    scan.metadata = {
      ...(scan.metadata || {}),
      geo
    };
  }

  const occurredAt = event.timestamp || new Date().toISOString();
"""

if old not in s:
    raise SystemExit("geo insertion point not found")

s = s.replace(old, new, 1)

s = s.replace(
"      timezone: enrichment.timezone,",
"""      timezone: enrichment.timezone,
      latitude: geo?.latitude || null,
      longitude: geo?.longitude || null,
      isp: geo?.isp || null,
      org: geo?.org || null,
      geo_provider: geo?.provider || null,"""
)

s = s.replace(
"        enrichment,",
"""        enrichment,
        geoProvider: geo?.provider || null,"""
)

p.write_text(s)
print("✅ geo enrichment inserted into growthEventService")
PY

python3 <<'PY'
from pathlib import Path

p = Path("src/services/qrEngine/events/alertSubscriber.js")
s = p.read_text()

# Fix leftover template references if any
s = s.replace("detectDevice(ua)", "enrichment.device")
s = s.replace("detectOS(ua)", "enrichment.os")
s = s.replace("detectBrowser(ua)", "enrichment.browser")

# Ensure renderAlert is awaited
s = s.replace("const message = renderAlert(event, meta);", "const message = await renderAlert(event, meta);")

p.write_text(s)
print("✅ alert subscriber render references fixed")
PY

node -c src/services/growthIntelligence/growthEventService.js
node -c src/services/qrEngine/events/alertSubscriber.js

echo "✅ Module 27D passed."
