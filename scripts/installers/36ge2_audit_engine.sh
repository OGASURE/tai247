#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-E2 : Audit Engine =="

mkdir -p src/services/taiCore/auditEngine

cat > src/services/taiCore/auditEngine/index.js <<'JS'
const { supabase } = require('../../../config/database');
const activity = require('../activityEngine');

function clean(value = '') {
  return String(value || '').trim();
}

function clampLimit(value, fallback = 50) {
  return Math.min(Math.max(Number(value) || fallback, 1), 500);
}

async function recordAudit(input = {}) {
  const entityType = clean(input.entityType || input.entity_type);
  const action = clean(input.action);

  if (!entityType) throw new Error('entityType is required.');
  if (!action) throw new Error('action is required.');

  return activity.recordActivity({
    actorMemberId: input.actorMemberId || input.actor_member_id || null,
    entityType,
    entityId: input.entityId || input.entity_id || null,
    action,
    summary: input.summary || null,
    productKey: input.productKey || input.product_key || null,
    channel: input.channel || null,
    organizationId: input.organizationId || input.organization_id || null,
    metadata: {
      ...(input.metadata || {}),
      audit: true,
      severity: input.severity || 'info',
      before_data: input.beforeData || input.before_data || null,
      after_data: input.afterData || input.after_data || null,
      actor_user_id: input.actorUserId || input.actor_user_id || null,
      session_id: input.sessionId || input.session_id || null,
      ip_address: input.ipAddress || input.ip_address || null,
      user_agent: input.userAgent || input.user_agent || null
    }
  });
}

async function listAudit(input = {}) {
  let rows = await activity.listActivity({
    entityType: input.entityType || input.entity_type,
    entityId: input.entityId || input.entity_id,
    action: input.action || null,
    limit: clampLimit(input.limit)
  });

  return rows.filter(row => row?.metadata?.audit === true);
}

async function getEntityAuditTrail(input = {}) {
  return listAudit(input);
}

async function recordSecurityEvent(input = {}) {
  return recordAudit({
    ...input,
    entityType: input.entityType || input.entity_type || 'security',
    action: input.action || 'security.event',
    severity: input.severity || 'warning'
  });
}

async function recordAccessDenied(input = {}) {
  return recordAudit({
    ...input,
    entityType: input.entityType || input.entity_type || 'authorization',
    action: input.action || 'access.denied',
    severity: 'warning',
    summary: input.summary || 'Access denied'
  });
}

module.exports = {
  engine: 'auditEngine',
  version: '1.0.0',
  initialized: true,

  recordAudit,
  listAudit,
  getEntityAuditTrail,
  recordSecurityEvent,
  recordAccessDenied
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()
if "audit:" not in s:
    s = s.replace(
        "  activity: require('./activityEngine'),",
        "  activity: require('./activityEngine'),\n  audit: require('./auditEngine'),"
    )
p.write_text(s)
PY

node -c src/services/taiCore/auditEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-E2 installed successfully."
