#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-W10 : Secret Intelligence Scheduler & Continuous Operations Engine =="

mkdir -p src/services/taiCore/secretIntelligenceSchedulerEngine

cat > src/services/taiCore/secretIntelligenceSchedulerEngine/index.js <<'JS'
'use strict';

const secretMonitoring = require('../secretIntelligenceMonitoringEngine');
const secretAutonomous = require('../secretIntelligenceAutonomousEngine');
const secretPlanning = require('../secretIntelligencePlanningEngine');
const secretOptimization = require('../secretIntelligenceOptimizationEngine');
const secretPrediction = require('../secretIntelligencePredictionEngine');
const secretAutomation = require('../secretAutomationWorkflowEngine');
const secretMemory = require('../secretIntelligenceMemoryEngine');
const audit = require('../auditEngine');
const notifications = require('../notificationEngine');

const scheduleStore = new Map();
const runHistory = [];
const MAX_HISTORY = 500;

const TASK_TYPES = [
  'monitoring',
  'heartbeat',
  'prediction',
  'optimization',
  'planning',
  'autonomous_assessment',
  'autonomous_orchestration',
  'maintenance',
  'critical_notification',
  'report'
];

const SCHEDULE_STATUS = [
  'enabled',
  'disabled',
  'paused',
  'completed',
  'failed'
];

function now() {
  return new Date().toISOString();
}

function id(prefix = 'sched') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function normalize(value = '') {
  return String(value || '').trim().toLowerCase();
}

function minutes(value) {
  return Number(value || 0) * 60 * 1000;
}

