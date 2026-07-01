#!/usr/bin/env bash
set -euo pipefail

echo "📦 12_workspace_and_qr_power_pack"

mkdir -p backups

cp src/services/whatsappMenuService.js "backups/whatsappMenuService.before-workspace.$(date +%Y%m%d_%H%M%S).js"
cp src/services/whatsappHomeRouter.js "backups/whatsappHomeRouter.before-workspace.$(date +%Y%m%d_%H%M%S).js"
cp src/services/qrPlatform/qrWizard.js "backups/qrWizard.before-power-pack.$(date +%Y%m%d_%H%M%S).js"

cat > src/services/qrPlatform/powerInYourQrGenerator.js <<'EOF'
const React = require('react');
const { pdf, Document, Page, Text, View, StyleSheet } = require('@react-pdf/renderer');
const { saveArtifact } = require('../artifactService');

const styles = StyleSheet.create({
  page: { padding: 34, fontSize: 11, fontFamily: 'Helvetica', backgroundColor: '#f8fafc', color: '#0f172a' },
  cover: { backgroundColor: '#0f172a', color: '#ffffff' },
  hero: { padding: 28, borderRadius: 18, backgroundColor: '#111827', color: '#ffffff' },
  title: { fontSize: 34, fontWeight: 900, marginBottom: 8 },
  subtitle: { fontSize: 14, color: '#cbd5e1', marginBottom: 18 },
  h1: { fontSize: 22, fontWeight: 800, marginBottom: 12 },
  h2: { fontSize: 16, fontWeight: 800, marginTop: 12, marginBottom: 7 },
  text: { lineHeight: 1.45, marginBottom: 6 },
  box: { padding: 14, borderRadius: 12, backgroundColor: '#ffffff', marginBottom: 12, border: '1 solid #e2e8f0' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { padding: 8, borderRadius: 10, backgroundColor: '#ecfeff', border: '1 solid #99f6e4', marginRight: 6, marginBottom: 6 },
  footer: { position: 'absolute', bottom: 18, left: 34, right: 34, fontSize: 9, color: '#64748b' }
});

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
        React.createElement(Text, { key: 's', style: styles.subtitle }, 'Discover everything your new smart QR can do.'),
        React.createElement(Text, { key: 'c', style: styles.text }, `QR Code: ${code}`),
        React.createElement(Text, { key: 'p', style: styles.text }, `Created with TAI QR Studio.`)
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
        React.createElement(Text, { key: 'h2', style: styles.h2 }, 'What makes this QR powerful?'),
        React.createElement(Text, { key: 'p1', style: styles.text }, 'It is dynamic, analytics-ready, campaign-ready, upgrade-ready and reusable across TAI Studios.')
      ])
    ),

    React.createElement(PageWrap, { key: 'ideas' },
      React.createElement(View, null, [
        React.createElement(Text, { key: 'h', style: styles.h1 }, '10 Ways To Use Your QR'),
        React.createElement(View, { key: 'g', style: styles.grid },
          ['Shop sticker','Business card','Flyer','Product label','Receipt','Invoice','CV','Event pass','Affiliate link','Security access'].map((x) =>
            React.createElement(Text, { key: x, style: styles.pill }, x)
          )
        ),
        React.createElement(Text, { key: 'h2', style: styles.h2 }, 'Placement tips'),
        React.createElement(Text, { key: 'p', style: styles.text }, 'Place your QR where people already look: shop glass, packaging, flyers, receipts, invoices, social media posters, counters and event entrances.')
      ])
    ),

    React.createElement(PageWrap, { key: 'growth' },
      React.createElement(View, null, [
        React.createElement(Text, { key: 'h', style: styles.h1 }, 'Grow With TAI Studios'),
        React.createElement(Text, { key: 'p', style: styles.text }, 'Your QR can connect naturally with other TAI products.'),
        React.createElement(View, { key: 'b', style: styles.box }, [
          React.createElement(Text, { key: 'cv', style: styles.text }, 'CV Studio: create career documents and attach a QR.'),
          React.createElement(Text, { key: 'card', style: styles.text }, 'Card Studio: create a digital business card with QR.'),
          React.createElement(Text, { key: 'design', style: styles.text }, 'Design Studio: create flyers, posters, shop stickers and banners.'),
          React.createElement(Text, { key: 'records', style: styles.text }, 'Business Records: track sales, expenses and reports.'),
          React.createElement(Text, { key: 'partner', style: styles.text }, 'Partner Workspace: start a QR, CV, design or business service powered by TAI.')
        ])
      ])
    )
  ]);
}

