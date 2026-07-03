#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-E1 : Activity Engine =="

cat > src/services/taiCore/activityEngine/index.js <<'JS'
const { supabase } = require('../../../config/database');

function clean(value = '') {
  return String(value || '').trim();
}

function clampLimit(value, fallback = 50) {
  return Math.min(Math.max(Number(value) || fallback, 1), 500);
}

async function recordActivity(input = {}) {
  const entityType = clean(input.entityType || input.entity_type);
  const action = clean(input.action);

  if (!entityType) throw new Error('entityType is required.');
  if (!action) throw new Error('action is required.');

  const payload = {
    actor_member_id: input.actorMemberId || input.actor_member_id || null,
    entity_type: entityType,
    entity_id: input.entityId || input.entity_id || null,
    action,
    summary: input.summary || null,
    metadata: {
      ...(input.metadata || {}),
      product_key: input.productKey || input.product_key || null,
      channel: input.channel || null,
      organization_id: input.organizationId || input.organization_id || null
    }
  };

  const { data, error } = await supabase
    .from('tai_activity_feed')
    .insert(payload)
    .select('*')
    .single();

  if (error) throw new Error(`Failed to record activity: ${error.message}`);
  return data;
}

async function listActivity(input = {}) {
  let query = supabase
    .from('tai_activity_feed')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(clampLimit(input.limit));

  if (input.entityType || input.entity_type) {
    query = query.eq('entity_type', input.entityType || input.entity_type);
  }

  if (input.entityId || input.entity_id) {
    query = query.eq('entity_id', input.entityId || input.entity_id);
  }

  if (input.action) {
    query = query.eq('action', input.action);
  }

  const { data, error } = await query;
  if (error) throw new Error(`Failed to list activity: ${error.message}`);
  return data || [];
}

async function getEntityTimeline({ entityType, entity_type, entityId, entity_id, limit = 50 } = {}) {
  return listActivity({
    entityType: entityType || entity_type,
    entityId: entityId || entity_id,
    limit
  });
}

async function recordSystemEvent(input = {}) {
  return recordActivity({
    ...input,
    actorMemberId: null,
    entityType: input.entityType || input.entity_type || 'system',
    action: input.action || 'system.event'
  });
}

async function recordProductEvent(input = {}) {
  const productKey = input.productKey || input.product_key;
  if (!productKey) throw new Error('productKey is required.');

  return recordActivity({
    ...input,
    entityType: input.entityType || input.entity_type || 'product',
    action: input.action || `${productKey}.event`,
    productKey
  });
}

async function recordUserEvent(input = {}) {
  return recordActivity({
    ...input,
    entityType: input.entityType || input.entity_type || 'user',
    action: input.action || 'user.event'
  });
}

module.exports = {
  engine: 'activityEngine',
  version: '1.0.0',
  initialized: true,

  recordActivity,
  listActivity,
  getEntityTimeline,
  recordSystemEvent,
  recordProductEvent,
  recordUserEvent
};
JS

node -c src/services/taiCore/activityEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-E1 installed successfully."
