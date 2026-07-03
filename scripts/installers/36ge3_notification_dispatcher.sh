#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-E3 : Notification Dispatcher =="

cat > src/services/taiCore/notificationEngine/index.js <<'JS'
const { supabase } = require('../../../config/database');
const activity = require('../activityEngine');

function clampLimit(value, fallback = 50) {
  return Math.min(Math.max(Number(value) || fallback, 1), 500);
}

async function createNotification(input = {}) {
  const targetMemberId = input.targetMemberId || input.target_member_id || null;
  const title = String(input.title || '').trim();

  if (!targetMemberId) throw new Error('targetMemberId is required.');
  if (!title) throw new Error('title is required.');

  const payload = {
    target_member_id: targetMemberId,
    title,
    body: input.body || null,
    notification_type: input.notificationType || input.notification_type || 'general',
    status: input.status || 'unread',
    metadata: input.metadata || {}
  };

  const { data, error } = await supabase
    .from('tai_notifications')
    .insert(payload)
    .select('*')
    .single();

  if (error) throw new Error(`Failed to create notification: ${error.message}`);

  await activity.recordActivity({
    actorMemberId: null,
    entityType: 'notification',
    entityId: data.id,
    action: 'notification.created',
    summary: title,
    metadata: {
      target_member_id: targetMemberId,
      notification_type: payload.notification_type
    }
  }).catch(() => null);

  return data;
}

async function listNotifications(input = {}) {
  let query = supabase
    .from('tai_notifications')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(clampLimit(input.limit));

  if (input.targetMemberId || input.target_member_id) {
    query = query.eq('target_member_id', input.targetMemberId || input.target_member_id);
  }

  if (input.status) query = query.eq('status', input.status);
  if (input.notificationType || input.notification_type) {
    query = query.eq('notification_type', input.notificationType || input.notification_type);
  }

  const { data, error } = await query;
  if (error) throw new Error(`Failed to list notifications: ${error.message}`);
  return data || [];
}

async function markRead(notificationId) {
  if (!notificationId) throw new Error('notificationId is required.');

  const { data, error } = await supabase
    .from('tai_notifications')
    .update({
      status: 'read',
      read_at: new Date().toISOString()
    })
    .eq('id', notificationId)
    .select('*')
    .maybeSingle();

  if (error) throw new Error(`Failed to mark notification read: ${error.message}`);
  return data || null;
}

async function markUnread(notificationId) {
  if (!notificationId) throw new Error('notificationId is required.');

  const { data, error } = await supabase
    .from('tai_notifications')
    .update({
      status: 'unread',
      read_at: null
    })
    .eq('id', notificationId)
    .select('*')
    .maybeSingle();

  if (error) throw new Error(`Failed to mark notification unread: ${error.message}`);
  return data || null;
}

async function getUnreadCount(input = {}) {
  const rows = await listNotifications({
    ...input,
    status: 'unread',
    limit: 500
  });

  return rows.length;
}

async function dispatch(input = {}) {
  return createNotification({
    ...input,
    notificationType: input.notificationType || input.notification_type || 'dispatch'
  });
}

async function dispatchBulk({ targetMemberIds = [], title, body = null, notificationType = 'bulk', metadata = {} } = {}) {
  const results = [];

  for (const targetMemberId of targetMemberIds) {
    results.push(await createNotification({
      targetMemberId,
      title,
      body,
      notificationType,
      metadata
    }));
  }

  return {
    success: true,
    count: results.length,
    items: results
  };
}

module.exports = {
  engine: 'notificationDispatcher',
  version: '1.0.0',
  initialized: true,

  createNotification,
  listNotifications,
  markRead,
  markUnread,
  getUnreadCount,
  dispatch,
  dispatchBulk
};
JS

node -c src/services/taiCore/notificationEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-E3 installed successfully."
