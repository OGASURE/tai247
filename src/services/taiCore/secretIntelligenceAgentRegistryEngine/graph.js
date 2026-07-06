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

  // Build nodes
  for (const agent of registry.agents) {
    graph[agent.id] = {
      id: agent.id, name: agent.name, category: agent.category, role: agent.role,
      status: agent.status, runtimeStatus: agent.runtimeStatus,
      certificationLevel: agent.certificationLevel,
      autonomyLevel: agent.autonomyLevel, riskLevel: agent.riskLevel,
      supervisor: agent.supervisor,
      supervisedAgents: agent.supervisedAgents.slice(),
      dependencies: agent.dependencies || [],
      requiredAgents: agent.requiredAgents || [],
      requiredCapabilities: agent.requiredCapabilities || [],
      requiredTools: agent.requiredTools || [],
      requiredPrompts: agent.requiredPrompts || [],
      requiredModels: agent.requiredModels || [],
      agentEdges: [],
      externalReferences: [],
      depth: 0,
      certified: agent.certified,
      requiresApproval: agent.requiresApproval,
      requiresHumanReview: agent.requiresHumanReview,
      supervisionRequired: agent.supervisionRequired,
      dependents: []
    };
  }

  // Agent-to-agent edges: supervisor + requiredAgents + dependencies
  for (const agent of registry.agents) {
    const targets = [
      agent.supervisor,
      ...(agent.requiredAgents || []),
      ...(agent.dependencies || [])
    ].filter(Boolean);
    for (const target of targets) {
      if (graph[target]) {
        if (!graph[agent.id].agentEdges.includes(target)) {
          graph[agent.id].agentEdges.push(target);
        }
        if (!graph[target].dependents.includes(agent.id)) {
          graph[target].dependents.push(agent.id);
        }
      }
    }
    // Supervision relationship
    if (agent.supervisor && graph[agent.supervisor]) {
      if (!graph[agent.supervisor].supervisedAgents.includes(agent.id)) {
        graph[agent.supervisor].supervisedAgents.push(agent.id);
      }
    }
  }

  // External references: capabilities, tools, prompts, models
  for (const agent of registry.agents) {
    const refs = [
      ...(agent.requiredCapabilities || []),
      ...(agent.requiredTools || []),
      ...(agent.requiredPrompts || []),
      ...(agent.requiredModels || [])
    ];
    for (const ref of refs) {
      if (!graph[agent.id].externalReferences.includes(ref)) {
        graph[agent.id].externalReferences.push(ref);
      }
    }
  }

  // Topological sort
  const inDegree = {};
  const sorted = [];
  const queue = [];

  for (const id in graph) {
    inDegree[id] = graph[id].agentEdges.length;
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
  for (const depId of node.agentEdges) {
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
    visited.add(nodeId);
    recursionStack.add(nodeId);
    path.push(nodeId);
    const node = graph[nodeId];
    if (node) {
      for (const dep of node.agentEdges) {
        if (graph[dep]) dfs(dep);
      }
    }
    path.pop();
    recursionStack.delete(nodeId);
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

function resolveActivationOrder() {
  const graph = buildDependencyGraph();
  const inDegree = {};
  const queue = [];
  const result = [];
  for (const id in graph) {
    const node = graph[id];
    inDegree[id] = node.agentEdges.length;
    if (inDegree[id] === 0 && node.runtimeStatus === 'running') queue.push(id);
  }
  while (queue.length > 0) {
    queue.sort((a, b) => graph[a].depth - graph[b].depth);
    const node = queue.shift();
    result.push(node);
    for (const dependent of graph[node].dependents) {
      inDegree[dependent]--;
      if (inDegree[dependent] === 0 && graph[dependent].runtimeStatus === 'running') queue.push(dependent);
    }
  }
  return result;
}

function findBrokenDependencies() {
  const registry = getRegistry();
  const allAgentIds = new Set(registry.agents.map(a => a.id));
  const broken = [];
  for (const agent of registry.agents) {
    const targets = [agent.supervisor, ...(agent.requiredAgents || []), ...(agent.dependencies || [])].filter(Boolean);
    for (const target of targets) {
      if (!allAgentIds.has(target)) {
        broken.push({ agent: agent.id, missingAgent: target });
      }
    }
  }
  return broken;
}

function findBrokenExternalReferences() {
  const registry = getRegistry();
  const allCaps = new Set(), allTools = new Set(), allPrompts = new Set(), allModels = new Set();
  for (const agent of registry.agents) {
    for (const c of agent.capabilities) allCaps.add(c);
    for (const t of agent.tools) allTools.add(t);
    for (const p of agent.prompts) allPrompts.add(p);
    for (const m of agent.models) allModels.add(m);
  }
  const broken = [];
  for (const agent of registry.agents) {
    for (const cap of agent.requiredCapabilities || []) {
      if (!allCaps.has(cap)) broken.push({ agent: agent.id, missingCapability: cap });
    }
    for (const tool of agent.requiredTools || []) {
      if (!allTools.has(tool)) broken.push({ agent: agent.id, missingTool: tool });
    }
    for (const prompt of agent.requiredPrompts || []) {
      if (!allPrompts.has(prompt)) broken.push({ agent: agent.id, missingPrompt: prompt });
    }
    for (const model of agent.requiredModels || []) {
      if (!allModels.has(model)) broken.push({ agent: agent.id, missingModel: model });
    }
  }
  return broken;
}

function findOrphanAgents() {
  const graph = buildDependencyGraph();
  const orphans = [];
  for (const id in graph) {
    const node = graph[id];
    if (node.agentEdges.length === 0 && node.dependents.length === 0 && !node.supervisor) {
      orphans.push(id);
    }
  }
  return orphans;
}

function findDuplicateAgents() {
  const registry = getRegistry();
  const nameMap = {};
  const duplicates = [];
  for (const agent of registry.agents) {
    const key = safeSlug(agent.name);
    if (!nameMap[key]) nameMap[key] = [];
    nameMap[key].push(agent.id);
  }
  for (const [key, ids] of Object.entries(nameMap)) {
    if (ids.length > 1) duplicates.push({ name: key, ids });
  }
  return duplicates;
}

module.exports = {
  buildDependencyGraph, getDependencies, getDependents,
  detectCircularDependencies, resolveActivationOrder,
  findBrokenDependencies, findBrokenExternalReferences,
  findOrphanAgents, findDuplicateAgents
};
