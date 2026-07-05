#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-W21 : Secret Intelligence State & Runtime Context Engine =="

mkdir -p src/services/taiCore/secretIntelligenceStateEngine
mkdir -p docs/secret-intelligence/state

cat > src/services/taiCore/secretIntelligenceStateEngine/index.js <<'JS'
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../../..');
const STATE_DOCS = path.join(ROOT, 'docs/secret-intelligence/state');

const STATE_SCOPES = [
  'global',
  'module',
  'workflow',
  'session',
  'user',
  'runtime',
  'incident',
  'system'
];

const STATE_STATUS = [
  'active',
  'locked',
  'expired',
  'archived',
  'restored'
];

const stateStore = new Map();
const snapshotStore = [];
const lockStore = new Map();
const historyStore = [];

const MAX_HISTORY = 1000;
const MAX_SNAPSHOTS = 300;

function now() {
  return new Date().toISOString();
}

function id(prefix = 'state') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function normalize(value = '') {
  return String(value || '').trim();
}

function stateKey(input = {}) {
  const scope = input.scope || 'global';
  const key = input.key || input.name || 'default';
  return `${scope}:${key}`;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value ?? null));
}

function recordHistory(row = {}) {
  const record = {
    id: row.id || id('state_history'),
    createdAt: now(),
    ...row
  };

  historyStore.push(record);
  while (historyStore.length > MAX_HISTORY) historyStore.shift();

  return record;
}

function isLocked(input = {}) {
  const key = typeof input === 'string' ? input : stateKey(input);
  const lock = lockStore.get(key);

  if (!lock) return false;

  if (lock.expiresAt && Date.parse(lock.expiresAt) <= Date.now()) {
    lockStore.delete(key);
    return false;
  }

  return true;
}

function lockState(input = {}) {
  const key = stateKey(input);
  const expiresMs = Number(input.expiresMs || input.expires_ms || 300000);

  const lock = {
    key,
    lockedAt: now(),
    expiresAt: new Date(Date.now() + expiresMs).toISOString(),
    owner: input.owner || input.moduleId || input.module_id || null,
    reason: input.reason || null
  };

  lockStore.set(key, lock);

  recordHistory({
    action: 'lock',
    key,
    scope: input.scope || 'global',
    metadata: lock
  });

  return lock;
}

function unlockState(input = {}) {
  const key = stateKey(input);
  const existed = lockStore.delete(key);

  recordHistory({
    action: 'unlock',
    key,
    scope: input.scope || 'global',
    existed
  });

  return {
    key,
    unlocked: existed,
    unlockedAt: now()
  };
}

function setState(input = {}) {
  const key = stateKey(input);

  if (isLocked(key) && input.force !== true) {
    return {
      success: false,
      key,
      error: 'state_locked'
    };
  }

  const previous = stateStore.get(key) || null;
  const entry = {
    key,
    scope: input.scope || 'global',
    name: input.key || input.name || 'default',
    value: clone(input.value),
    status: input.status || 'active',
    version: previous ? previous.version + 1 : 1,
    moduleId: input.moduleId || input.module_id || null,
    workflowId: input.workflowId || input.workflow_id || null,
    sessionId: input.sessionId || input.session_id || null,
    userId: input.userId || input.user_id || null,
    metadata: input.metadata || {},
    createdAt: previous?.createdAt || now(),
    updatedAt: now()
  };

  stateStore.set(key, entry);

  recordHistory({
    action: previous ? 'update' : 'create',
    key,
    scope: entry.scope,
    version: entry.version,
    moduleId: entry.moduleId,
    workflowId: entry.workflowId
  });

  return {
    success: true,
    entry
  };
}

function getState(input = {}) {
  const key = typeof input === 'string' ? input : stateKey(input);
  const entry = stateStore.get(key);

  return entry ? clone(entry) : null;
}

function hasState(input = {}) {
  const key = typeof input === 'string' ? input : stateKey(input);
  return stateStore.has(key);
}

function deleteState(input = {}) {
  const key = stateKey(input);

  if (isLocked(key) && input.force !== true) {
    return {
      success: false,
      key,
      error: 'state_locked'
    };
  }

  const existed = stateStore.delete(key);

  recordHistory({
    action: 'delete',
    key,
    scope: input.scope || 'global',
    existed
  });

  return {
    success: true,
    key,
    deleted: existed
  };
}