function safeDate(value) {
  const d = value ? new Date(value) : new Date();
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

function nextRunAt(schedule = {}, from = new Date()) {
  if (schedule.runAt || schedule.run_at) return safeDate(schedule.runAt || schedule.run_at).toISOString();

  const intervalMs =
    Number(schedule.intervalMs || schedule.interval_ms || 0) ||
    minutes(schedule.intervalMinutes || schedule.interval_minutes || 0) ||
    minutes(15);

  return new Date(from.getTime() + intervalMs).toISOString();
}

function createSchedule(input = {}) {
  const schedule = {
    id: input.id || id('secret_schedule'),
    name: input.name || input.title || 'Secret Intelligence Schedule',
    type: TASK_TYPES.includes(normalize(input.type)) ? normalize(input.type) : 'monitoring',
    status: input.status || 'enabled',
    intervalMs:
      Number(input.intervalMs || input.interval_ms || 0) ||
      minutes(input.intervalMinutes || input.interval_minutes || 15),
    runAt: input.runAt || input.run_at || null,
    nextRunAt: input.nextRunAt || input.next_run_at || nextRunAt(input),
    lastRunAt: null,
    runCount: 0,
    failureCount: 0,
    maxRuns: input.maxRuns || input.max_runs || null,
    payload: input.payload || {},
    createdAt: now(),
    updatedAt: now(),
    metadata: input.metadata || {}
  };

  scheduleStore.set(schedule.id, schedule);

  secretMonitoring.publishEvent({
    type: 'secret.schedule.created',
    category: 'system',
    level: 'notice',
    message: `Schedule created: ${schedule.name}`,
    metadata: { scheduleId: schedule.id, type: schedule.type }
  });

  return schedule;
}

function getSchedule(scheduleId) {
  return scheduleStore.get(scheduleId) || null;
}

function listSchedules(input = {}) {
  let rows = Array.from(scheduleStore.values());

  if (input.status) rows = rows.filter(s => s.status === input.status);
  if (input.type) rows = rows.filter(s => s.type === normalize(input.type));

  return rows.sort((a, b) => String(a.nextRunAt).localeCompare(String(b.nextRunAt)));
}

function updateSchedule(scheduleId, patch = {}) {
  const existing = getSchedule(scheduleId);
  if (!existing) return { updated: false, error: 'schedule_not_found', scheduleId };

  const updated = {
    ...existing,
    ...patch,
    id: existing.id,
    updatedAt: now()
  };

  scheduleStore.set(scheduleId, updated);
  return { updated: true, schedule: updated };
}

function pauseSchedule(scheduleId) {
  return updateSchedule(scheduleId, { status: 'paused' });
}

function resumeSchedule(scheduleId) {
  const existing = getSchedule(scheduleId);
  return updateSchedule(scheduleId, {
    status: 'enabled',
    nextRunAt: nextRunAt(existing || {})
  });
}

function disableSchedule(scheduleId) {
  return updateSchedule(scheduleId, { status: 'disabled' });
}

function dueSchedules(input = {}) {
  const at = safeDate(input.at || input.now || now()).getTime();

  return listSchedules({ status: 'enabled' }).filter(s => {
    if (!s.nextRunAt) return false;
    return safeDate(s.nextRunAt).getTime() <= at;
  });
}

async function executeTask(schedule = {}, input = {}) {
  const payload = {
    ...(schedule.payload || {}),
    ...(input.payload || {}),
    scheduleId: schedule.id,
    scheduledTaskType: schedule.type
  };

  switch (schedule.type) {
    case 'heartbeat':
      return secretMonitoring.heartbeat(payload);

    case 'monitoring':
      return secretMonitoring.monitorOnce(payload);

    case 'prediction':
      return secretPrediction.executiveForecast(payload);

    case 'optimization':
      return secretOptimization.optimizationReport(payload);

    case 'planning':
      return secretPlanning.executionBrief(payload);

    case 'autonomous_assessment':
      return secretAutonomous.autonomousAssessment(payload);

    case 'autonomous_orchestration':
      return secretAutonomous.orchestrate({
        mode: 'recommend_only',
        ...payload
      });

    case 'maintenance':
      return secretAutomation.runScheduledMaintenance({
        dryRun: payload.dryRun !== false,
        ...payload
      });

    case 'critical_notification':
      return secretMonitoring.notifyCriticalEvents(payload);

    case 'report':
      return secretMonitoring.monitoringReport(payload);

    default:
      return { error: 'unknown_task_type', type: schedule.type };
  }
}

async function runSchedule(scheduleId, input = {}) {
  const schedule = getSchedule(scheduleId);
  if (!schedule) return { success: false, error: 'schedule_not_found', scheduleId };

  const startedAt = now();
  let success = false;
  let result = null;
  let error = null;

  try {
    result = await executeTask(schedule, input);
    success = !result?.error;
  } catch (err) {
    error = err.message;
    success = false;
  }

  const finishedAt = now();

  const record = {
    id: id('secret_schedule_run'),
    scheduleId,
    type: schedule.type,
    startedAt,
    finishedAt,
    success,
    error,
    resultSummary: result
      ? {
          keys: Object.keys(result).slice(0, 20),
          error: result.error || null,
          timedOut: result.timedOut || false
        }
      : null
  };

  runHistory.push(record);
  while (runHistory.length > MAX_HISTORY) runHistory.shift();

  const nextStatus =
    schedule.maxRuns && schedule.runCount + 1 >= Number(schedule.maxRuns)
      ? 'completed'
      : schedule.status;

  scheduleStore.set(scheduleId, {
    ...schedule,
    status: nextStatus,
    lastRunAt: finishedAt,
    nextRunAt: nextStatus === 'enabled' ? nextRunAt(schedule, new Date()) : schedule.nextRunAt,
    runCount: schedule.runCount + 1,
    failureCount: schedule.failureCount + (success ? 0 : 1),
    updatedAt: now()
  });

  secretMonitoring.publishEvent({
    type: success ? 'secret.schedule.run.completed' : 'secret.schedule.run.failed',
    category: 'system',
    level: success ? 'notice' : 'error',
    message: `Scheduled task ${success ? 'completed' : 'failed'}: ${schedule.name}`,
    metadata: record
  });

  audit.recordSecurityEvent({
    entityType: 'secret_schedule',
    entityId: scheduleId,
    action: success ? 'secret.schedule.completed' : 'secret.schedule.failed',
    summary: `Schedule ${schedule.name} ${success ? 'completed' : 'failed'}.`,
    metadata: record
  }).catch(() => null);

  secretMemory.remember({
    type: 'schedule_run',
    topic: 'secret_scheduler',
    content: `Schedule run ${success ? 'completed' : 'failed'}: ${schedule.name}`,
    importance: success ? 50 : 80,
    metadata: record
  });

  return {
    success,
    schedule: getSchedule(scheduleId),
    record,
    result
  };
}

async function runDueSchedules(input = {}) {
  const due = dueSchedules(input);
  const results = [];

  for (const schedule of due) {
    results.push(await runSchedule(schedule.id, input));
  }

  return {
    generatedAt: now(),
    due: due.length,
    results
  };
}

function listRunHistory(input = {}) {
  const limit = Number(input.limit || 50);
  let rows = runHistory.slice();

  if (input.scheduleId || input.schedule_id) {
    const scheduleId = input.scheduleId || input.schedule_id;
    rows = rows.filter(r => r.scheduleId === scheduleId);
  }

  if (input.success !== undefined) {
    rows = rows.filter(r => r.success === Boolean(input.success));
  }

  return rows.slice(-limit).reverse();
}

function schedulerDashboard(input = {}) {
  const schedules = listSchedules();
  const enabled = schedules.filter(s => s.status === 'enabled');
  const due = dueSchedules(input);

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Scheduler Dashboard',
    scheduleCount: schedules.length,
    enabledCount: enabled.length,
    dueCount: due.length,
    failureCount: schedules.reduce((sum, s) => sum + Number(s.failureCount || 0), 0),
    recentRuns: listRunHistory({ limit: input.limit || 10 }),
    schedules: schedules.slice(0, Number(input.scheduleLimit || 20))
  };
}

