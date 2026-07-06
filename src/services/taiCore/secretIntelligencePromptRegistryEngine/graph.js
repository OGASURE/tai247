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

  for (const prompt of registry.prompts) {
    graph[prompt.id] = {
      id: prompt.id, name: prompt.name, slug: prompt.slug,
      category: prompt.category, type: prompt.type,
      status: prompt.status, runtimeStatus: prompt.runtimeStatus,
      certificationLevel: prompt.certificationLevel,
      agent: prompt.agent,
      promptEdges: [],
      externalReferences: [],
      depth: 0, certified: prompt.certified,
      dependencies: prompt.dependencies || [],
      requiredPrompts: prompt.requiredPrompts || [],
      requiredAgents: prompt.requiredAgents || [],
      requiredCapabilities: prompt.requiredCapabilities || [],
      requiredTools: prompt.requiredTools || [],
      requiredModels: prompt.requiredModels || [],
      requiredPolicies: prompt.requiredPolicies || [],
      dependents: []
    };
  }

  for (const prompt of registry.prompts) {
    const targets = [
      ...(prompt.dependencies || []),
      ...(prompt.requiredPrompts || [])
    ].filter(Boolean);
    for (const target of targets) {
      if (graph[target]) {
        if (!graph[prompt.id].promptEdges.includes(target)) {
          graph[prompt.id].promptEdges.push(target);
        }
        if (!graph[target].dependents.includes(prompt.id)) {
          graph[target].dependents.push(prompt.id);
        }
      }
    }
    const refs = [
      ...(prompt.requiredAgents || []),
      ...(prompt.requiredCapabilities || []),
      ...(prompt.requiredTools || []),
      ...(prompt.requiredModels || []),
      ...(prompt.requiredPolicies || [])
    ];
    for (const ref of refs) {
      if (!graph[prompt.id].externalReferences.includes(ref)) {
        graph[prompt.id].externalReferences.push(ref);
      }
    }
  }

  const inDegree = {};
  const sorted = [];
  const queue = [];
  for (const id in graph) {
    inDegree[id] = graph[id].promptEdges.length;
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
  for (const depId of node.promptEdges) {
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
    if (node) { for (const dep of node.promptEdges) { if (graph[dep]) dfs(dep); } }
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
    inDegree[id] = node.promptEdges.length;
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
  const allIds = new Set(registry.prompts.map(p => p.id));
  const broken = [];
  for (const prompt of registry.prompts) {
    const targets = [...(prompt.dependencies || []), ...(prompt.requiredPrompts || [])].filter(Boolean);
    for (const target of targets) {
      if (!allIds.has(target)) broken.push({ prompt: prompt.id, missingPrompt: target });
    }
  }
  return broken;
}

function findBrokenExternalReferences() {
  const registry = getRegistry();
  const broken = [];
  for (const prompt of registry.prompts) {
    for (const agent of prompt.requiredAgents || []) {
      if (!registry.prompts.some(p => p.agent === agent)) {
        broken.push({ prompt: prompt.id, missingAgent: agent });
      }
    }
    for (const cap of prompt.requiredCapabilities || []) {
      if (!registry.prompts.some(p => p.capabilities.includes(cap))) {
        broken.push({ prompt: prompt.id, missingCapability: cap });
      }
    }
    for (const tool of prompt.requiredTools || []) {
      if (!registry.prompts.some(p => p.tools.includes(tool))) {
        broken.push({ prompt: prompt.id, missingTool: tool });
      }
    }
    for (const model of prompt.requiredModels || []) {
      if (!registry.prompts.some(p => p.models.includes(model))) {
        broken.push({ prompt: prompt.id, missingModel: model });
      }
    }
  }
  return broken;
}

function findOrphanPrompts() {
  const graph = buildDependencyGraph();
  const orphans = [];
  for (const id in graph) {
    const node = graph[id];
    if (node.promptEdges.length === 0 && node.dependents.length === 0) orphans.push(id);
  }
  return orphans;
}

function findDuplicatePrompts() {
  const registry = getRegistry();
  const nameMap = {};
  const duplicates = [];
  for (const prompt of registry.prompts) {
    const key = safeSlug(prompt.name);
    if (!nameMap[key]) nameMap[key] = [];
    nameMap[key].push(prompt.id);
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
  findOrphanPrompts, findDuplicatePrompts
};
