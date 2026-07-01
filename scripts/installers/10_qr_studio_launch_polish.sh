#!/usr/bin/env bash
set -euo pipefail

echo "✨ 10_qr_studio_launch_polish"

cp src/services/qrPlatform/qrSdk.js "backups/qrSdk.before-v1-1.$(date +%Y%m%d_%H%M%S).js"
cp src/services/qrPlatform/qrWizard.js "backups/qrWizard.before-v1-1.$(date +%Y%m%d_%H%M%S).js"
cp src/services/qrEngine/qrRegistry.js "backups/qrRegistry.before-v1-1.$(date +%Y%m%d_%H%M%S).js"

python3 <<'PY'
from pathlib import Path

# Patch qrRegistry metadata so redirect can see accessControl directly.
p = Path("src/services/qrEngine/qrRegistry.js")
s = p.read_text()
old = """      metadata: {
        channel,
        source: input.source || 'qr_engine',
        original_input: input
      }
"""
new = """      metadata: {
        ...(input.metadata || {}),
        channel,
        source: input.source || input.metadata?.source || 'qr_engine',
        original_input: input
      }
"""
if old in s:
    s = s.replace(old, new)
p.write_text(s)

# Patch qrSdk create() to use registry artifact URL instead of expecting pngBuffer.
p = Path("src/services/qrPlatform/qrSdk.js")
s = p.read_text()
old = """  const asset = await saveQrPng({
    buffer: result.pngBuffer || result.buffer,
    code
  });

  return {
    success: true,
    qr: result.qr,
    code,
    dynamicUrl: result.dynamicUrl,
    destinationUrl: result.destinationUrl,
    asset,
    expiresAt: result?.qr?.expires_at || null
  };
"""
new = """  const asset = result.artifact || await saveQrPng({
    buffer: result.pngBuffer || result.buffer,
    code
  });

  return {
    success: true,
    qr: result.qr,
    code,
    dynamicUrl: result.dynamicUrl,
    destinationUrl: result.destinationUrl,
    asset,
    artifact: result.artifact || null,
    expiresAt: result?.qr?.expires_at || null
  };
"""
if old not in s:
    raise SystemExit("qrSdk create asset block not found")
s = s.replace(old, new)
p.write_text(s)
PY

python3 <<'PY'
from pathlib import Path

p = Path("src/services/qrPlatform/qrWizard.js")
s = p.read_text()

s = s.replace(
"  design: () => 'Design style?\\n1. Branded TAI QR\\n2. Plain QR\\n\\nReply 1, 2, BRANDED or PLAIN.',",
"  design: () => 'Design style?\\n1. Branded TAI QR\\n2. Plain QR\\n3. Customized Branded QR (Paid)\\n\\nReply 1, 2, 3, BRANDED, PLAIN or CUSTOM.',"
)

s = s.replace(
"  'purpose','type','destination','campaign','title','cta','tracking','alerts',\n  'alertDestination','design','access','password','confirmPassword','expiry'",
"  'purpose','type','destination','campaign','title','cta','tracking','alerts',\n  'alertDestination','design','customBrand','access','password','confirmPassword','expiry','review'"
)

s = s.replace(
"  access: () => 'Access control?\\n1. Open to everyone\\n2. Password protected\\n\\nReply 1 or 2.',",
"  customBrand: () => 'Customized brand details?\\nSend brand name and color, e.g. Zain Fashion, gold\\n\\nReply SKIP to continue.',\n  access: () => 'Access control?\\n1. Open to everyone\\n2. Password protected\\n\\nReply 1 or 2.',"
)

s = s.replace(
"  expiry: () => 'Expiry?\\n1. Free / 24 hours\\n2. Permanent\\n3. OTP / 5 minutes\\n4. OTP / 15 minutes\\n5. OTP / 1 hour\\n\\nReply with a number.'",
"  expiry: () => 'Expiry?\\n1. Free / 24 hours\\n2. Permanent\\n3. OTP / 5 minutes\\n4. OTP / 15 minutes\\n5. OTP / 1 hour\\n\\nReply with a number.',\n  review: reviewPrompt"
)

