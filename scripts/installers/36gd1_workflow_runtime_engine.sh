#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-D1 : Workflow Runtime Engine =="

cat > src/services/taiCore/workflowEngine/index.js <<'JS'
const { supabase } = require('../../../config/database');
const organizationEngine = require('../organizationEngine');

function normalize(value = '') {
  return String(value || '').trim();
}

async function resolveOrg(input = {}) {
  return organizationEngine.resolveOrganizationContext(input);
}

async function createProject(input = {}) {
  const organization = await resolveOrg(input);
  const name = normalize(input.name || input.title);
  if (!organization?.id) throw new Error('organization is required.');
  if (!name) throw new Error('project name is required.');

  const slug = normalize(input.slug || name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  const payload = {
    organization_id: organization.id,
    department_id: input.departmentId || input.department_id || null,
    team_id: input.teamId || input.team_id || null,
    name,
    slug,
    product_key: input.productKey || input.product_key || null,
    status: input.status || 'active',
    priority: input.priority || 'normal',
    owner_member_id: input.ownerMemberId || input.owner_member_id || null,
    starts_at: input.startsAt || input.starts_at || null,
    due_at: input.dueAt || input.due_at || null,
    metadata: input.metadata || {}
  };

  const { data, error } = await supabase
    .from('tai_projects')
    .insert(payload)
    .select('*')
    .single();

  if (error) throw new Error(`Failed to create project: ${error.message}`);
  return data;
}

async function listProjects(input = {}) {
  const organization = await resolveOrg(input);

  let query = supabase
    .from('tai_projects')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(Math.min(Math.max(Number(input.limit) || 50, 1), 500));

  if (organization?.id) query = query.eq('organization_id', organization.id);
  if (input.productKey || input.product_key) query = query.eq('product_key', input.productKey || input.product_key);
  if (input.status) query = query.eq('status', input.status);

  const { data, error } = await query;
  if (error) throw new Error(`Failed to list projects: ${error.message}`);
  return data || [];
}

async function createTask(input = {}) {
  const title = normalize(input.title);
  if (!title) throw new Error('task title is required.');

  const payload = {
    project_id: input.projectId || input.project_id || null,
    assigned_to: input.assignedTo || input.assigned_to || null,
    assigned_by: input.assignedBy || input.assigned_by || null,
    title,
    description: input.description || null,
    task_type: input.taskType || input.task_type || 'general',
    status: input.status || 'open',
    priority: input.priority || 'normal',
    due_at: input.dueAt || input.due_at || null,
    completed_at: input.completedAt || input.completed_at || null,
    result_summary: input.resultSummary || input.result_summary || null,
    metadata: input.metadata || {}
  };

  const { data, error } = await supabase
    .from('tai_tasks')
    .insert(payload)
    .select('*')
    .single();

  if (error) throw new Error(`Failed to create task: ${error.message}`);
  return data;
}

async function listTasks(input = {}) {
  let query = supabase
    .from('tai_tasks')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(Math.min(Math.max(Number(input.limit) || 50, 1), 500));

  if (input.projectId || input.project_id) query = query.eq('project_id', input.projectId || input.project_id);
  if (input.assignedTo || input.assigned_to) query = query.eq('assigned_to', input.assignedTo || input.assigned_to);
  if (input.status) query = query.eq('status', input.status);

  const { data, error } = await query;
  if (error) throw new Error(`Failed to list tasks: ${error.message}`);
  return data || [];
}

async function updateTaskStatus({ taskId, task_id, status, resultSummary = null } = {}) {
  const id = taskId || task_id;
  if (!id) throw new Error('taskId is required.');
  if (!status) throw new Error('status is required.');

  const patch = {
    status,
    updated_at: new Date().toISOString()
  };

  if (status === 'completed') patch.completed_at = new Date().toISOString();
  if (resultSummary) patch.result_summary = resultSummary;

  const { data, error } = await supabase
    .from('tai_tasks')
    .update(patch)
    .eq('id', id)
    .select('*')
    .maybeSingle();

  if (error) throw new Error(`Failed to update task status: ${error.message}`);
  return data || null;
}

async function completeTask(input = {}) {
  return updateTaskStatus({
    ...input,
    status: 'completed'
  });
}

async function createActivity(input = {}) {
  const action = normalize(input.action);
  const entityType = normalize(input.entityType || input.entity_type);
  if (!action) throw new Error('activity action is required.');
  if (!entityType) throw new Error('activity entityType is required.');

  const payload = {
    actor_member_id: input.actorMemberId || input.actor_member_id || null,
    entity_type: entityType,
    entity_id: input.entityId || input.entity_id || null,
    action,
    summary: input.summary || null,
    metadata: input.metadata || {}
  };

  const { data, error } = await supabase
    .from('tai_activity_feed')
    .insert(payload)
    .select('*')
    .single();

  if (error) throw new Error(`Failed to create activity: ${error.message}`);
  return data;
}

async function listActivity(input = {}) {
  let query = supabase
    .from('tai_activity_feed')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(Math.min(Math.max(Number(input.limit) || 50, 1), 500));

  if (input.entityType || input.entity_type) query = query.eq('entity_type', input.entityType || input.entity_type);
  if (input.entityId || input.entity_id) query = query.eq('entity_id', input.entityId || input.entity_id);

  const { data, error } = await query;
  if (error) throw new Error(`Failed to list activity: ${error.message}`);
  return data || [];
}

async function runWorkflow(input = {}) {
  const project = input.projectId || input.project_id
    ? null
    : await createProject({
        ...input,
        name: input.name || input.title || 'Untitled Workflow',
        metadata: {
          ...(input.metadata || {}),
          runtime_created: true
        }
      });

  const task = input.createTask === false ? null : await createTask({
    projectId: input.projectId || input.project_id || project?.id || null,
    title: input.taskTitle || input.title || 'Workflow Task',
    description: input.description || null,
    taskType: input.taskType || input.task_type || 'workflow',
    metadata: input.metadata || {}
  });

  await createActivity({
    entityType: 'workflow',
    entityId: task?.id || project?.id || null,
    action: 'workflow.started',
    summary: input.summary || 'Workflow started',
    metadata: {
      project_id: project?.id || input.projectId || input.project_id || null,
      task_id: task?.id || null,
      product_key: input.productKey || input.product_key || null
    }
  });

  return {
    success: true,
    project,
    task
  };
}

module.exports = {
  engine: 'workflowRuntimeEngine',
  version: '1.0.0',
  initialized: true,

  createProject,
  listProjects,
  createTask,
  listTasks,
  updateTaskStatus,
  completeTask,
  createActivity,
  listActivity,
  runWorkflow
};
JS

node -c src/services/taiCore/workflowEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-D1 installed successfully."
