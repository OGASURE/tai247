#!/usr/bin/env bash
set -euo pipefail

echo "✨ 13_qr_power_pack_polish"

cp src/services/qrPlatform/qrWizard.js "backups/qrWizard.before-pack-polish.$(date +%Y%m%d_%H%M%S).js"
cp src/services/qrPlatform/powerInYourQrGenerator.js "backups/powerInYourQrGenerator.before-polish.$(date +%Y%m%d_%H%M%S).js"

python3 <<'PY'
from pathlib import Path

# Keep QR Studio menu state after successful QR creation
p = Path("src/services/qrPlatform/qrWizard.js")
s = p.read_text()

s = s.replace(
"const { QR_STATE } = require('./constants');",
"const { QR_STATE, QR_MENU_STATE } = require('./constants');"
)

s = s.replace(
"      await deleteUserState(from);",
"      await setUserState(from, QR_MENU_STATE, {}, 900);",
1
)

s = s.replace(
"'Send QR to create or manage more.'",
"'You are still inside QR Studio.\\n\\n1. Create QR\\n2. My QR Codes\\n3. Download QR\\n4. Edit QR\\n5. QR Stats\\n6. TAI Workspace\\n7. Exit QR Studio'"
)

p.write_text(s)

# Remaining wording cleanup
for file in [
  "src/services/onboardingGiftService.js",
  "src/services/businessRecordGuard.js",
  "src/core/conversationRouter.js",
  "src/services/identityEngine/myBizRouter.js"
]:
    p = Path(file)
    if not p.exists(): continue
    s = p.read_text()
    s = s.replace("open the main menu", "open TAI Workspace")
    s = s.replace("return to the main menu", "return to TAI Workspace")
    s = s.replace("for the main menu", "for TAI Workspace")
    s = s.replace("the main menu", "TAI Workspace")
    p.write_text(s)
PY

cat > src/services/qrPlatform/powerInYourQrGenerator.js <<'EOF'
const React = require('react');
const { pdf, Document, Page, Text, View, StyleSheet } = require('@react-pdf/renderer');
const { saveArtifact } = require('../artifactService');

const styles = StyleSheet.create({
  page: { padding: 32, fontSize: 11, fontFamily: 'Helvetica', backgroundColor: '#f8fafc', color: '#0f172a' },
  cover: { backgroundColor: '#07111f', color: '#ffffff' },
  hero: { padding: 30, borderRadius: 22, backgroundColor: '#0f766e', color: '#ffffff' },
  title: { fontSize: 38, fontWeight: 900, marginBottom: 10 },
  subtitle: { fontSize: 15, color: '#ccfbf1', marginBottom: 22 },
  badge: { padding: 8, borderRadius: 10, backgroundColor: '#f59e0b', color: '#111827', marginTop: 12 },
  h1: { fontSize: 24, fontWeight: 900, marginBottom: 14 },
  h2: { fontSize: 16, fontWeight: 800, marginTop: 12, marginBottom: 8 },
  text: { lineHeight: 1.45, marginBottom: 7 },
  box: { padding: 14, borderRadius: 14, backgroundColor: '#ffffff', marginBottom: 12, border: '1 solid #dbeafe' },
  darkBox: { padding: 16, borderRadius: 14, backgroundColor: '#0f172a', color: '#ffffff', marginBottom: 12 },
  goldBox: { padding: 14, borderRadius: 14, backgroundColor: '#fffbeb', border: '1 solid #fbbf24', marginBottom: 12 },
  row: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  col: { flexGrow: 1, flexBasis: 0 },
  pill: { padding: 8, borderRadius: 12, backgroundColor: '#ecfeff', border: '1 solid #99f6e4', marginRight: 6, marginBottom: 6 },
  footer: { position: 'absolute', bottom: 18, left: 32, right: 32, fontSize: 9, color: '#64748b' }
});

function P(text, key) {
  return React.createElement(Text, { key, style: styles.text }, text);
}

function Line({ label, value }) {
  return React.createElement(Text, { style: styles.text }, `${label}: ${value || '-'}`);
}

function PageWrap({ children }) {
  return React.createElement(Page, { size: 'A4', style: styles.page }, [
    children,
    React.createElement(Text, { key: 'f', style: styles.footer }, 'TAI QR Studio · Power In Your QR · v1')
  ]);
}

