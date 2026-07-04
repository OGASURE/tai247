#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-R : Secret Incident Response & Forensics Engine =="

mkdir -p src/services/taiCore/secretIncidentEngine

cat > src/services/taiCore/secretIncidentEngine/index.js <<'JS'
const secretRisk = require('../secretRiskIntelligenceEngine');
const secretUsage = require('../secretUsageTelemetryEngine');
const audit = require('../auditEngine');
const secretLockdown = require('../secretLockdownEngine');
const secretAutoRotation = require('../secretAutoRotationEngine');
const secretFailover = require('../secretFailoverEngine');
const secretDependencies = require('../secretDependencyGraphEngine');
const secretCompliance = require('../secretComplianceEngine');
const notifications = require('../notificationEngine');

function classifySeverity(input = {}) {
  const riskLevel = input.riskLevel || input.risk?.level;
  const failedAccess = Number(input.failedAccess || input.failed_access || 0);
  const affectedCount = Number(input.affectedCount || input.affected_count || 0);

  if (riskLevel === 'critical' || failedAccess >= 10 || affectedCount >= 10) return 'critical';
  if (riskLevel === 'high' || failedAccess >= 3 || affectedCount >= 5) return 'high';
  if (riskLevel === 'medium' || affectedCount >= 2) return 'medium';
  return 'low';
}

async function collectEvidence(input = {}) {
  const secretKey = input.secretKey || input.secret_key;
  if (!secretKey) throw new Error('secretKey is required.');

  const usage = await secretUsage.listUsage({
    secretKey,
    limit: input.limit || 100
  }).catch(() => []);

  const risk = await secretRisk.secretRiskProfile(secretKey, input).catch(error => ({ error: error.message }));
  const blast = await secretDependencies.blastRadius(secretKey, input).catch(error => ({ error: error.message }));
  const compliance = await secretCompliance.complianceReport(input).catch(error => ({ error: error.message }));
  const failover = await secretFailover.failoverHealth().catch(error => ({ error: error.message }));

  const auditTrail = await audit.listAudit({
    entityType: 'secret_usage',
    limit: input.limit || 100
  }).catch(() => []);

  return {
    secretKey,
    collectedAt: new Date().toISOString(),
    usage,
    risk,
    blastRadius: blast,
    complianceSummary: compliance?.vault || compliance,
    failover,
    auditTrail
  };
}

async function createIncident(input = {}) {
  const secretKey = input.secretKey || input.secret_key;
  if (!secretKey) throw new Error('secretKey is required.');

  const evidence = await collectEvidence(input);
  const failedAccess = (evidence.usage || []).filter(row => row.metadata?.success === false).length;
  const severity = classifySeverity({
    risk: evidence.risk?.risk,
    failedAccess,
    affectedCount: evidence.blastRadius?.affectedCount || 0
  });

  const incident = {
    id: `secret_incident_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    secretKey,
    title: input.title || `Secret incident: ${secretKey}`,
    severity,
    status: 'open',
    type: input.type || 'secret_security',
    createdAt: new Date().toISOString(),
    evidence,
    recommendedActions: [
      ...(evidence.risk?.recommendations || []),
      severity === 'critical' ? 'Consider emergency lockdown.' : null,
      failedAccess > 0 ? 'Investigate failed access attempts.' : null
    ].filter(Boolean)
  };

  await audit.recordSecurityEvent({
    entityType: 'secret_incident',
    action: 'secret.incident.created',
    summary: `${incident.severity.toUpperCase()} secret incident created: ${secretKey}`,
    organizationId: input.organizationId || input.organization_id || null,
    metadata: incident
  }).catch(() => null);

  if (input.targetMemberId || input.target_member_id) {
    await notifications.dispatch({
      targetMemberId: input.targetMemberId || input.target_member_id,
      title: incident.title,
      body: `Severity: ${incident.severity}. Status: ${incident.status}.`,
      notificationType: 'secret_incident',
      metadata: {
        incident_id: incident.id,
        severity: incident.severity,
        secret_key: secretKey
      }
    }).catch(() => null);
  }

  return incident;
}

async function runPlaybook(input = {}) {
  const secretKey = input.secretKey || input.secret_key;
  const playbook = input.playbook || 'investigate';

  const result = {
    secretKey,
    playbook,
    startedAt: new Date().toISOString(),
    actions: []
  };

  if (playbook === 'lockdown') {
    const lockdown = await secretLockdown.revokeSecret({
      ...input,
      reason: input.reason || 'incident_response_lockdown'
    });
    result.actions.push({ action: 'revoke_secret', success: Boolean(lockdown), result: lockdown });
  }

  if (playbook === 'rotate' || playbook === 'recover') {
    const rotated = await secretAutoRotation.rotateOne({
      ...input,
      reason: input.reason || 'incident_response_rotation'
    });
    result.actions.push({ action: 'rotate_secret', success: rotated.success, result: rotated });
  }

  if (playbook === 'investigate') {
    const evidence = await collectEvidence(input);
    result.actions.push({ action: 'collect_evidence', success: true, result: evidence });
  }

  result.completedAt = new Date().toISOString();

  await audit.recordSecurityEvent({
    entityType: 'secret_incident',
    action: `secret.incident.playbook.${playbook}`,
    summary: `Secret incident playbook executed: ${playbook}`,
    organizationId: input.organizationId || input.organization_id || null,
    metadata: result
  }).catch(() => null);

  return result;
}

async function incidentReport(input = {}) {
  const risk = await secretRisk.riskReport(input);
  const highRisk = risk.profiles.filter(p => ['critical', 'high'].includes(p.risk.level));

  return {
    generatedAt: new Date().toISOString(),
    highRiskCount: highRisk.length,
    highRiskSecrets: highRisk.map(p => ({
      secretKey: p.secretKey,
      risk: p.risk,
      recommendations: p.recommendations
    })),
    summary: risk.summary
  };
}

module.exports = {
  engine: 'secretIncidentEngine',
  version: '1.0.0',
  initialized: true,

  classifySeverity,
  collectEvidence,
  createIncident,
  runPlaybook,
  incidentReport
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()
if "secretIncidents:" not in s:
    s = s.replace(
        "  secretRisk: require('./secretRiskIntelligenceEngine')",
        "  secretRisk: require('./secretRiskIntelligenceEngine'),\n  secretIncidents: require('./secretIncidentEngine')"
    )
p.write_text(s)
PY

node -c src/services/taiCore/secretIncidentEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-R installed successfully."
