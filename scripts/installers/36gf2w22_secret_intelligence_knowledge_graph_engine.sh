#!/usr/bin/env bash
set -euo pipefail

echo "== Module 36G-F2-W22 : Secret Intelligence Knowledge Graph Engine =="

mkdir -p src/services/taiCore/secretIntelligenceKnowledgeGraphEngine
mkdir -p docs/secret-intelligence/knowledge-graph

cat > src/services/taiCore/secretIntelligenceKnowledgeGraphEngine/index.js <<'JS'
'use strict';

const fs = require('fs');
const path = require('path');

const registry = require('../secretIntelligenceRegistryManifestEngine');
const state = require('../secretIntelligenceStateEngine');

const ROOT = path.resolve(__dirname, '../../../..');
const GRAPH_DOCS = path.join(ROOT, 'docs/secret-intelligence/knowledge-graph');

const NODE_TYPES = [
  'module',
  'capability',
  'export',
  'installer',
  'tag',
  'dependency',
  'state',
  'workflow',
  'document',
  'system'
];

const EDGE_TYPES = [
  'depends_on',
  'provides',
  'exports',
  'installed_by',
  'tagged_as',
  'related_to',
  'owns_state',
  'observes',
  'evolves_to'
];

const nodes = new Map();
const edges = new Map();
const history = [];

const MAX_HISTORY = 1000;

function now() {
  return new Date().toISOString();
}

function id(prefix = 'kg') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value ?? null));
}

function record(action, payload = {}) {
  const row = {
    id: id('kg_history'),
    action,
    createdAt: now(),
    ...payload
  };

  history.push(row);
  while (history.length > MAX_HISTORY) history.shift();

  return row;
}

function nodeId(type, key) {
  return `${type}:${String(key || '').trim()}`;
}

function edgeId(from, to, type) {
  return `${from}->${type}->${to}`;
}

function upsertNode(input = {}) {
  const type = input.type || 'system';
  const key = input.key || input.id || input.name || id('node');
  const nid = input.nodeId || input.node_id || nodeId(type, key);

  const existing = nodes.get(nid) || {};

  const node = {
    id: nid,
    type,
    key,
    label: input.label || existing.label || String(key),
    metadata: {
      ...(existing.metadata || {}),
      ...(input.metadata || {})
    },
    createdAt: existing.createdAt || now(),
    updatedAt: now()
  };

  nodes.set(nid, node);
  record('upsert_node', { nodeId: nid, type });

  return clone(node);
}

function getNode(input = {}) {
  const nid =
    typeof input === 'string'
      ? input
      : input.nodeId || input.node_id || nodeId(input.type || 'system', input.key || input.id || input.name);

  const node = nodes.get(nid);
  return node ? clone(node) : null;
}

function listNodes(input = {}) {
  let rows = Array.from(nodes.values()).map(clone);

  if (input.type) rows = rows.filter(n => n.type === input.type);
  if (input.search) {
    const q = String(input.search).toLowerCase();
    rows = rows.filter(n =>
      n.id.toLowerCase().includes(q) ||
      n.label.toLowerCase().includes(q) ||
      JSON.stringify(n.metadata || {}).toLowerCase().includes(q)
    );
  }

  return rows.slice(0, Number(input.limit || 1000));
}

function removeNode(input = {}) {
  const node = getNode(input);
  if (!node) return { success: false, error: 'node_not_found' };

  nodes.delete(node.id);

  for (const [eid, edge] of edges.entries()) {
    if (edge.from === node.id || edge.to === node.id) {
      edges.delete(eid);
    }
  }

  record('remove_node', { nodeId: node.id });

  return { success: true, nodeId: node.id };
}

function upsertEdge(input = {}) {
  const from = input.from;
  const to = input.to;
  const type = input.type || 'related_to';

  if (!from || !to) {
    return { success: false, error: 'from_and_to_required' };
  }

  const eid = input.id || edgeId(from, to, type);
  const existing = edges.get(eid) || {};

  const edge = {
    id: eid,
    from,
    to,
    type,
    label: input.label || existing.label || type,
    weight: Number(input.weight || existing.weight || 1),
    metadata: {
      ...(existing.metadata || {}),
      ...(input.metadata || {})
    },
    createdAt: existing.createdAt || now(),
    updatedAt: now()
  };

  edges.set(eid, edge);
  record('upsert_edge', { edgeId: eid, type, from, to });

  return { success: true, edge: clone(edge) };
}

function getEdge(input = {}) {
  const eid = typeof input === 'string' ? input : input.id || edgeId(input.from, input.to, input.type);
  const edge = edges.get(eid);
  return edge ? clone(edge) : null;
}

function listEdges(input = {}) {
  let rows = Array.from(edges.values()).map(clone);

  if (input.type) rows = rows.filter(e => e.type === input.type);
  if (input.from) rows = rows.filter(e => e.from === input.from);
  if (input.to) rows = rows.filter(e => e.to === input.to);

  return rows.slice(0, Number(input.limit || 1000));
}