async function generatePowerInYourQrGuide({ qr = {}, payload = {}, result = {} }) {
  const buffer = await pdf(React.createElement(PowerGuide, { qr, payload, result })).toBuffer();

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

python3 <<'PY'
from pathlib import Path

# Rebrand main menu
p = Path("src/services/whatsappMenuService.js")
s = p.read_text()
s = s.replace("🌍 TAI247 Main Menu", "🌍 TAI Workspace")
s = s.replace("Reply with the option letter.\\n\\nSend TAITAI anytime to return here.", "Reply with the option letter.\\n\\nSend TAITAI anytime to return to TAI Workspace.")
s = s.replace("return to main menu", "return to TAI Workspace")
s = s.replace("return to the main menu", "return to TAI Workspace")
p.write_text(s)

# Rebrand home router copy
p = Path("src/services/whatsappHomeRouter.js")
s = p.read_text()
s = s.replace("Send TAITAI for main menu.", "Send TAITAI for TAI Workspace.")
s = s.replace("main menu", "TAI Workspace")
p.write_text(s)

# Patch QR wizard delivery
p = Path("src/services/qrPlatform/qrWizard.js")
s = p.read_text()

s = s.replace(
"const { sendWhatsAppImage } = require('../whatsappSender');",
"const { sendWhatsAppImage, sendWhatsAppDocument } = require('../whatsappSender');\nconst { generatePowerInYourQrGuide } = require('./powerInYourQrGenerator');"
)

old = """    if (result.asset?.url || result.artifact?.url) {
      const imageUrl = result.asset?.url || result.artifact?.url;
      await sendWhatsAppImage(from, imageUrl, [
        '✅ QR Created',
        '',
        `Purpose: ${payload.purpose}`,
        `Destination: ${payload.destination}`,
        `Campaign: ${payload.campaignName || '-'}`,
        `Tracking: ${payload.metadata.trackingEnabled ? 'Enabled' : 'Disabled'}`,
        `Alerts: ${payload.alertChannel || 'none'}`,
        `Access: ${payload.passwordProtected ? 'Password protected' : 'Open'}`,
        `Expires: ${result.expiresAt || 'Permanent'}`,
        '',
        '📷 Your QR PNG has been sent above.',
        '',
        'Commands:',
        'DOWNLOAD QR ' + result.code,
        'MY QR',
        'QR STATS ' + result.code,
        'CREATE QR',
        'HOME'
      ].join('\\n'));
    }
"""

new = """    if (result.asset?.url || result.artifact?.url) {
      const imageUrl = result.asset?.url || result.artifact?.url;

      // 1. Send the QR PNG first for instant viewing.
      await sendWhatsAppImage(from, imageUrl, [
        '✅ QR Created',
        '',
        `Purpose: ${payload.purpose}`,
        `Destination: ${payload.destination}`,
        `Campaign: ${payload.campaignName || '-'}`,
        `Tracking: ${payload.metadata.trackingEnabled ? 'Enabled' : 'Disabled'}`,
        `Alerts: ${payload.alertChannel || 'none'}`,
        `Access: ${payload.passwordProtected ? 'Password protected' : 'Open'}`,
        `Expires: ${result.expiresAt || 'Permanent'}`,
        '',
        '📷 Your QR PNG has been sent above.'
      ].join('\\n'));

      // 2. Send the starter package separately.
      try {
        const guide = await generatePowerInYourQrGuide({
          qr: result.qr,
          payload,
          result
        });

        if (guide?.artifact?.url) {
          await sendWhatsAppDocument(
            from,
            guide.artifact.url,
            guide.filename || `Power-In-Your-QR-${result.code}.pdf`,
            '📘 Power In Your QR\\n\\nYour starter guide and growth ideas are attached.'
          );
        }
      } catch (guideError) {
        console.error('QR_POWER_GUIDE_FAILED', {
          message: guideError.message,
          code: result.code
        });
      }
    }
"""

if old not in s:
    raise SystemExit("QR image delivery block not found")

p.write_text(s.replace(old, new))
PY

node -c src/services/qrPlatform/powerInYourQrGenerator.js
node -c src/services/qrPlatform/qrWizard.js
node -c src/services/whatsappMenuService.js
node -c src/services/whatsappHomeRouter.js

echo "✅ Module 12 passed."
