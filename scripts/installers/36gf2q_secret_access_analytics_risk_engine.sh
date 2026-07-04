#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-Q : Secret Access Analytics & Risk Intelligence Engine =="

mkdir -p src/services/taiCore/secretRiskIntelligenceEngine

cat > src/services/taiCore/secretRiskIntelligenceEngine/index.js <<'JS'
const secretUsage = require('../secretUsageTelemetryEngine');
const secretDependencies = require('../secretDependencyGraphEngine');
const secretCompliance = require('../secretComplianceEngine');
const credentialHealth = require('../credentialHealthEngine');
const secretProviders = require('../secretProviderAdapterEngine');
const secretFailover = require('../secretFailoverEngine');
const audit = require('../auditEngine');
const notifications = require('../notificationEngine');

function scoreRisk({ usage = {}, blast = {}, compliance = null, health = null } = {}) {
  let score = 0;

  if (usage.failure > 0) score += Math.min(usage.failure * 10, 30);
  if ((usage.total || 0) > 100) score += 10;
  if ((blast.affectedCount || 0) >= 5) score += 25;
  else if ((blast.affectedCount || 0) >= 2) score += 10;

  if (health?.status === 'missing') score += 40;
  if (health?.status === 'rotation_due') score += 25;
  if (health?.status === 'warning') score += 10;

  if (compliance?.status === 'non_compliant') score += 30;
  if (compliance?.status === 'warning') score += 10;

  const clamped = Math.max(0, Math.min(score, 100));

  return {
    score: clamped,
    level: clamped >= 70 ? 'critical' : clamped >= 40 ? 'high' : clamped >= 15 ? 'medium' : 'low'
  };
}

async function secretRiskProfile(secretKey, input = {}) {
  const usage = await secretUsage.usageSummary({
    secretKey,
    limit: input.usageLimit || 500
  }).catch(() => ({ total: 0, success: 0, failure: 0 }));

  const blast = await secretDependencies.blastRadius(secretKey, {
    limit: input.usageLimit || 500
  }).catch(() => ({ affectedCount: 0, affected: [], severity: 'low' }));

  const health = await credentialHealth.checkCredential(secretKey, input)
    .catch(error => ({ status: 'unknown', error: error.message }));

  const complianceReport = await secretCompliance.complianceReport({
    ...input,
    limit: input.limit || 500
  }).catch(() => ({ violations: [] }));

  const compliance = (complianceReport.violations || [])
    .find(v => v.secretKey === secretKey) || { status: 'compliant' };

  const risk = scoreRisk({ usage, blast, compliance, health });

  return {
    secretKey,
    risk,
    usage,
    blastRadius: blast,
    health,
    compliance,
    recommendations: recommendationsFor({ secretKey, risk, usage, blast, health, compliance })
  };
}

function recommendationsFor({ secretKey, risk, usage, blast, health, compliance } = {}) {
  const items = [];

  if (health?.status === 'missing') items.push(`Provision missing secret: ${secretKey}`);
  if (health?.status === 'rotation_due') items.push(`Rotate secret immediately: ${secretKey}`);
  if (usage?.failure > 0) items.push('Investigate failed secret access attempts.');
  if ((blast?.affectedCount || 0) >= 5) items.push('Review dependency blast radius before rotation or revocation.');
  if (compliance?.status === 'non_compliant') items.push('Resolve compliance violations.');
  if (risk?.level === 'critical') items.push('Escalate to admin/security review.');

  return items;
}

async function riskReport(input = {}) {
  const compliance = await secretCompliance.complianceReport(input);
  const providers = secretProviders.listProviders();
  const failover = await secretFailover.failoverHealth().catch(error => ({ healthy: false, error: error.message }));

  const keys = [
    ...new Set([
      ...(compliance.health?.credentials || []).map(c => c.secretKey),
      ...(compliance.violations || []).map(v => v.secretKey)
    ])
  ];

  const fallbackKeys = [
    'groq.api_key',
    'deepseek.api_key',
    'gemini.api_key',
    'paystack.secret_key',
    'supabase.service_role_key',
    'redis.password'
  ];

  const finalKeys = keys.length ? keys : fallbackKeys;
  const profiles = [];

  for (const key of finalKeys) {
    profiles.push(await secretRiskProfile(key, input));
  }

  const summary = {
    total: profiles.length,
    critical: profiles.filter(p => p.risk.level === 'critical').length,
    high: profiles.filter(p => p.risk.level === 'high').length,
    medium: profiles.filter(p => p.risk.level === 'medium').length,
    low: profiles.filter(p => p.risk.level === 'low').length
  };

  return {
    generatedAt: new Date().toISOString(),
    summary,
    providers,
    failover,
    complianceScore: compliance.score,
    profiles
  };
}

async function notifyRiskReport(input = {}) {
  const report = await riskReport(input);

  await audit.recordSecurityEvent({
    entityType: 'secret_risk',
    action: 'secret.risk.report.generated',
    summary: `Secret risk report: ${report.summary.critical} critical, ${report.summary.high} high`,
    organizationId: input.organizationId || input.organization_id || null,
    metadata: report.summary
  }).catch(() => null);

  if (input.targetMemberId || input.target_member_id) {
    await notifications.dispatch({
      targetMemberId: input.targetMemberId || input.target_member_id,
      title: 'Secret risk intelligence report',
      body: `Critical: ${report.summary.critical}. High: ${report.summary.high}. Medium: ${report.summary.medium}.`,
      notificationType: 'secret_risk',
      metadata: report.summary
    }).catch(() => null);
  }

  return report;
}

module.exports = {
  engine: 'secretRiskIntelligenceEngine',
  version: '1.0.0',
  initialized: true,

  scoreRisk,
  secretRiskProfile,
  riskReport,
  notifyRiskReport,
  recommendationsFor
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()
if "secretRisk:" not in s:
    s = s.replace(
        "  secretCompliance: require('./secretComplianceEngine')",
        "  secretCompliance: require('./secretComplianceEngine'),\n  secretRisk: require('./secretRiskIntelligenceEngine')"
    )
p.write_text(s)
PY

node -c src/services/taiCore/secretRiskIntelligenceEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-Q installed successfully."