function mergeState(input = {}) {
  const current = getState(input);
  const currentValue =
    current && typeof current.value === 'object' && !Array.isArray(current.value)
      ? current.value
      : {};

  const value = {
    ...currentValue,
    ...(input.value || {})
  };

  return setState({
    ...input,
    value
  });
}

function listState(input = {}) {
  let rows = Array.from(stateStore.values()).map(clone);

  if (input.scope) rows = rows.filter(r => r.scope === input.scope);
  if (input.moduleId || input.module_id) {
    const moduleId = input.moduleId || input.module_id;
    rows = rows.filter(r => r.moduleId === moduleId);
  }
  if (input.workflowId || input.workflow_id) {
    const workflowId = input.workflowId || input.workflow_id;
    rows = rows.filter(r => r.workflowId === workflowId);
  }
  if (input.sessionId || input.session_id) {
    const sessionId = input.sessionId || input.session_id;
    rows = rows.filter(r => r.sessionId === sessionId);
  }

  return rows.slice(-Number(input.limit || 100)).reverse();
}

function clearState(input = {}) {
  const rows = listState(input);

  for (const row of rows) {
    if (!isLocked(row.key) || input.force === true) {
      stateStore.delete(row.key);
    }
  }

  recordHistory({
    action: 'clear',
    scope: input.scope || null,
    count: rows.length
  });

  return {
    clearedAt: now(),
    requested: rows.length,
    remaining: stateStore.size
  };
}

function runtimeContext(input = {}) {
  const states = listState({ limit: input.limit || 500 });
  const byScope = {};

  for (const state of states) {
    byScope[state.scope] = (byScope[state.scope] || 0) + 1;
  }

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Runtime Context',
    totalStates: states.length,
    byScope,
    locks: Array.from(lockStore.values()).length,
    snapshots: snapshotStore.length,
    latest: states.slice(0, Number(input.latest || 20))
  };
}

function setModuleState(moduleId, value = {}, metadata = {}) {
  return setState({
    scope: 'module',
    key: moduleId,
    moduleId,
    value,
    metadata
  });
}

function getModuleState(moduleId) {
  return getState({
    scope: 'module',
    key: moduleId
  });
}

function setWorkflowState(workflowId, value = {}, metadata = {}) {
  return setState({
    scope: 'workflow',
    key: workflowId,
    workflowId,
    value,
    metadata
  });
}

function getWorkflowState(workflowId) {
  return getState({
    scope: 'workflow',
    key: workflowId
  });
}

function setSessionContext(sessionId, value = {}, metadata = {}) {
  return setState({
    scope: 'session',
    key: sessionId,
    sessionId,
    value,
    metadata
  });
}

function getSessionContext(sessionId) {
  return getState({
    scope: 'session',
    key: sessionId
  });
}

function createSnapshot(input = {}) {
  const snapshot = {
    id: input.snapshotId || input.snapshot_id || id('state_snapshot'),
    createdAt: now(),
    reason: input.reason || null,
    scope: input.scope || null,
    metadata: input.metadata || {},
    states: listState({ scope: input.scope, limit: 10000 }),
    locks: Array.from(lockStore.values()).map(clone)
  };

  snapshotStore.push(snapshot);
  while (snapshotStore.length > MAX_SNAPSHOTS) snapshotStore.shift();

  recordHistory({
    action: 'snapshot',
    snapshotId: snapshot.id,
    scope: snapshot.scope,
    count: snapshot.states.length
  });

  return snapshot;
}

function listSnapshots(input = {}) {
  const limit = Number(input.limit || 50);
  return snapshotStore.slice(-limit).reverse().map(clone);
}

function getSnapshot(snapshotId) {
  const snapshot = snapshotStore.find(s => s.id === snapshotId);
  return snapshot ? clone(snapshot) : null;
}

function restoreSnapshot(input = {}) {
  const snapshotId = input.snapshotId || input.snapshot_id;
  const snapshot = snapshotStore.find(s => s.id === snapshotId);

  if (!snapshot) {
    return {
      success: false,
      error: 'snapshot_not_found',
      snapshotId
    };
  }

  if (input.clearCurrent !== false) {
    for (const row of snapshot.states) {
      if (!row.scope || row.scope === snapshot.scope || !snapshot.scope) {
        stateStore.delete(row.key);
      }
    }
  }

  for (const row of snapshot.states) {
    stateStore.set(row.key, {
      ...clone(row),
      status: 'restored',
      updatedAt: now()
    });
  }

  recordHistory({
    action: 'restore_snapshot',
    snapshotId,
    count: snapshot.states.length
  });

  return {
    success: true,
    snapshotId,
    restored: snapshot.states.length,
    restoredAt: now()
  };
}

