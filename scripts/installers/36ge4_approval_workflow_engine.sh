#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-E4 : Approval Workflow Engine =="

cat > src/services/taiCore/approvalEngine/index.js <<'JS'
const { supabase } = require('../../../config/database');
const audit = require('../auditEngine');
const activity = require('../activityEngine');
const notifications = require('../notificationEngine');

function clean(value = '') {
  return String(value || '').trim();
}

function clampLimit(value, fallback = 50) {
  return Math.min(Math.max(Number(value) || fallback, 1), 500);
}

async function requestApproval(input = {}) {
  const entityType = clean(input.entityType || input.entity_type);
  const title = clean(input.title);

  if (!entityType) throw new Error('entityType is required.');
  if (!title) throw new Error('title is required.');

  const payload = {
    requested_by: input.requestedBy || input.requested_by || null,
    reviewed_by: input.reviewedBy || input.reviewed_by || null,
    entity_type: entityType,
    entity_id: input.entityId || input.entity_id || null,
    title,
    request_body: input.requestBody || input.request_body || null,
    status: input.status || 'pending',
    metadata: input.metadata || {}
  };

  const { data, error } = await supabase
    .from('tai_approvals')
    .insert(payload)
    .select('*')
    .single();

  if (error) throw new Error(`Failed to request approval: ${error.message}`);

  await activity.recordActivity({
    actorMemberId: payload.requested_by,
    entityType: 'approval',
    entityId: data.id,
    action: 'approval.requested',
    summary: title,
    metadata: {
      entity_type: entityType,
      entity_id: payload.entity_id
    }
  }).catch(() => null);

  if (payload.reviewed_by) {
    await notifications.dispatch({
      targetMemberId: payload.reviewed_by,
      title: `Approval requested: ${title}`,
      body: payload.request_body,
      notificationType: 'approval',
      metadata: { approval_id: data.id }
    }).catch(() => null);
  }

  return data;
}

async function listApprovals(input = {}) {
  let query = supabase
    .from('tai_approvals')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(clampLimit(input.limit));

  if (input.status) query = query.eq('status', input.status);
  if (input.requestedBy || input.requested_by) query = query.eq('requested_by', input.requestedBy || input.requested_by);
  if (input.reviewedBy || input.reviewed_by) query = query.eq('reviewed_by', input.reviewedBy || input.reviewed_by);
  if (input.entityType || input.entity_type) query = query.eq('entity_type', input.entityType || input.entity_type);
  if (input.entityId || input.entity_id) query = query.eq('entity_id', input.entityId || input.entity_id);

  const { data, error } = await query;
  if (error) throw new Error(`Failed to list approvals: ${error.message}`);
  return data || [];
}

async function getApproval(approvalId) {
  if (!approvalId) return null;

  const { data, error } = await supabase
    .from('tai_approvals')
    .select('*')
    .eq('id', approvalId)
    .maybeSingle();

  if (error) throw new Error(`Failed to fetch approval: ${error.message}`);
  return data || null;
}

async function decideApproval({ approvalId, reviewedBy = null, status, decisionNote = null } = {}) {
  if (!approvalId) throw new Error('approvalId is required.');
  if (!status) throw new Error('status is required.');

  const before = await getApproval(approvalId);

  const patch = {
    status,
    reviewed_by: reviewedBy || before?.reviewed_by || null,
    decision_note: decisionNote,
    decided_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };

  const { data, error } = await supabase
    .from('tai_approvals')
    .update(patch)
    .eq('id', approvalId)
    .select('*')
    .maybeSingle();

  if (error) throw new Error(`Failed to decide approval: ${error.message}`);

  await audit.recordAudit({
    actorMemberId: patch.reviewed_by,
    entityType: 'approval',
    entityId: approvalId,
    action: `approval.${status}`,
    summary: decisionNote || `Approval ${status}`,
    beforeData: before,
    afterData: data,
    metadata: { approval_id: approvalId }
  }).catch(() => null);

  return data || null;
}

async function approveApproval(input = {}) {
  return decideApproval({
    ...input,
    status: 'approved'
  });
}

async function rejectApproval(input = {}) {
  return decideApproval({
    ...input,
    status: 'rejected'
  });
}

async function returnForEdit(input = {}) {
  return decideApproval({
    ...input,
    status: 'returned'
  });
}

async function cancelApproval({ approvalId, reason = null } = {}) {
  return decideApproval({
    approvalId,
    status: 'cancelled',
    decisionNote: reason
  });
}

module.exports = {
  engine: 'approvalWorkflowEngine',
  version: '1.0.0',
  initialized: true,

  requestApproval,
  listApprovals,
  getApproval,
  decideApproval,
  approveApproval,
  rejectApproval,
  returnForEdit,
  cancelApproval
};
JS

node -c src/services/taiCore/approvalEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-E4 installed successfully."