function removeEdge(input = {}) {
  const edge = getEdge(input);
  if (!edge) return { success: false, error: 'edge_not_found' };

  edges.delete(edge.id);
  record('remove_edge', { edgeId: edge.id });

  return { success: true, edgeId: edge.id };
}

function buildFromRegistry(input = {}) {
  const modules = registry.listModules();
  const graph = registry.dependencyGraph();

  for (const module of modules) {
    const moduleNode = upsertNode({
      type: 'module',
      key: module.exportKey,
      label: `${module.slot} ${module.id}`,
      metadata: module
    });

    upsertNode({
      type: 'export',
      key: module.exportKey,
      label: module.exportKey,
      metadata: { moduleId: module.id }
    });

    upsertNode({
      type: 'installer',
      key: module.installer,
      label: module.installer,
      metadata: { moduleId: module.id }
    });

    upsertNode({
      type: 'tag',
      key: module.gitTag,
      label: module.gitTag,
      metadata: { moduleId: module.id }
    });

    upsertEdge({
      from: moduleNode.id,
      to: nodeId('export', module.exportKey),
      type: 'exports'
    });

    upsertEdge({
      from: moduleNode.id,
      to: nodeId('installer', module.installer),
      type: 'installed_by'
    });

    upsertEdge({
      from: moduleNode.id,
      to: nodeId('tag', module.gitTag),
      type: 'tagged_as'
    });

    for (const exp of module.exports || []) {
      const cap = upsertNode({
        type: 'capability',
        key: `${module.exportKey}.${exp}`,
        label: exp,
        metadata: { moduleId: module.id, exportKey: module.exportKey }
      });

      upsertEdge({
        from: moduleNode.id,
        to: cap.id,
        type: 'provides'
      });
    }
  }

  for (const item of graph) {
    for (const dep of item.dependencies || []) {
      upsertEdge({
        from: nodeId('module', item.exportKey),
        to: nodeId('module', dep),
        type: 'depends_on'
      });
    }
  }

  record('build_from_registry', { moduleCount: modules.length });

  return {
    generatedAt: now(),
    modules: modules.length,
    nodes: nodes.size,
    edges: edges.size
  };
}

function buildFromState(input = {}) {
  const exported = state.exportState({ limit: 10000 });

  for (const row of exported.states || []) {
    const sNode = upsertNode({
      type: 'state',
      key: row.key,
      label: row.key,
      metadata: row
    });

    if (row.moduleId) {
      upsertEdge({
        from: nodeId('module', row.moduleId),
        to: sNode.id,
        type: 'owns_state'
      });
    }

    if (row.workflowId) {
      const wf = upsertNode({
        type: 'workflow',
        key: row.workflowId,
        label: row.workflowId,
        metadata: { workflowId: row.workflowId }
      });

      upsertEdge({
        from: wf.id,
        to: sNode.id,
        type: 'owns_state'
      });
    }
  }

  record('build_from_state', { stateCount: exported.states?.length || 0 });

  return {
    generatedAt: now(),
    states: exported.states?.length || 0,
    nodes: nodes.size,
    edges: edges.size
  };
}

function buildKnowledgeGraph(input = {}) {
  const registryBuild = buildFromRegistry(input);
  const stateBuild = buildFromState(input);

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Knowledge Graph',
    registryBuild,
    stateBuild,
    summary: graphSummary()
  };
}

function graphSummary() {
  const byType = {};
  const edgesByType = {};

  for (const node of nodes.values()) {
    byType[node.type] = (byType[node.type] || 0) + 1;
  }

  for (const edge of edges.values()) {
    edgesByType[edge.type] = (edgesByType[edge.type] || 0) + 1;
  }

  return {
    generatedAt: now(),
    nodes: nodes.size,
    edges: edges.size,
    byType,
    edgesByType
  };
}

function neighbors(input = {}) {
  const nid =
    input.nodeId ||
    input.node_id ||
    (input.type && input.key ? nodeId(input.type, input.key) : input.id);

  const direction = input.direction || 'both';
  const relatedEdges = listEdges({ limit: 10000 }).filter(edge => {
    if (direction === 'out') return edge.from === nid;
    if (direction === 'in') return edge.to === nid;
    return edge.from === nid || edge.to === nid;
  });

  const relatedNodes = relatedEdges
    .map(edge => edge.from === nid ? edge.to : edge.from)
    .map(id => getNode(id))
    .filter(Boolean);

  return {
    node: getNode(nid),
    edges: relatedEdges,
    nodes: relatedNodes
  };
}

function shortestPath(input = {}) {
  const start = input.from;
  const target = input.to;

  if (!start || !target) {
    return { success: false, error: 'from_and_to_required' };
  }

  const queue = [[start]];
  const visited = new Set([start]);
  const allEdges = listEdges({ limit: 10000 });

  while (queue.length) {
    const path = queue.shift();
    const last = path[path.length - 1];

    if (last === target) {
      return { success: true, path, length: path.length - 1 };
    }

    const nextNodes = allEdges
      .filter(e => e.from === last || e.to === last)
      .map(e => e.from === last ? e.to : e.from)
      .filter(n => !visited.has(n));

    for (const next of nextNodes) {
      visited.add(next);
      queue.push([...path, next]);
    }
  }

  return { success: false, error: 'path_not_found', from: start, to: target };
}

