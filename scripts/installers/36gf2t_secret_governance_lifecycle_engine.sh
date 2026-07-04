#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-T : Secret Governance & Lifecycle Engine =="

mkdir -p src/services/taiCore/secretGovernanceEngine

cat > src/services/taiCore/secretGovernanceEngine/index.js <<'JS'
const secretVault = require('../secretVaultEngine');
const secretVersions = require('../secretVersionHistoryEngine');
const secretRotation = require('../secretRotationEngine');
const secretAutoRotation = require('../secretAutoRotationEngine');
const secretCompliance = require('../secretComplianceEngine');
const secretRisk = require('../secretRiskIntelligenceEngine');
const secretIncidents = require('../secretIncidentEngine');
const secretDashboard = require('../secretOperationsDashboardEngine');
const audit = require('../auditEngine');
const notifications = require('../notificationEngine');

const LIFECYCLE_STATES = [
  'draft',
  'pending_approval',
  'active',
  'scheduled_rotation',
  'deprecated',
  'archived',
  'destroyed'
];

function normalize(value = '') {
  return String(value || '').trim().toLowerCase();
}

function lifecycleState(row = {}) {
  const metadata = row.metadata || {};
  if (metadata.lifecycle_state) return metadata.lifecycle_state;
  if (row.status === 'revoked') return 'destroyed';
  if (row.status === 'disabled') return 'archived';
  if (row.status === 'active') return 'active';
  return 'draft';
}

function governanceAssessment(row = {}) {
  const metadata = row.metadata || {};
  const warnings = [];
  const violations = [];

  if (!metadata.owner && !metadata.owner_id) warnings.push('missing_owner');
  if (!metadata.custodian && !metadata.custodian_id) warnings.push('missing_custodian');
  if (!metadata.business_unit) warnings.push('missing_business_unit');
  if (!metadata.purpose) warnings.push('missing_purpose');
  if (!metadata.lifecycle_state) warnings.push('missing_lifecycle_state');

  const state = lifecycleState(row);
  if (!LIFECYCLE_STATES.includes(state)) {
    violations.push('invalid_lifecycle_state');
  }

  if (state === 'destroyed' && row.status !== 'revoked') {
    violations.push('destroyed_secret_must_be_revoked');
  }

  return {
    secretKey: row.secret_key,
    version: row.version,
    lifecycleState: state,
    governanceStatus: violations.length ? 'non_compliant' : warnings.length ? 'warning' : 'compliant',
    warnings,
    violations
  };
}

async function governanceInventory(input = {}) {
  const rows = await secretVault.listSecrets({
    organizationId: input.organizationId || input.organization_id,
    slug: input.slug,
    environment: input.environment,
    status: input.status,
    limit: input.limit || 500
  });

  const items = rows.map(row => ({
    secret: row,
    governance: governanceAssessment(row)
  }));

  return {
    total: items.length,
    compliant: items.filter(i => i.governance.governanceStatus === 'compliant').length,
    warnings: items.filter(i => i.governance.governanceStatus === 'warning').length,
    nonCompliant: items.filter(i => i.governance.governanceStatus === 'non_compliant').length,
    items
  };
}

async function setLifecycleState(input = {}) {
  const secretKey = input.secretKey || input.secret_key;
  const state = normalize(input.state || input.lifecycleState || input.lifecycle_state);

  if (!secretKey) throw new Error('secretKey is required.');
  if (!LIFECYCLE_STATES.includes(state)) throw new Error(`Invalid lifecycle state: ${state}`);

  const latest = await secretVault.getLatestSecretRow({
    organizationId: input.organizationId || input.organization_id,
    slug: input.slug,
    secretKey,
    environment: input.environment || 'production'
  });

  if (!latest) return null;

  const metadata = {
    ...(latest.metadata || {}),
    lifecycle_state: state,
    lifecycle_updated_at: new Date().toISOString(),
    lifecycle_updated_by: input.actorUserId || input.actor_user_id || null
  };

  await secretVersions.recordVersionNote({
    organizationId: input.organizationId || input.organization_id,
    slug: input.slug,
    secretKey,
    environment: latest.environment,
    version: latest.version,
    note: `Lifecycle state changed to ${state}.`,
    recordedBy: input.actorUserId || input.actor_user_id || null
  }).catch(() => null);

  await audit.recordSecurityEvent({
    entityType: 'secret_governance',
    entityId: latest.id,
    action: 'secret.lifecycle.state.changed',
    summary: `Secret lifecycle changed to ${state}: ${secretKey}`,
    organizationId: latest.organization_id,
    metadata: {
      secret_key: secretKey,
      version: latest.version,
      state,
      previous_metadata: latest.metadata || {}
    }
  }).catch(() => null);

  return {
    success: true,
    secretKey,
    version: latest.version,
    lifecycleState: state,
    metadata
  };
}

