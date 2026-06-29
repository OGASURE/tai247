#!/usr/bin/env bash
set -euo pipefail

echo "🧪 QR Platform v1 Certification"

echo "1. Syntax checks..."
node -c src/services/qrPlatform/platformSettings.js
node -c src/services/qrPlatform/constants.js
node -c src/services/qrPlatform/qrAssets.js
node -c src/services/qrPlatform/manifest.js
node -c src/services/qrPlatform/qrSdk.js
node -c src/services/qrPlatform/qrMenu.js
node -c src/services/qrPlatform/qrWizard.js
node -c src/services/qrPlatform/qrProductRouter.js
node -c src/services/qrPlatform/auth/authenticateApi.js
node -c src/routes/qrApi.js
node -c src/core/conversationRouter.js
node -c src/server.js

echo "2. Legacy import checks..."
if grep -Rni "adminSettings" src/services/qrPlatform src/routes src/core 2>/dev/null; then
  echo "❌ Legacy adminSettings reference found"
  exit 1
fi

echo "3. Platform manifest check..."
node <<'NODE'
const manifest = require('./src/services/qrPlatform/manifest');
const required = ['create','list','download','stats','pause','activate','delete'];
const missing = required.filter((x) => !manifest.capabilities.includes(x));
if (missing.length) {
  console.error('Missing manifest capabilities:', missing);
  process.exit(1);
}
console.log('✅ Manifest OK:', manifest.name, manifest.version);
NODE

echo "4. SDK surface check..."
node <<'NODE'
const QR = require('./src/services/qrPlatform');
const required = ['create','createStaticPreview','get','list','update','pause','activate','delete','remove','stats','download'];
const missing = required.filter((x) => typeof QR[x] !== 'function');
if (missing.length) {
  console.error('Missing SDK functions:', missing);
  process.exit(1);
}
console.log('✅ SDK surface OK');
NODE

echo "5. Router precedence check..."
node <<'NODE'
const fs = require('fs');
const s = fs.readFileSync('src/core/conversationRouter.js', 'utf8');
const qr = s.indexOf('const qrProduct = await handleQrProductRouter({ user, from, message })');
const mybiz = s.indexOf('const myBiz = await handleMyBizRouter({ user, from, message })');
const context = s.indexOf('const context = await loadConversationContext(from, user, message)');
if (qr < 0 || mybiz < 0 || context < 0) {
  console.error('Missing router anchors');
  process.exit(1);
}
if (!(qr < mybiz && mybiz < context)) {
  console.error('Bad router order: expected QR before MyBiz before context/LLM');
  process.exit(1);
}
console.log('✅ Router precedence OK');
NODE

echo "6. API mount check..."
node <<'NODE'
const fs = require('fs');
const s = fs.readFileSync('src/server.js', 'utf8');
if (!s.includes("const qrApiRoutes = require('./routes/qrApi');")) {
  console.error('Missing qrApiRoutes import');
  process.exit(1);
}
if (!s.includes("app.use('/api/v1/qr', qrApiRoutes);")) {
  console.error('Missing /api/v1/qr mount');
  process.exit(1);
}
console.log('✅ API mount OK');
NODE

echo "7. Static QR preview smoke test..."
node <<'NODE'
(async () => {
  const QR = require('./src/services/qrPlatform');
  const result = await QR.createStaticPreview({
    input: {
      type: 'website',
      url: 'https://tai247.com',
      title: 'Smoke Test QR'
    },
    branded: false
  });

  if (!result?.asset?.filepath) {
    console.error('Static preview did not create asset');
    process.exit(1);
  }

  console.log('✅ Static preview OK:', result.asset.filepath);
})();
NODE

echo ""
echo "✅ QR Platform v1 certification passed."