function findRelatedCapabilities(input = {}) {
  const q = String(input.query || input.search || '').toLowerCase();

  return listNodes({ type: 'capability', limit: 10000 })
    .filter(node =>
      node.label.toLowerCase().includes(q) ||
      node.id.toLowerCase().includes(q) ||
      JSON.stringify(node.metadata || {}).toLowerCase().includes(q)
    )
    .slice(0, Number(input.limit || 20));
}

function detectGraphIssues() {
  const issues = [];

  for (const edge of edges.values()) {
    if (!nodes.has(edge.from)) {
      issues.push({ type: 'missing_from_node', edgeId: edge.id, nodeId: edge.from });
    }

    if (!nodes.has(edge.to)) {
      issues.push({ type: 'missing_to_node', edgeId: edge.id, nodeId: edge.to });
    }
  }

  const moduleNodes = listNodes({ type: 'module', limit: 10000 });
  const orphanModules = moduleNodes.filter(node => {
    return !listEdges({ limit: 10000 }).some(edge => edge.from === node.id || edge.to === node.id);
  });

  for (const node of orphanModules) {
    issues.push({ type: 'orphan_module', nodeId: node.id });
  }

  return {
    generatedAt: now(),
    valid: issues.length === 0,
    count: issues.length,
    issues
  };
}

function graphDashboard(input = {}) {
  const summary = graphSummary();
  const issues = detectGraphIssues();

  return {
    generatedAt: now(),
    title: 'Secret Intelligence Knowledge Graph Dashboard',
    summary,
    valid: issues.valid,
    issues: issues.count,
    latestHistory: history.slice(-Number(input.limit || 20)).reverse()
  };
}

function exportGraph(input = {}) {
  return {
    exportedAt: now(),
    version: '1.0.0',
    summary: graphSummary(),
    nodes: listNodes({ limit: 100000 }),
    edges: listEdges({ limit: 100000 }),
    issues: detectGraphIssues()
  };
}

function importGraph(input = {}) {
  const payload = input.payload || input;

  for (const node of payload.nodes || []) {
    nodes.set(node.id, {
      ...node,
      updatedAt: now()
    });
  }

  for (const edge of payload.edges || []) {
    edges.set(edge.id, {
      ...edge,
      updatedAt: now()
    });
  }

  record('import_graph', {
    nodes: payload.nodes?.length || 0,
    edges: payload.edges?.length || 0
  });

  return {
    importedAt: now(),
    nodes: nodes.size,
    edges: edges.size
  };
}

function writeGraphReport(input = {}) {
  fs.mkdirSync(GRAPH_DOCS, { recursive: true });

  const graph = buildKnowledgeGraph(input);
  const dashboard = graphDashboard(input);
  const exported = exportGraph(input);

  const graphPath = path.join(GRAPH_DOCS, 'knowledge-graph.json');
  const dashboardPath = path.join(GRAPH_DOCS, 'knowledge-graph-dashboard.json');
  const exportPath = path.join(GRAPH_DOCS, 'knowledge-graph-export.json');

  fs.writeFileSync(graphPath, JSON.stringify(graph, null, 2));
  fs.writeFileSync(dashboardPath, JSON.stringify(dashboard, null, 2));
  fs.writeFileSync(exportPath, JSON.stringify(exported, null, 2));

  return {
    generatedAt: now(),
    outputDir: GRAPH_DOCS,
    files: {
      graph: graphPath,
      dashboard: dashboardPath,
      export: exportPath
    },
    summary: dashboard.summary
  };
}

module.exports = {
  engine: 'secretIntelligenceKnowledgeGraphEngine',
  version: '1.0.0',
  initialized: true,

  NODE_TYPES,
  EDGE_TYPES,

  nodeId,
  edgeId,

  upsertNode,
  getNode,
  listNodes,
  removeNode,

  upsertEdge,
  getEdge,
  listEdges,
  removeEdge,

  buildFromRegistry,
  buildFromState,
  buildKnowledgeGraph,

  graphSummary,
  neighbors,
  shortestPath,
  findRelatedCapabilities,
  detectGraphIssues,

  graphDashboard,
  exportGraph,
  importGraph,
  writeGraphReport
};
JS

python3 <<'PY'
from pathlib import Path
p = Path("src/services/taiCore/index.js")
s = p.read_text()

if "secretKnowledgeGraph:" not in s:
    s = s.replace(
        "  secretState: require('./secretIntelligenceStateEngine')",
        "  secretState: require('./secretIntelligenceStateEngine'),\n  secretKnowledgeGraph: require('./secretIntelligenceKnowledgeGraphEngine')"
    )

p.write_text(s)
PY

node -c src/services/taiCore/secretIntelligenceKnowledgeGraphEngine/index.js
node -c src/services/taiCore/index.js

echo "Module 36G-F2-W22 installed successfully."
