#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-P : Secret Policy & Compliance Engine =="

mkdir -p src/services/taiCore/secretComplianceEngine

cat > src/services/taiCore/secretComplianceEngine/index.js <<'JS'
const secretVault = require('../secretVaultEngine');
const credentialHealth = require('../credentialHealthEngine');
const secretRotation = require('../secretRotationEngine');
const secretUsage = require('../secretUsageTelemetryEngine');
const secretDependencies = require('../secretDependencyGraphEngine');
const secretProviders = require('../secretProviderAdapterEngine');
const secretFailover = require('../secretFailoverEngine');
const audit = require('../auditEngine');
const notifications = require('../notificationEngine');

const DEFAULT_POLICY = {
  requireExpiry: false,
  requireOwner: false,
  allowedProviders: ['groq', 'gemini', 'deepseek', 'paystack', 'supabase', 'redis', 'openrouter', 'cerebras', null],
  allowedEnvironments: ['production', 'testing', 'development', 'staging'],
  maxRotationAgeDays: 90,
  warnBeforeExpiryDays: 14,
  requireActiveStatus: true,
  requireVaultForProduction: false,
  namingPattern: /^[a-z0-9_.-]+$/i
};

function daysUntil(value) {
  if (!value) return null;
  return Math.ceil((new Date(value).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
}

function assessSecret(row = {}, policy = DEFAULT_POLICY) {
  const violations = [];
  const warnings = [];

  if (policy.requireActiveStatus && row.status !== 'active') {
    violations.push({ code: 'secret_not_active', message: `Secret status is ${row.status}` });
  }

  if (policy.requireExpiry && !row.expires_at) {
    warnings.push({ code: 'missing_expiry', message: 'Secret has no expiry date.' });
  }

  if (row.expires_at) {
    const days = daysUntil(row.expires_at);
    if (days <= 0) violations.push({ code: 'expired', message: 'Secret is expired.' });
    else if (days <= policy.warnBeforeExpiryDays) warnings.push({ code: 'expires_soon', message: `Secret expires in ${days} days.` });
  }

  if (policy.requireOwner && !row.metadata?.owner) {
    warnings.push({ code: 'missing_owner', message: 'Secret has no owner metadata.' });
  }

  if (!policy.allowedEnvironments.includes(row.environment)) {
    violations.push({ code: 'environment_not_allowed', message: `Environment not allowed: ${row.environment}` });
  }

  if (!policy.allowedProviders.includes(row.provider || null)) {
    warnings.push({ code: 'provider_not_allowlisted', message: `Provider not allowlisted: ${row.provider}` });
  }

  if (row.secret_key && !policy.namingPattern.test(row.secret_key)) {
    violations.push({ code: 'bad_secret_name', message: 'Secret key does not match naming policy.' });
  }

  return {
    secretKey: row.secret_key,
    version: row.version,
    status: violations.length ? 'non_compliant' : warnings.length ? 'warning' : 'compliant',
    violations,
    warnings
  };
}

async function scanVaultCompliance(input = {}) {
  const policy = { ...DEFAULT_POLICY, ...(input.policy || {}) };

  const rows = await secretVault.listSecrets({
    organizationId: input.organizationId || input.organization_id,
    slug: input.slug,
    environment: input.environment,
    status: input.status,
    limit: input.limit || 500
  });

  const items = rows.map(row => ({
    secret: row,
    compliance: assessSecret(row, policy)
  }));

  return {
    total: items.length,
    compliant: items.filter(i => i.compliance.status === 'compliant').length,
    warnings: items.filter(i => i.compliance.status === 'warning').length,
    nonCompliant: items.filter(i => i.compliance.status === 'non_compliant').length,
    items
  };
}

async function complianceReport(input = {}) {
  const vault = await scanVaultCompliance(input);
  const health = await credentialHealth.checkAllCredentials(input).catch(error => ({ error: error.message, summary: null }));
  const rotation = await secretRotation.rotationReport(input).catch(error => ({ error: error.message }));
  const usage = await secretUsage.usageSummary({ limit: input.usageLimit || 500 }).catch(error => ({ error: error.message }));
  const graph = await secretDependencies.buildDependencyGraph({ limit: input.usageLimit || 500 }).catch(error => ({ error: error.message }));
  const providers = secretProviders.listProviders();
  const failover = await secretFailover.failoverHealth().catch(error => ({ error: error.message }));

  const scoreBase = Math.max(vault.total, 1);
  const score = Math.max(0, Math.round(100 - ((vault.nonCompliant * 25 + vault.warnings * 10) / scoreBase)));

  return {
    generatedAt: new Date().toISOString(),
    score,
    vault: {
      total: vault.total,
      compliant: vault.compliant,
      warnings: vault.warnings,
      nonCompliant: vault.nonCompliant
    },
    health: health.summary || health,
    rotation,
    usage,
    dependencyGraph: {
      secretCount: graph.secretCount,
      dependencyCount: graph.dependencyCount,
      edgeCount: graph.edgeCount
    },
    providers,
    failover,
    violations: vault.items
      .filter(i => i.compliance.status !== 'compliant')
      .map(i => ({
        secretKey: i.secret.secret_key,
        version: i.secret.version,
        status: i.compliance.status,
        violations: i.compliance.violations,
        warnings: i.compliance.warnings
      }))
  };
}

async function notifyComplianceReport(input = {}) {
  const report = await complianceReport(input);

  await audit.recordSecurityEvent({
    entityType: 'secret_compliance',
    action: 'secret.compliance.report.generated',
    summary: `Secret compliance score: ${report.score}`,
    organizationId: input.organizationId || input.organization_id || null,
    metadata: {
      score: report.score,
      vault: report.vault
    }
  }).catch(() => null);

  if (input.targetMemberId || input.target_member_id) {
    await notifications.dispatch({
      targetMemberId: input.targetMemberId || input.target_member_id,
      title: 'Secret compliance report',
      body: `Secret compliance score: ${report.score}. Non-compliant: ${report.vault.nonCompliant}. Warnings: ${report.vault.warnings}.`,
      notificationType: 'secret_compliance',
      metadata: {
        score: report.score,
        vault: report.vault
      }
    }).catch(() => null);
  }

  return report;
}

module.exports = {
  engine: 'secretComplianceEngine',
  version: '1.0.0',
  initialized: true,

  DEFAULT_POLICY,
  assessSecret,
  scanVaultCompliance,
  complianceReport,
  notifyComplianceReport
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()
if "secretCompliance:" not in s:
    s = s.replace(
        "  secretAutoRotation: require('./secretAutoRotationEngine')",
        "  secretAutoRotation: require('./secretAutoRotationEngine'),\n  secretCompliance: require('./secretComplianceEngine')"
    )
p.write_text(s)
PY

node -c src/services/taiCore/secretComplianceEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-P installed successfully."
