#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-S : Secret Operations Dashboard Engine =="

mkdir -p src/services/taiCore/secretOperationsDashboardEngine

cat > src/services/taiCore/secretOperationsDashboardEngine/index.js <<'JS'
const credentialHealth = require('../credentialHealthEngine');
const secretRotation = require('../secretRotationEngine');
const secretAutoRotation = require('../secretAutoRotationEngine');
const secretProviders = require('../secretProviderAdapterEngine');
const secretFailover = require('../secretFailoverEngine');
const secretCompliance = require('../secretComplianceEngine');
const secretRisk = require('../secretRiskIntelligenceEngine');
const secretIncidents = require('../secretIncidentEngine');
const secretDependencies = require('../secretDependencyGraphEngine');
const secretUsage = require('../secretUsageTelemetryEngine');
const secretVault = require('../secretVaultEngine');
const secretLockdown = require('../secretLockdownEngine');
const audit = require('../auditEngine');

async function dashboardSummary(input = {}) {
  const [
    health,
    rotation,
    autoRotation,
    compliance,
    risk,
    incidents,
    dependencyGraph,
    usage,
    failover
  ] = await Promise.all([
    credentialHealth.checkAllCredentials(input).catch(error => ({ error: error.message, summary: null })),
    secretRotation.rotationReport(input).catch(error => ({ error: error.message })),
    secretAutoRotation.orchestratorReport(input).catch(error => ({ error: error.message })),
    secretCompliance.complianceReport(input).catch(error => ({ error: error.message })),
    secretRisk.riskReport(input).catch(error => ({ error: error.message })),
    secretIncidents.incidentReport(input).catch(error => ({ error: error.message })),
    secretDependencies.buildDependencyGraph(input).catch(error => ({ error: error.message })),
    secretUsage.usageSummary({ limit: input.usageLimit || 500 }).catch(error => ({ error: error.message })),
    secretFailover.failoverHealth().catch(error => ({ error: error.message }))
  ]);

  const vaultRows = await secretVault.listSecrets({
    organizationId: input.organizationId || input.organization_id,
    slug: input.slug,
    limit: input.limit || 100
  }).catch(() => []);

  return {
    generatedAt: new Date().toISOString(),
    scorecard: {
      health: health.summary || health,
      rotationDue: rotation.due || 0,
      complianceScore: compliance.score ?? null,
      risk: risk.summary || null,
      incidents: incidents.summary || null,
      vaultSecrets: vaultRows.length
    },
    panels: {
      health,
      rotation,
      autoRotation,
      providers: secretProviders.listProviders(),
      failover,
      compliance,
      risk,
      incidents,
      dependencyGraph: {
        secretCount: dependencyGraph.secretCount,
        dependencyCount: dependencyGraph.dependencyCount,
        edgeCount: dependencyGraph.edgeCount
      },
      usage,
      vault: {
        total: vaultRows.length,
        active: vaultRows.filter(r => r.status === 'active').length,
        disabled: vaultRows.filter(r => r.status === 'disabled').length,
        revoked: vaultRows.filter(r => r.status === 'revoked').length
      }
    }
  };
}

async function securityCenter(input = {}) {
  const summary = await dashboardSummary(input);
  const auditTrail = await audit.listAudit({
    limit: input.auditLimit || 50
  }).catch(() => []);

  return {
    generatedAt: new Date().toISOString(),
    scorecard: summary.scorecard,
    alerts: {
      missingCredentials: summary.scorecard.health?.missing || 0,
      rotationDue: summary.scorecard.rotationDue,
      highRisk: summary.scorecard.risk?.high || 0,
      criticalRisk: summary.scorecard.risk?.critical || 0,
      incidentsHighRisk: summary.panels.incidents?.highRiskCount || 0
    },
    auditTrail
  };
}

async function operationalReadiness(input = {}) {
  const summary = await dashboardSummary(input);

  const blockers = [];
  if ((summary.scorecard.health?.missing || 0) > 0) blockers.push('missing_credentials');
  if ((summary.scorecard.rotationDue || 0) > 0) blockers.push('rotation_due');
  if ((summary.scorecard.risk?.critical || 0) > 0) blockers.push('critical_secret_risk');

  return {
    ready: blockers.length === 0,
    blockers,
    scorecard: summary.scorecard
  };
}

module.exports = {
  engine: 'secretOperationsDashboardEngine',
  version: '1.0.0',
  initialized: true,

  dashboardSummary,
  securityCenter,
  operationalReadiness
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()
if "secretDashboard:" not in s:
    s = s.replace(
        "  secretIncidents: require('./secretIncidentEngine')",
        "  secretIncidents: require('./secretIncidentEngine'),\n  secretDashboard: require('./secretOperationsDashboardEngine')"
    )
p.write_text(s)
PY

node -c src/services/taiCore/secretOperationsDashboardEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-S installed successfully."