async function ownershipReport(input = {}) {
  const inventory = await governanceInventory(input);

  const orphaned = inventory.items.filter(i =>
    i.governance.warnings.includes('missing_owner') ||
    i.governance.warnings.includes('missing_custodian')
  );

  const byBusinessUnit = {};
  for (const item of inventory.items) {
    const unit = item.secret.metadata?.business_unit || 'unassigned';
    byBusinessUnit[unit] = (byBusinessUnit[unit] || 0) + 1;
  }

  return {
    total: inventory.total,
    orphaned: orphaned.length,
    byBusinessUnit,
    orphanedSecrets: orphaned.map(i => ({
      secretKey: i.secret.secret_key,
      version: i.secret.version,
      warnings: i.governance.warnings
    }))
  };
}

async function lifecycleReport(input = {}) {
  const inventory = await governanceInventory(input);
  const states = {};

  for (const item of inventory.items) {
    const state = item.governance.lifecycleState;
    states[state] = (states[state] || 0) + 1;
  }

  const rotation = await secretRotation.rotationReport(input).catch(error => ({ error: error.message }));
  const autoRotation = await secretAutoRotation.orchestratorReport(input).catch(error => ({ error: error.message }));
  const compliance = await secretCompliance.complianceReport(input).catch(error => ({ error: error.message }));
  const risk = await secretRisk.riskReport(input).catch(error => ({ error: error.message }));
  const incidents = await secretIncidents.incidentReport(input).catch(error => ({ error: error.message }));
  const dashboard = await secretDashboard.operationalReadiness(input).catch(error => ({ error: error.message }));

  const scoreBase = Math.max(inventory.total, 1);
  const governanceScore = Math.max(
    0,
    Math.round(100 - ((inventory.nonCompliant * 25 + inventory.warnings * 10) / scoreBase))
  );

  return {
    generatedAt: new Date().toISOString(),
    governanceScore,
    inventory: {
      total: inventory.total,
      compliant: inventory.compliant,
      warnings: inventory.warnings,
      nonCompliant: inventory.nonCompliant
    },
    states,
    rotation,
    autoRotation,
    complianceScore: compliance.score ?? null,
    riskSummary: risk.summary || null,
    incidentSummary: incidents.summary || null,
    operationalReadiness: dashboard
  };
}

async function requestLifecycleApproval(input = {}) {
  const secretKey = input.secretKey || input.secret_key;
  const targetState = normalize(input.targetState || input.target_state || input.state);
  if (!secretKey) throw new Error('secretKey is required.');

  const request = {
    id: `secret_lifecycle_approval_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    secretKey,
    targetState,
    requestedBy: input.actorUserId || input.actor_user_id || null,
    reason: input.reason || null,
    status: 'pending',
    createdAt: new Date().toISOString()
  };

  await audit.recordSecurityEvent({
    entityType: 'secret_governance',
    action: 'secret.lifecycle.approval.requested',
    summary: `Secret lifecycle approval requested: ${secretKey} -> ${targetState}`,
    organizationId: input.organizationId || input.organization_id || null,
    metadata: request
  }).catch(() => null);

  if (input.targetMemberId || input.target_member_id) {
    await notifications.dispatch({
      targetMemberId: input.targetMemberId || input.target_member_id,
      title: 'Secret lifecycle approval requested',
      body: `${secretKey} requested transition to ${targetState}.`,
      notificationType: 'secret_lifecycle_approval',
      metadata: request
    }).catch(() => null);
  }

  return request;
}

module.exports = {
  engine: 'secretGovernanceEngine',
  version: '1.0.0',
  initialized: true,

  LIFECYCLE_STATES,
  lifecycleState,
  governanceAssessment,
  governanceInventory,
  setLifecycleState,
  ownershipReport,
  lifecycleReport,
  requestLifecycleApproval
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()
if "secretGovernance:" not in s:
    s = s.replace(
        "  secretDashboard: require('./secretOperationsDashboardEngine')",
        "  secretDashboard: require('./secretOperationsDashboardEngine'),\n  secretGovernance: require('./secretGovernanceEngine')"
    )
p.write_text(s)
PY

node -c src/services/taiCore/secretGovernanceEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-T installed successfully."
