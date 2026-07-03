#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-D2 : Task Assignment Engine =="

mkdir -p src/services/taiCore/taskAssignmentEngine

cat > src/services/taiCore/taskAssignmentEngine/index.js <<'JS'
const { supabase } = require('../../../config/database');
const workflow = require('../workflowEngine');

function id(value) {
  return value ? String(value).trim() : null;
}

async function getTask(taskId) {
  const task_id = id(taskId);
  if (!task_id) return null;

  const { data, error } = await supabase
    .from('tai_tasks')
    .select('*')
    .eq('id', task_id)
    .maybeSingle();

  if (error) throw new Error(`Failed to fetch task: ${error.message}`);
  return data || null;
}

async function assignTask({ taskId, task_id, assignedTo, assigned_to, assignedBy = null, assigned_by = null } = {}) {
  const finalTaskId = id(taskId || task_id);
  const finalAssignee = id(assignedTo || assigned_to);
  const finalAssignedBy = id(assignedBy || assigned_by);

  if (!finalTaskId) throw new Error('taskId is required.');
  if (!finalAssignee) throw new Error('assignedTo is required.');

  const { data, error } = await supabase
    .from('tai_tasks')
    .update({
      assigned_to: finalAssignee,
      assigned_by: finalAssignedBy,
      status: 'assigned',
      updated_at: new Date().toISOString()
    })
    .eq('id', finalTaskId)
    .select('*')
    .maybeSingle();

  if (error) throw new Error(`Failed to assign task: ${error.message}`);

  await workflow.createActivity({
    actorMemberId: finalAssignedBy,
    entityType: 'task',
    entityId: finalTaskId,
    action: 'task.assigned',
    summary: `Task assigned to ${finalAssignee}`,
    metadata: { assigned_to: finalAssignee }
  }).catch(() => null);

  return data || null;
}

async function reassignTask(input = {}) {
  return assignTask(input);
}

async function claimTask({ taskId, task_id, memberId, member_id } = {}) {
  return assignTask({
    taskId: taskId || task_id,
    assignedTo: memberId || member_id,
    assignedBy: memberId || member_id
  });
}

async function acceptAssignment({ taskId, task_id, memberId, member_id } = {}) {
  const finalTaskId = id(taskId || task_id);
  const finalMemberId = id(memberId || member_id);

  if (!finalTaskId) throw new Error('taskId is required.');

  const existing = await getTask(finalTaskId);
  if (!existing) throw new Error('Task not found.');

  if (finalMemberId && existing.assigned_to && existing.assigned_to !== finalMemberId) {
    throw new Error('Task is assigned to another member.');
  }

  return workflow.updateTaskStatus({
    taskId: finalTaskId,
    status: 'accepted'
  });
}

async function rejectAssignment({ taskId, task_id, memberId, member_id, reason = null } = {}) {
  const finalTaskId = id(taskId || task_id);
  const finalMemberId = id(memberId || member_id);

  if (!finalTaskId) throw new Error('taskId is required.');

  const { data, error } = await supabase
    .from('tai_tasks')
    .update({
      status: 'rejected',
      result_summary: reason,
      updated_at: new Date().toISOString()
    })
    .eq('id', finalTaskId)
    .select('*')
    .maybeSingle();

  if (error) throw new Error(`Failed to reject assignment: ${error.message}`);

  await workflow.createActivity({
    actorMemberId: finalMemberId,
    entityType: 'task',
    entityId: finalTaskId,
    action: 'task.rejected',
    summary: reason || 'Task assignment rejected',
    metadata: { reason }
  }).catch(() => null);

  return data || null;
}

async function listAssignedTasks({ memberId, member_id, status = null, limit = 50 } = {}) {
  const finalMemberId = id(memberId || member_id);
  if (!finalMemberId) return [];

  return workflow.listTasks({
    assignedTo: finalMemberId,
    status,
    limit
  });
}

async function getWorkload({ memberId, member_id } = {}) {
  const finalMemberId = id(memberId || member_id);
  if (!finalMemberId) return { memberId: null, open: 0, assigned: 0, accepted: 0, completed: 0, total: 0 };

  const tasks = await listAssignedTasks({ memberId: finalMemberId, limit: 500 });

  const count = (status) => tasks.filter(t => t.status === status).length;

  return {
    memberId: finalMemberId,
    open: count('open'),
    assigned: count('assigned'),
    accepted: count('accepted'),
    completed: count('completed'),
    total: tasks.length
  };
}

module.exports = {
  engine: 'taskAssignmentEngine',
  version: '1.0.0',
  initialized: true,

  getTask,
  assignTask,
  reassignTask,
  claimTask,
  acceptAssignment,
  rejectAssignment,
  listAssignedTasks,
  getWorkload
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()
if "taskAssignments:" not in s:
    s = s.replace(
        "  workflow: require('./workflowEngine'),",
        "  workflow: require('./workflowEngine'),\n  taskAssignments: require('./taskAssignmentEngine'),"
    )
p.write_text(s)
PY

node -c src/services/taiCore/taskAssignmentEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-D2 installed successfully."
