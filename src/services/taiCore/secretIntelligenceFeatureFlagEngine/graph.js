'use strict';

const {
  getRegistry, getGraphCache, setGraphCache,
  invalidateGraphCache, getRegistryRevision
} = require('./storage');
const { safeSlug } = require('./helpers');

function buildDependencyGraph() {
  const cache = getGraphCache();
  if (cache) return cache;

  const registry = getRegistry();
  const graph = {};

  for (const feature of registry.features) {
    graph[feature.id] = {
      id: feature.id, name: feature.name, slug: feature.slug,
      category: feature.category, status: feature.status,
      runtimeStatus: feature.runtimeStatus,
      certificationLevel: feature.certificationLevel,
      rolloutStrategy: feature.rolloutStrategy,
      featureEdges: [],
      externalReferences: [],
      depth: 0, certified: feature.certified,
      dependencies: feature.dependencies || [],
      requiredCapabilities: feature.requiredCapabilities || [],
      requiredAgents: feature.requiredAgents || [],
      requiredPrompts: feature.requiredPrompts || [],
      requiredModels: feature.requiredModels || [],
      requiredPolicies: feature.requiredPolicies || [],
      requiredTools: feature.requiredTools || [],
      dependents: []
    };
  }

  for (const feature of registry.features) {
    const targets = [
      ...(feature.dependencies || [])
    ].filter(Boolean);
    for (const target of targets) {
      if (graph[target]) {
        if (!graph[feature.id].featureEdges.includes(target)) {
          graph[feature.id].featureEdges.push(target);
        }
        if (!graph[target].dependents.includes(feature.id)) {
          graph[target].dependents.push(feature.id);
        }
      }
    }
    const refs = [
      ...(feature.requiredCapabilities || []),
      ...(feature.requiredAgents || []),
      ...(feature.requiredPrompts || []),
      ...(feature.requiredModels || []),
      ...(feature.requiredPolicies || []),
      ...(feature.requiredTools || [])
    ];
    for (const ref of refs) {
      if (!graph[feature.id].externalReferences.includes(ref)) {
        graph[feature.id].externalReferences.push(ref);
      }
    }
  }

  const inDegree = {};
  const sorted = [];
  const queue = [];
  for (const id in graph) {
    inDegree[id] = graph[id].featureEdges.length;
    if (inDegree[id] === 0) queue.push(id);
  }
  while (queue.length > 0) {
    const node = queue.shift();
    sorted.push(node);
    for (const dependent of graph[node].dependents) {
      inDegree[dependent]--;
      if (inDegree[dependent] === 0) queue.push(dependent);
    }
  }
  for (let i = 0; i < sorted.length; i++) {
    const id = sorted[i];
    if (graph[id]) graph[id].depth = i;
  }
  setGraphCache(graph);
  return graph;
}

function getDependencies(id) {
  const graph = buildDependencyGraph();
  const node = graph[id];
  if (!node) return [];
  const result = [];
  const seen = new Set();
  for (const depId of node.featureEdges) {
    if (graph[depId] && !seen.has(depId)) {
      seen.add(depId);
      result.push(graph[depId]);
    }
  }
  return result;
}

function getDependents(id) {
  const graph = buildDependencyGraph();
  const node = graph[id];
  if (!node) return [];
  return node.dependents || [];
}

function detectCircularDependencies() {
  const graph = buildDependencyGraph();
  const cycles = [];
  const visited = new Set();
  const recursionStack = new Set();
  const path = [];
  function dfs(nodeId) {
    if (recursionStack.has(nodeId)) {
      const start = path.indexOf(nodeId);
      if (start !== -1) cycles.push(path.slice(start).concat(nodeId));
      return;
    }
    if (visited.has(nodeId)) return;
    visited.add(nodeId); recursionStack.add(nodeId); path.push(nodeId);
    const node = graph[nodeId];
    if (node) { for (const dep of node.featureEdges) { if (graph[dep]) dfs(dep); } }
    path.pop(); recursionStack.delete(nodeId);
  }
  for (const id in graph) { if (!visited.has(id)) dfs(id); }
  const unique = [];
  const seen = new Set();
  for (const c of cycles) {
    const key = c.slice().sort().join('->');
    if (!seen.has(key)) { seen.add(key); unique.push(c); }
  }
  return unique;
}

