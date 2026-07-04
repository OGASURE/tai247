#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-H : Credential Health Monitor =="

mkdir -p src/services/taiCore/credentialHealthEngine

cat > src/services/taiCore/credentialHealthEngine/index.js <<'JS'
const secretResolver = require('../secretResolverEngine');
const secretRotation = require('../secretRotationEngine');
const audit = require('../auditEngine');
const notifications = require('../notificationEngine');

function statusOfSecret(resolved = {}, rotation = null) {
  if (!resolved.found) return 'missing';
  if (rotation?.due) return 'rotation_due';
  if (rotation?.warning) return 'warning';
  return 'healthy';
}

async function checkCredential(secretKey, options = {}) {
  const resolved = await secretResolver.resolveSecret({
    secretKey,
    organizationId: options.organizationId || options.organization_id,
    slug: options.slug,
    environment: options.environment,
    allowEnvFallback: options.allowEnvFallback !== false,
    defaultValue: options.defaultValue
  });

  let rotation = null;

  if (resolved.source === 'vault') {
    const scan = await secretRotation.scanSecrets({
      organizationId: options.organizationId || options.organization_id,
      slug: options.slug,
      environment: options.environment,
      limit: 500
    });

    const match = scan.items.find(item => item.secret.secret_key === secretKey);
    rotation = match?.rotation || null;
  }

  return {
    secretKey,
    status: statusOfSecret(resolved, rotation),
    source: resolved.source,
    found: resolved.found,
    rotation,
    metadata: resolved.metadata || null
  };
}

async function checkAllCredentials(options = {}) {
  const keys = Object.keys(secretResolver.SECRET_MAP || {});
  const credentials = [];

  for (const key of keys) {
    credentials.push(await checkCredential(key, options));
  }

  const summary = {
    total: credentials.length,
    healthy: credentials.filter(c => c.status === 'healthy').length,
    missing: credentials.filter(c => c.status === 'missing').length,
    warning: credentials.filter(c => c.status === 'warning').length,
    rotationDue: credentials.filter(c => c.status === 'rotation_due').length
  };

  return {
    generatedAt: new Date().toISOString(),
    summary,
    credentials
  };
}

async function notifyHealthReport(options = {}) {
  const report = await checkAllCredentials(options);

  await audit.recordSecurityEvent({
    entityType: 'credential_health',
    action: 'credential_health.report.generated',
    summary: `Credential health: ${report.summary.healthy}/${report.summary.total} healthy`,
    organizationId: options.organizationId || options.organization_id || null,
    metadata: report.summary
  }).catch(() => null);

  if (options.targetMemberId || options.target_member_id) {
    await notifications.dispatch({
      targetMemberId: options.targetMemberId || options.target_member_id,
      title: 'Credential health report',
      body: `${report.summary.healthy}/${report.summary.total} credentials healthy. Missing: ${report.summary.missing}. Warnings: ${report.summary.warning}. Rotation due: ${report.summary.rotationDue}.`,
      notificationType: 'credential_health',
      metadata: report.summary
    }).catch(() => null);
  }

  return report;
}

module.exports = {
  engine: 'credentialHealthEngine',
  version: '1.0.0',
  initialized: true,

  checkCredential,
  checkAllCredentials,
  notifyHealthReport,
  statusOfSecret
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()
if "credentialHealth:" not in s:
    s = s.replace(
        "  secretRotation: require('./secretRotationEngine')",
        "  secretRotation: require('./secretRotationEngine'),\n  credentialHealth: require('./credentialHealthEngine')"
    )
p.write_text(s)
PY

node -c src/services/taiCore/credentialHealthEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-H installed successfully."
