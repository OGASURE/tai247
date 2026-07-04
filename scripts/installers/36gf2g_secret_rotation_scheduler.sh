#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-G : Secret Rotation Scheduler =="

mkdir -p src/services/taiCore/secretRotationEngine

cat > src/services/taiCore/secretRotationEngine/index.js <<'JS'
const secretVault = require('../secretVaultEngine');
const audit = require('../auditEngine');
const notifications = require('../notificationEngine');

function daysBetween(now, then) {
  return Math.ceil((new Date(then).getTime() - new Date(now).getTime()) / (1000 * 60 * 60 * 24));
}

function rotationDue(row = {}, options = {}) {
  const now = options.now ? new Date(options.now) : new Date();
  const maxAgeDays = Number(options.maxAgeDays || row.metadata?.rotation_max_age_days || 90);
  const warnBeforeDays = Number(options.warnBeforeDays || row.metadata?.rotation_warn_before_days || 14);

  if (row.expires_at) {
    const daysToExpiry = daysBetween(now, row.expires_at);
    return {
      due: daysToExpiry <= 0,
      warning: daysToExpiry > 0 && daysToExpiry <= warnBeforeDays,
      reason: daysToExpiry <= 0 ? 'expired' : daysToExpiry <= warnBeforeDays ? 'expires_soon' : 'not_due',
      daysToExpiry
    };
  }

  const lastRotation = row.rotated_at || row.updated_at || row.created_at;
  if (!lastRotation) {
    return { due: false, warning: false, reason: 'unknown_age' };
  }

  const ageDays = Math.floor((now.getTime() - new Date(lastRotation).getTime()) / (1000 * 60 * 60 * 24));

  return {
    due: ageDays >= maxAgeDays,
    warning: ageDays >= Math.max(maxAgeDays - warnBeforeDays, 0),
    reason: ageDays >= maxAgeDays ? 'max_age_exceeded' : ageDays >= Math.max(maxAgeDays - warnBeforeDays, 0) ? 'rotation_due_soon' : 'not_due',
    ageDays,
    maxAgeDays
  };
}

async function scanSecrets(input = {}) {
  const rows = await secretVault.listSecrets({
    organizationId: input.organizationId || input.organization_id,
    slug: input.slug,
    environment: input.environment,
    status: input.status || 'active',
    limit: input.limit || 500
  });

  const items = rows.map(row => ({
    secret: row,
    rotation: rotationDue(row, input)
  }));

  return {
    total: items.length,
    due: items.filter(i => i.rotation.due).length,
    warnings: items.filter(i => i.rotation.warning && !i.rotation.due).length,
    items
  };
}

async function rotationReport(input = {}) {
  const scan = await scanSecrets(input);

  return {
    generatedAt: new Date().toISOString(),
    total: scan.total,
    due: scan.due,
    warnings: scan.warnings,
    dueSecrets: scan.items
      .filter(i => i.rotation.due)
      .map(i => ({
        id: i.secret.id,
        secretKey: i.secret.secret_key,
        provider: i.secret.provider,
        environment: i.secret.environment,
        reason: i.rotation.reason
      })),
    warningSecrets: scan.items
      .filter(i => i.rotation.warning && !i.rotation.due)
      .map(i => ({
        id: i.secret.id,
        secretKey: i.secret.secret_key,
        provider: i.secret.provider,
        environment: i.secret.environment,
        reason: i.rotation.reason
      }))
  };
}

async function notifyRotationWarnings(input = {}) {
  const report = await rotationReport(input);

  await audit.recordSecurityEvent({
    entityType: 'secret_rotation',
    action: 'secret_rotation.report.generated',
    summary: `Secret rotation report: ${report.due} due, ${report.warnings} warnings`,
    organizationId: input.organizationId || input.organization_id || null,
    metadata: report
  }).catch(() => null);

  if (input.targetMemberId || input.target_member_id) {
    await notifications.dispatch({
      targetMemberId: input.targetMemberId || input.target_member_id,
      title: 'Secret rotation report',
      body: `${report.due} secrets due, ${report.warnings} warnings.`,
      notificationType: 'secret_rotation',
      metadata: report
    }).catch(() => null);
  }

  return report;
}

async function markRotationRequested(input = {}) {
  const report = await rotationReport(input);
  const due = report.dueSecrets || [];

  await audit.recordSecurityEvent({
    entityType: 'secret_rotation',
    action: 'secret_rotation.requested',
    summary: `Rotation requested for ${due.length} secrets`,
    organizationId: input.organizationId || input.organization_id || null,
    metadata: { due }
  }).catch(() => null);

  return {
    success: true,
    requested: due.length,
    due
  };
}

module.exports = {
  engine: 'secretRotationEngine',
  version: '1.0.0',
  initialized: true,

  rotationDue,
  scanSecrets,
  rotationReport,
  notifyRotationWarnings,
  markRotationRequested
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()
if "secretRotation:" not in s:
    s = s.replace(
        "  secretAccess: require('./secretAccessPolicyEngine')",
        "  secretAccess: require('./secretAccessPolicyEngine'),\n  secretRotation: require('./secretRotationEngine')"
    )
p.write_text(s)
PY

node -c src/services/taiCore/secretRotationEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-G installed successfully."