function resolveExecutionOrder() {
  const graph = buildDependencyGraph();
  const inDegree = {};
  const queue = [];
  const result = [];
  for (const id in graph) {
    const node = graph[id];
    inDegree[id] = node.featureEdges.length;
    if (inDegree[id] === 0 && node.runtimeStatus === 'enabled') queue.push(id);
  }
  while (queue.length > 0) {
    queue.sort((a, b) => graph[a].depth - graph[b].depth);
    const node = queue.shift();
    result.push(node);
    for (const dependent of graph[node].dependents) {
      inDegree[dependent]--;
      if (inDegree[dependent] === 0 && graph[dependent].runtimeStatus === 'enabled') queue.push(dependent);
    }
  }
  return result;
}

function findBrokenDependencies() {
  const registry = getRegistry();
  const allIds = new Set(registry.features.map(f => f.id));
  const broken = [];
  for (const feature of registry.features) {
    const targets = [...(feature.dependencies || [])].filter(Boolean);
    for (const target of targets) {
      if (!allIds.has(target)) broken.push({ feature: feature.id, missingFeature: target });
    }
  }
  return broken;
}

function findBrokenExternalReferences() {
  const registry = getRegistry();
  const broken = [];
  for (const feature of registry.features) {
    for (const cap of feature.requiredCapabilities || []) {
      if (!registry.features.some(f => f.requiredCapabilities.includes(cap))) {
        broken.push({ feature: feature.id, missingCapability: cap });
      }
    }
    for (const agent of feature.requiredAgents || []) {
      if (!registry.features.some(f => f.requiredAgents.includes(agent))) {
        broken.push({ feature: feature.id, missingAgent: agent });
      }
    }
    for (const prompt of feature.requiredPrompts || []) {
      if (!registry.features.some(f => f.requiredPrompts.includes(prompt))) {
        broken.push({ feature: feature.id, missingPrompt: prompt });
      }
    }
    for (const model of feature.requiredModels || []) {
      if (!registry.features.some(f => f.requiredModels.includes(model))) {
        broken.push({ feature: feature.id, missingModel: model });
      }
    }
    for (const policy of feature.requiredPolicies || []) {
      if (!registry.features.some(f => f.requiredPolicies.includes(policy))) {
        broken.push({ feature: feature.id, missingPolicy: policy });
      }
    }
    for (const tool of feature.requiredTools || []) {
      if (!registry.features.some(f => f.requiredTools.includes(tool))) {
        broken.push({ feature: feature.id, missingTool: tool });
      }
    }
  }
  return broken;
}

function findOrphanFeatures() {
  const graph = buildDependencyGraph();
  const orphans = [];
  for (const id in graph) {
    const node = graph[id];
    if (node.featureEdges.length === 0 && node.dependents.length === 0) orphans.push(id);
  }
  return orphans;
}

function findDuplicateFeatures() {
  const registry = getRegistry();
  const nameMap = {};
  const duplicates = [];
  for (const feature of registry.features) {
    const key = safeSlug(feature.name);
    if (!nameMap[key]) nameMap[key] = [];
    nameMap[key].push(feature.id);
  }
  for (const [key, ids] of Object.entries(nameMap)) {
    if (ids.length > 1) duplicates.push({ name: key, ids });
  }
  return duplicates;
}

module.exports = {
  buildDependencyGraph, getDependencies, getDependents,
  detectCircularDependencies, resolveExecutionOrder,
  findBrokenDependencies, findBrokenExternalReferences,
  findOrphanFeatures, findDuplicateFeatures
};