async function continuousOpsReport(input = {}) {
  const dashboard = schedulerDashboard(input);
  const monitoring = input.includeMonitoring === false
    ? null
    : await secretMonitoring.monitoringReport({
        skipSnapshot: true,
        limit: input.limit || 10
      });

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Continuous Operations Report',
    dashboard,
    monitoring
  };
}

function installDefaultSchedules(input = {}) {
  const defaults = [
    {
      name: 'Secret Monitoring Heartbeat',
      type: 'heartbeat',
      intervalMinutes: 5,
      payload: { ...input.payload }
    },
    {
      name: 'Secret Monitoring Snapshot',
      type: 'monitoring',
      intervalMinutes: 15,
      payload: { limit: 5, usageLimit: 20, ...input.payload }
    },
    {
      name: 'Secret Prediction Forecast',
      type: 'prediction',
      intervalMinutes: 60,
      payload: { horizon: '24h', limit: 5, usageLimit: 20, ...input.payload }
    },
    {
      name: 'Secret Critical Notification Sweep',
      type: 'critical_notification',
      intervalMinutes: 30,
      payload: { limit: 20, ...input.payload }
    }
  ];

  return defaults.map(createSchedule);
}

async function notifySchedulerReport(input = {}) {
  const report = await continuousOpsReport(input);

  if (input.targetMemberId || input.target_member_id) {
    await notifications.dispatch({
      targetMemberId: input.targetMemberId || input.target_member_id,
      title: 'Secret Scheduler Report',
      body: `${report.dashboard.scheduleCount} schedules; ${report.dashboard.dueCount} due.`,
      notificationType: 'secret_scheduler_report',
      metadata: report
    }).catch(() => null);
  }

  return report;
}

module.exports = {
  engine: 'secretIntelligenceSchedulerEngine',
  version: '1.0.0',
  initialized: true,

  TASK_TYPES,
  SCHEDULE_STATUS,

  createSchedule,
  getSchedule,
  listSchedules,
  updateSchedule,
  pauseSchedule,
  resumeSchedule,
  disableSchedule,
  dueSchedules,

  executeTask,
  runSchedule,
  runDueSchedules,
  listRunHistory,

  schedulerDashboard,
  continuousOpsReport,
  installDefaultSchedules,
  notifySchedulerReport
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()

if "secretScheduler:" not in s:
    s = s.replace(
        "  secretMonitoring: require('./secretIntelligenceMonitoringEngine')",
        "  secretMonitoring: require('./secretIntelligenceMonitoringEngine'),\n  secretScheduler: require('./secretIntelligenceSchedulerEngine')"
    )

p.write_text(s)
PY

node -c src/services/taiCore/secretIntelligenceSchedulerEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-W10 installed successfully."