function diffSnapshots(input = {}) {
  const a = getSnapshot(input.from || input.fromSnapshotId || input.from_snapshot_id);
  const b = getSnapshot(input.to || input.toSnapshotId || input.to_snapshot_id);

  if (!a || !b) {
    return {
      success: false,
      error: 'snapshot_missing'
    };
  }

  const aKeys = new Set(a.states.map(s => s.key));
  const bKeys = new Set(b.states.map(s => s.key));

  const added = [...bKeys].filter(k => !aKeys.has(k));
  const removed = [...aKeys].filter(k => !bKeys.has(k));
  const changed = [];

  const aMap = new Map(a.states.map(s => [s.key, JSON.stringify(s.value)]));
  const bMap = new Map(b.states.map(s => [s.key, JSON.stringify(s.value)]));

  for (const key of [...aKeys].filter(k => bKeys.has(k))) {
    if (aMap.get(key) !== bMap.get(key)) changed.push(key);
  }

  return {
    success: true,
    from: a.id,
    to: b.id,
    added,
    removed,
    changed
  };
}

function exportState(input = {}) {
  return {
    exportedAt: now(),
    version: '1.0.0',
    context: runtimeContext(input),
    states: listState({ limit: 10000 }),
    snapshots: listSnapshots({ limit: 10000 }),
    history: listStateHistory({ limit: 10000 })
  };
}

function importState(input = {}) {
  const payload = input.payload || input;
  const states = Array.isArray(payload.states) ? payload.states : [];

  for (const row of states) {
    stateStore.set(row.key, {
      ...row,
      updatedAt: now()
    });
  }

  recordHistory({
    action: 'import',
    count: states.length
  });

  return {
    importedAt: now(),
    imported: states.length,
    total: stateStore.size
  };
}

function listStateHistory(input = {}) {
  const limit = Number(input.limit || 100);
  return historyStore.slice(-limit).reverse().map(clone);
}

function stateDashboard(input = {}) {
  const context = runtimeContext(input);
  const history = listStateHistory({ limit: input.limit || 20 });

  return {
    generatedAt: now(),
    title: 'Secret Intelligence State Dashboard',
    totalStates: context.totalStates,
    byScope: context.byScope,
    locks: context.locks,
    snapshots: context.snapshots,
    historyCount: history.length,
    latestHistory: history
  };
}

function writeStateReport(input = {}) {
  fs.mkdirSync(STATE_DOCS, { recursive: true });

  const dashboard = stateDashboard(input);
  const context = runtimeContext(input);
  const exportPayload = exportState(input);

  const dashboardPath = path.join(STATE_DOCS, 'state-dashboard.json');
  const contextPath = path.join(STATE_DOCS, 'runtime-context.json');
  const exportPath = path.join(STATE_DOCS, 'state-export.json');

  fs.writeFileSync(dashboardPath, JSON.stringify(dashboard, null, 2));
  fs.writeFileSync(contextPath, JSON.stringify(context, null, 2));
  fs.writeFileSync(exportPath, JSON.stringify(exportPayload, null, 2));

  return {
    generatedAt: now(),
    outputDir: STATE_DOCS,
    files: {
      dashboard: dashboardPath,
      context: contextPath,
      export: exportPath
    }
  };
}

module.exports = {
  engine: 'secretIntelligenceStateEngine',
  version: '1.0.0',
  initialized: true,

  STATE_SCOPES,
  STATE_STATUS,

  stateKey,
  setState,
  getState,
  hasState,
  mergeState,
  deleteState,
  clearState,
  listState,

  setModuleState,
  getModuleState,
  setWorkflowState,
  getWorkflowState,
  setSessionContext,
  getSessionContext,

  lockState,
  unlockState,
  isLocked,

  createSnapshot,
  listSnapshots,
  getSnapshot,
  restoreSnapshot,
  diffSnapshots,

  runtimeContext,
  exportState,
  importState,
  listStateHistory,

  stateDashboard,
  writeStateReport
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()

if "secretState:" not in s:
    s = s.replace(
        "  secretEvolution: require('./secretIntelligenceEvolutionEngine')",
        "  secretEvolution: require('./secretIntelligenceEvolutionEngine'),\n  secretState: require('./secretIntelligenceStateEngine')"
    )

p.write_text(s)
PY

node -c src/services/taiCore/secretIntelligenceStateEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-W21 installed successfully."