insert_review = """
function reviewPrompt(payload = {}) {
  return [
    'Review your QR before creation:',
    '',
    `Purpose: ${payload.purpose || '-'}`,
    `Type: ${payload.type || '-'}`,
    `Destination: ${payload.destination || '-'}`,
    `Campaign: ${payload.campaignName || '-'}`,
    `Title: ${payload.title || '-'}`,
    `CTA: ${payload.callToAction || '-'}`,
    `Tracking: ${payload.trackingEnabled ? 'ON' : 'OFF'}`,
    `Alert: ${payload.alertChannel || 'none'} ${payload.alertDestination ? '(' + payload.alertDestination + ')' : ''}`,
    `Design: ${payload.designMode || (payload.branded ? 'branded' : 'plain')}`,
    `Access: ${payload.passwordProtected ? 'password protected' : 'open'}`,
    `Expiry: ${payload.expiryLabel || '-'}`,
    '',
    'Reply DONE to create.',
    'Reply RE-EDIT PURPOSE, TYPE, DESTINATION, CAMPAIGN, TITLE, CTA, TRACKING, ALERTS, DESIGN, ACCESS or EXPIRY.',
    'Reply CANCEL to exit.'
  ].join('\\n');
}

"""
s = s.replace("function destinationPrompt(payload = {}) {", insert_review + "\nfunction destinationPrompt(payload = {}) {")

s = s.replace(
"    if (n === '3') payload.expiryHours = 5 / 60;\n    if (n === '4') payload.expiryHours = 15 / 60;\n    if (n === '5') payload.expiryHours = 1;\n    if (payload.expiryHours) payload.otpExpiryMinutes = Math.round(payload.expiryHours * 60);\n\n    payload.dynamic = true;",
"    payload.expiryLabel = '24 hours';\n    if (n === '2' || n === 'permanent') payload.expiryLabel = 'Permanent';\n    if (n === '3') { payload.expiryHours = 5 / 60; payload.expiryLabel = 'OTP / 5 minutes'; }\n    if (n === '4') { payload.expiryHours = 15 / 60; payload.expiryLabel = 'OTP / 15 minutes'; }\n    if (n === '5') { payload.expiryHours = 1; payload.expiryLabel = 'OTP / 1 hour'; }\n    if (payload.expiryHours) payload.otpExpiryMinutes = Math.round(payload.expiryHours * 60);\n\n    const review = nextStep(step, payload);\n    await setUserState(from, QR_STATE, { step: review, payload }, 1800);\n    return { handled: true, message: QUESTIONS[review](payload) };\n  } else if (step === 'review') {\n    if (/^re-edit\\s+/i.test(text)) {\n      const target = norm(text.replace(/^re-edit\\s+/i, ''));\n      const map = { purpose:'purpose', type:'type', destination:'destination', campaign:'campaign', title:'title', cta:'cta', tracking:'tracking', alerts:'alerts', alert:'alerts', design:'design', access:'access', expiry:'expiry' };\n      const go = map[target];\n      if (!go) return { handled: true, message: QUESTIONS.review(payload) };\n      await setUserState(from, QR_STATE, { step: go, payload }, 1800);\n      return { handled: true, message: QUESTIONS[go](payload) };\n    }\n    if (!/^done$/i.test(text)) return { handled: true, message: QUESTIONS.review(payload) };\n\n    payload.dynamic = true;"
)

s = s.replace(
"  } else if (step === 'design') {\n    const n = norm(text);\n    payload.branded = !(n === '2' || n === 'plain');\n  } else if (step === 'access') {",
"  } else if (step === 'design') {\n    const n = norm(text);\n    payload.designMode = (n === '3' || n === 'custom' || n === 'customized') ? 'customized_paid' : ((n === '2' || n === 'plain') ? 'plain' : 'tai_branded');\n    payload.branded = payload.designMode !== 'plain';\n    payload.customBrandPaid = payload.designMode === 'customized_paid';\n  } else if (step === 'customBrand') {\n    payload.customBrandDetails = isSkip(text) ? '' : text;\n  } else if (step === 'access') {"
)

s = s.replace(
"    design: {\n      branded: payload.branded !== false,",
"    design: {\n      mode: payload.designMode || 'tai_branded',\n      customizedPaid: Boolean(payload.customBrandPaid),\n      customBrandDetails: payload.customBrandDetails || '',\n      branded: payload.branded !== false,"
)

s = s.replace(
"        '📷 Your QR code has been sent above.',",
"        '📷 Your QR PNG has been sent above.',"
)

s = s.replace(
"    return {\n      handled: true,\n      message: '✅ QR Studio finished.\\nYour QR PNG has been delivered above.\\nSend QR to create or manage more.'\n    };",
"    return {\n      handled: true,\n      message: [\n        '✅ QR Studio finished.',\n        'Your QR PNG has been delivered above.',\n        '',\n        'Upgrade options:',\n        '• Remove TAI branding',\n        '• Customized branded QR',\n        '• Advanced analytics dashboard',\n        '• Password/security QR',\n        '• OTP/expirable QR',\n        '',\n        'Send QR to create or manage more.'\n      ].join('\\n')\n    };"
)

p.write_text(s)
PY

node -c src/services/qrPlatform/qrSdk.js
node -c src/services/qrPlatform/qrWizard.js
node -c src/services/qrEngine/qrRegistry.js

echo "✅ Module 10 syntax passed."