function PowerGuide({ qr = {}, payload = {}, result = {} }) {
  const code = result.code || qr.code || 'QR';
  const purpose = payload.purpose || qr.metadata?.purpose || 'Business QR';
  const destination = payload.destination || qr.destination_url || result.destinationUrl || '-';
  const campaign = payload.campaignName || qr.metadata?.campaignName || '-';
  const tracking = payload.trackingEnabled !== false ? 'Enabled' : 'Disabled';
  const alerts = payload.alertChannel || payload.alertChannels?.join(', ') || 'None';

  return React.createElement(Document, null, [
    React.createElement(Page, { key: 'cover', size: 'A4', style: [styles.page, styles.cover] },
      React.createElement(View, { style: styles.hero }, [
        React.createElement(Text, { key: 't', style: styles.title }, 'POWER IN YOUR QR'),
        React.createElement(Text, { key: 's', style: styles.subtitle }, 'Your QR is not just an image. It is a smart business doorway.'),
        React.createElement(Text, { key: 'c', style: styles.text }, `QR Code: ${code}`),
        React.createElement(Text, { key: 'p', style: styles.text }, 'Created with TAI QR Studio'),
        React.createElement(Text, { key: 'b', style: styles.badge }, 'Scan • Track • Promote • Protect • Grow')
      ])
    ),

    React.createElement(PageWrap, { key: 'summary' },
      React.createElement(View, null, [
        React.createElement(Text, { key: 'h', style: styles.h1 }, 'Your QR Summary'),
        React.createElement(View, { key: 'b', style: styles.box }, [
          React.createElement(Line, { key: 'code', label: 'Code', value: code }),
          React.createElement(Line, { key: 'purpose', label: 'Purpose', value: purpose }),
          React.createElement(Line, { key: 'dest', label: 'Destination', value: destination }),
          React.createElement(Line, { key: 'camp', label: 'Campaign', value: campaign }),
          React.createElement(Line, { key: 'track', label: 'Tracking', value: tracking }),
          React.createElement(Line, { key: 'alerts', label: 'Alerts', value: alerts })
        ]),
        React.createElement(View, { key: 'gold', style: styles.goldBox }, [
          P('Keep this guide. It shows practical ways to turn your QR into marketing, sales tracking, customer support, security access and business growth.', 'g1')
        ])
      ])
    ),

    React.createElement(PageWrap, { key: 'ideas' },
      React.createElement(View, null, [
        React.createElement(Text, { key: 'h', style: styles.h1 }, 'Where To Place Your QR'),
        React.createElement(View, { key: 'r1', style: styles.row }, [
          React.createElement(View, { key: 'a', style: [styles.box, styles.col] }, [P('Shop glass', '1'), P('Counter desk', '2'), P('Flyer / poster', '3')]),
          React.createElement(View, { key: 'b', style: [styles.box, styles.col] }, [P('Product label', '4'), P('Receipt', '5'), P('Business card', '6')])
        ]),
        React.createElement(View, { key: 'r2', style: styles.row }, [
          React.createElement(View, { key: 'c', style: [styles.box, styles.col] }, [P('Event entrance', '7'), P('Vehicle sticker', '8'), P('Packaging', '9')]),
          React.createElement(View, { key: 'd', style: [styles.box, styles.col] }, [P('Social media', '10'), P('Office door', '11'), P('Menu board', '12')])
        ])
      ])
    ),

    React.createElement(PageWrap, { key: 'growth' },
      React.createElement(View, null, [
        React.createElement(Text, { key: 'h', style: styles.h1 }, 'What Your QR Can Become'),
        React.createElement(View, { key: 'b', style: styles.darkBox }, [
          P('Sales Tracking: know which flyer or shop point brings customers.', '1'),
          P('Affiliate Tracking: reward partners who bring scans and sales.', '2'),
          P('Security Tracking: protect access with password or time-based QR.', '3'),
          P('Geo Tracking: understand where scans are coming from.', '4'),
          P('Campaign Tracking: compare posters, stores, cities and ambassadors.', '5')
        ]),
        React.createElement(Text, { key: 'h2', style: styles.h2 }, 'Upgrade path'),
        P('Custom branding, advanced analytics, partner dashboards, bulk QR, folders, API access and white-label QR can be unlocked as your business grows.', 'up')
      ])
    ),

    React.createElement(PageWrap, { key: 'studios' },
      React.createElement(View, null, [
        React.createElement(Text, { key: 'h', style: styles.h1 }, 'Grow With TAI Workspace'),
        React.createElement(View, { key: 'b', style: styles.box }, [
          P('CV Studio: create career documents and attach a QR.', 'cv'),
          P('Card Studio: create a digital business card with QR.', 'card'),
          P('Design Studio: create flyers, posters, shop stickers and banners.', 'design'),
          P('Business Records: track sales, expenses and reports.', 'records'),
          P('Partner Workspace: start a QR, CV, design or business service powered by TAI.', 'partner')
        ]),
        React.createElement(View, { key: 'gold', style: styles.goldBox }, [
          P('Send TAITAI anytime to open TAI Workspace.', 'cta')
        ])
      ])
    )
  ]);
}

async function generatePowerInYourQrGuide({ qr = {}, payload = {}, result = {} }) {
  let buffer = await pdf(React.createElement(PowerGuide, { qr, payload, result })).toBuffer();

  if (!Buffer.isBuffer(buffer)) {
    buffer = await new Promise((resolve, reject) => {
      const chunks = [];
      buffer.on('data', (chunk) => chunks.push(chunk));
      buffer.on('end', () => resolve(Buffer.concat(chunks)));
      buffer.on('error', reject);
    });
  }

  const artifact = await saveArtifact({
    buffer,
    agent: 'qr',
    type: 'document',
    ext: 'pdf'
  });

  return {
    success: true,
    filename: `Power-In-Your-QR-${result.code || qr.code || 'QR'}.pdf`,
    artifact
  };
}

module.exports = { generatePowerInYourQrGuide };
EOF

node -c src/services/qrPlatform/qrWizard.js
node -c src/services/qrPlatform/powerInYourQrGenerator.js
node -c src/core/conversationRouter.js
node -c src/services/businessRecordGuard.js

echo "✅ Module 13 passed."
