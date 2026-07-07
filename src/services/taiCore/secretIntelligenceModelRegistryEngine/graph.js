/**
 * Secret Intelligence Model Registry Engine - Graph
 * W32 - Model Registry Engine - PRODUCTION FINAL
 */

const storage = require('./storage');
const model = require('./model');
const {
    deepClone,
    generateChecksum,
    calculateModelScore,
    getModelCapabilities
} = require('./helpers');

let graphCache = null;
let graphCacheChecksum = null;
let graphCacheTimestamp = null;

async function getCachedGraph() {
    if (!graphCache) {
        await buildDependencyGraph();
    }
    return graphCache;
}

async function buildDependencyGraph() {
    const models = await storage.getModels();
    const graph = {
        nodes: {},
        edges: {},
        providerMap: {},
        familyMap: {},
        capabilityMap: {},
        dependencies: {},
        dependents: {},
        adjacency: {}
    };

    const modelIds = new Set();

    for (const modelData of models) {
        const id = modelData.id;
        modelIds.add(id);
        graph.nodes[id] = deepClone(modelData);
        graph.dependencies[id] = [];
        graph.dependents[id] = [];
        graph.adjacency[id] = [];

        if (modelData.provider) {
            if (!graph.providerMap[modelData.provider]) {
                graph.providerMap[modelData.provider] = [];
            }
            graph.providerMap[modelData.provider].push(id);
        }

        if (modelData.family) {
            if (!graph.familyMap[modelData.family]) {
                graph.familyMap[modelData.family] = [];
            }
            graph.familyMap[modelData.family].push(id);
        }

        const capabilities = getModelCapabilities(modelData);
        for (const cap of capabilities) {
            if (!graph.capabilityMap[cap]) {
                graph.capabilityMap[cap] = [];
            }
            graph.capabilityMap[cap].push(id);
        }
    }

    for (const modelData of models) {
        const id = modelData.id;
        if (modelData.dependencies && Array.isArray(modelData.dependencies)) {
            for (const dep of modelData.dependencies) {
                if (modelIds.has(dep)) {
                    graph.dependencies[id].push(dep);
                    graph.adjacency[id].push(dep);
                    if (!graph.dependents[dep]) {
                        graph.dependents[dep] = [];
                    }
                    graph.dependents[dep].push(id);
                    graph.edges[`${id}->${dep}`] = {
                        source: id,
                        target: dep,
                        type: 'depends_on'
                    };
                }
            }
        }
    }

    graph.circularDependencies = detectCircularDependencies(graph);
    const topoResult = topologicalSort(graph);
    graph.topologicalOrder = topoResult.order;
    graph.hasCycle = topoResult.hasCycle;
    graph.cycles = topoResult.cycles;
    graph.orphanModels = getOrphanModels(graph);
    graph.rootModels = getRootModels(graph);
    graph.leafModels = getLeafModels(graph);
    graph.components = getConnectedComponents(graph);

    const graphForChecksum = {
        nodes: Object.keys(graph.nodes).sort(),
        edges: Object.keys(graph.edges).sort(),
        circularDependencies: graph.circularDependencies,
        topologicalOrder: graph.topologicalOrder
    };

    graphCache = graph;
    graphCacheChecksum = generateChecksum(JSON.stringify(graphForChecksum));
    graphCacheTimestamp = new Date().toISOString();

    return deepClone(graph);
}

async function buildProviderGraph() {
    const graph = await getCachedGraph();
    return deepClone(graph.providerMap);
}

async function buildFamilyGraph() {
    const graph = await getCachedGraph();
    return deepClone(graph.familyMap);
}

async function buildCapabilityGraph() {
    const graph = await getCachedGraph();
    return deepClone(graph.capabilityMap);
}

async function getModelRelationships(modelId) {
    const graph = await getCachedGraph();
    if (!graph.nodes[modelId]) {
        return null;
    }

    const node = graph.nodes[modelId];
    const dependencies = graph.dependencies[modelId] || [];
    const dependents = graph.dependents[modelId] || [];
    const directDeps = dependencies.map(id => graph.nodes[id]).filter(Boolean);
    const directDependents = dependents.map(id => graph.nodes[id]).filter(Boolean);

    const allDeps = new Set();
    const allDependents = new Set();

    function collectDependencies(id, visited = new Set()) {
        if (visited.has(id)) return;
        visited.add(id);
        const deps = graph.dependencies[id] || [];
        for (const dep of deps) {
            allDeps.add(dep);
            collectDependencies(dep, visited);
        }
    }

    function collectDependents(id, visited = new Set()) {
        if (visited.has(id)) return;
        visited.add(id);
        const deps = graph.dependents[id] || [];
        for (const dep of deps) {
            allDependents.add(dep);
            collectDependents(dep, visited);
        }
    }

    collectDependencies(modelId);
    collectDependents(modelId);

    const pathToRoot = findPathToRoot(modelId, graph);

    const circularPath = graph.circularDependencies.find(path => path.includes(modelId));

    return {
        id: node.id,
        name: node.name,
        provider: node.provider,
        family: node.family,
        version: node.version,
        status: node.status,
        runtimeStatus: node.runtimeStatus,
        certified: node.certified,
        health: node.health,
        score: calculateModelScore(node),
        dependencies: {
            direct: directDeps,
            all: Array.from(allDeps).map(id => graph.nodes[id]).filter(Boolean)
        },
        dependents: {
            direct: directDependents,
            all: Array.from(allDependents).map(id => graph.nodes[id]).filter(Boolean)
        },
        pathToRoot: pathToRoot ? pathToRoot.map(id => graph.nodes[id]).filter(Boolean) : [],
        circularDependency: circularPath || null,
        degree: {
            in: dependencies.length,
            out: dependents.length,
            total: dependencies.length + dependents.length
        }
    };
}

async function getModelDependencies(modelId) {
    const graph = await getCachedGraph();
    if (!graph.nodes[modelId]) {
        return null;
    }
    return deepClone(graph.dependencies[modelId] || []);
}

async function getModelDependents(modelId) {
    const graph = await getCachedGraph();
    if (!graph.nodes[modelId]) {
        return null;
    }
    return deepClone(graph.dependents[modelId] || []);
}

function resolveExecutionOrder(modelIds) {
    const graph = graphCache;
    if (!graph) {
        return {
            order: [],
            hasCycle: false,
            cycles: []
        };
    }

    const nodes = modelIds || Object.keys(graph.nodes);
    const visited = new Set();
    const visiting = new Set();
    const order = [];
    const cycles = [];

    function visit(id, path = []) {
        if (visited.has(id)) return;
        if (visiting.has(id)) {
            const cycleStart = path.indexOf(id);
            const cycle = path.slice(cycleStart);
            if (cycle.length > 0) {
                cycles.push(cycle);
            }
            return;
        }

        visiting.add(id);
        path.push(id);

        const deps = graph.dependencies[id] || [];
        for (const dep of deps) {
            if (nodes.includes(dep) && graph.nodes[dep]) {
                visit(dep, path.slice());
            }
        }

        visiting.delete(id);
        visited.add(id);
        order.push(id);
    }

    for (const id of nodes) {
        if (!visited.has(id) && graph.nodes[id]) {
            visit(id, []);
        }
    }

    const uniqueCycles = [];
    const cycleSet = new Set();
    for (const cycle of cycles) {
        const sorted = [...cycle].sort();
        const key = sorted.join('->');
        if (!cycleSet.has(key)) {
            cycleSet.add(key);
            uniqueCycles.push(cycle);
        }
    }

    return {
        order: order,
        hasCycle: uniqueCycles.length > 0,
        cycles: uniqueCycles
    };
}

function detectCircularDependencies(graph) {
    const cycles = [];
    const visited = new Set();
    const recursionStack = new Set();

    function dfs(nodeId, path) {
        if (recursionStack.has(nodeId)) {
            const cycleStart = path.indexOf(nodeId);
            const cycle = path.slice(cycleStart);
            if (cycle.length > 0) {
                cycles.push(cycle);
            }
            return;
        }

        if (visited.has(nodeId)) return;

        visited.add(nodeId);
        recursionStack.add(nodeId);
        path.push(nodeId);

        const deps = graph.dependencies[nodeId] || [];
        for (const dep of deps) {
            if (graph.nodes[dep]) {
                dfs(dep, path.slice());
            }
        }

        recursionStack.delete(nodeId);
    }

    for (const id of Object.keys(graph.nodes)) {
        if (!visited.has(id)) {
            dfs(id, []);
        }
    }

    const uniqueCycles = [];
    const cycleSet = new Set();
    for (const cycle of cycles) {
        const sorted = [...cycle].sort();
        const key = sorted.join('->');
        if (!cycleSet.has(key)) {
            cycleSet.add(key);
            uniqueCycles.push(cycle);
        }
    }

    return uniqueCycles;
}

function findPathToTarget(sourceId, targetId, graph) {
    if (!graph || !graph.nodes[sourceId]) {
        return null;
    }

    if (targetId && !graph.nodes[targetId]) {
        return null;
    }

    const visited = new Set();
    const queue = [[sourceId]];

    while (queue.length > 0) {
        const path = queue.shift();
        const nodeId = path[path.length - 1];

        if (targetId && nodeId === targetId) {
            return path;
        }

        if (visited.has(nodeId)) continue;
        visited.add(nodeId);

        const deps = graph.dependencies[nodeId] || [];
        for (const dep of deps) {
            if (!visited.has(dep) && graph.nodes[dep]) {
                const newPath = [...path, dep];
                queue.push(newPath);
            }
        }
    }

    return null;
}

function findPathToRoot(sourceId, graph) {
    if (!graph || !graph.nodes[sourceId]) {
        return null;
    }

    const visited = new Set();
    const queue = [[sourceId]];
    const paths = [];

    while (queue.length > 0) {
        const path = queue.shift();
        const nodeId = path[path.length - 1];

        if (visited.has(nodeId)) continue;
        visited.add(nodeId);

        const deps = graph.dependencies[nodeId] || [];
        if (deps.length === 0) {
            paths.push(path);
            continue;
        }

        for (const dep of deps) {
            if (!visited.has(dep) && graph.nodes[dep]) {
                const newPath = [...path, dep];
                queue.push(newPath);
            }
        }
    }

    return paths.length > 0 ? paths[0] : null;
}

function findDependencyPath(sourceId, targetId) {
    const graph = graphCache;
    if (!graph) {
        return null;
    }

    if (targetId) {
        return findPathToTarget(sourceId, targetId, graph);
    }

    return findPathToRoot(sourceId, graph);
}

function findShortestPath(sourceId, targetId) {
    const graph = graphCache;
    if (!graph) {
        return null;
    }

    if (!graph.nodes[sourceId] || !graph.nodes[targetId]) {
        return null;
    }

    const visited = new Set();
    const queue = [[sourceId]];

    while (queue.length > 0) {
        const path = queue.shift();
        const nodeId = path[path.length - 1];

        if (nodeId === targetId) {
            return path;
        }

        if (visited.has(nodeId)) continue;
        visited.add(nodeId);

        const deps = graph.dependencies[nodeId] || [];
        for (const dep of deps) {
            if (!visited.has(dep) && graph.nodes[dep]) {
                const newPath = [...path, dep];
                queue.push(newPath);
            }
        }
    }

    return null;
}

function getGraphStats(graph) {
    const nodes = Object.keys(graph.nodes);
    const edges = Object.keys(graph.edges);

    const degreeSum = nodes.reduce((sum, id) => {
        const deps = graph.dependencies[id] || [];
        const dependents = graph.dependents[id] || [];
        return sum + deps.length + dependents.length;
    }, 0);

    const averageDegree = nodes.length > 0 ? degreeSum / nodes.length : 0;

    const maxIn = Math.max(...nodes.map(id => (graph.dependencies[id] || []).length), 0);
    const maxOut = Math.max(...nodes.map(id => (graph.dependents[id] || []).length), 0);

    const providerCount = Object.keys(graph.providerMap).length;
    const familyCount = Object.keys(graph.familyMap).length;
    const capabilityCount = Object.keys(graph.capabilityMap).length;

    const circularCount = graph.circularDependencies ? graph.circularDependencies.length : 0;

    return {
        totalNodes: nodes.length,
        totalEdges: edges.length,
        averageDegree: averageDegree,
        maxInDegree: maxIn,
        maxOutDegree: maxOut,
        totalProviders: providerCount,
        totalFamilies: familyCount,
        totalCapabilities: capabilityCount,
        circularDependencies: circularCount,
        orphanModels: graph.orphanModels ? graph.orphanModels.length : 0,
        rootModels: graph.rootModels ? graph.rootModels.length : 0,
        leafModels: graph.leafModels ? graph.leafModels.length : 0,
        connectedComponents: graph.components ? graph.components.length : 0
    };
}

async function getGraphSummary() {
    const graph = await getCachedGraph();
    const stats = getGraphStats(graph);

    return {
        timestamp: new Date().toISOString(),
        stats: stats,
        nodes: Object.keys(graph.nodes).map(id => ({
            id: id,
            name: graph.nodes[id].name,
            provider: graph.nodes[id].provider,
            family: graph.nodes[id].family,
            dependencies: (graph.dependencies[id] || []).length,
            dependents: (graph.dependents[id] || []).length
        })),
        circularDependencies: graph.circularDependencies || [],
        components: graph.components || []
    };
}

async function validateGraph() {
    const graph = await getCachedGraph();
    const issues = [];
    const warnings = [];

    const modelIds = new Set(Object.keys(graph.nodes));

    for (const id of modelIds) {
        const deps = graph.dependencies[id] || [];
        for (const dep of deps) {
            if (!modelIds.has(dep)) {
                issues.push(`Model "${id}" depends on missing model "${dep}"`);
            }
        }
    }

    const circular = graph.circularDependencies || [];
    for (const cycle of circular) {
        warnings.push(`Circular dependency detected: ${cycle.join(' -> ')}`);
    }

    const orphans = graph.orphanModels || [];
    if (orphans.length > 0) {
        warnings.push(`Orphan models found: ${orphans.join(', ')}`);
    }

    const duplicateDeps = {};
    for (const id of modelIds) {
        const deps = graph.dependencies[id] || [];
        const unique = new Set(deps);
        if (deps.length !== unique.size) {
            issues.push(`Model "${id}" has duplicate dependencies`);
        }
    }

    return {
        valid: issues.length === 0,
        timestamp: new Date().toISOString(),
        totalNodes: modelIds.size,
        totalEdges: Object.keys(graph.edges).length,
        issues: issues,
        warnings: warnings,
        circularDependencies: circular,
        orphanModels: orphans
    };
}

async function verifyGraph() {
    const validation = await validateGraph();
    const graph = await getCachedGraph();
    const stats = getGraphStats(graph);

    return {
        verified: validation.valid && stats.totalNodes > 0,
        timestamp: new Date().toISOString(),
        validation: validation,
        stats: stats
    };
}

async function rebuildGraph() {
    graphCache = null;
    graphCacheChecksum = null;
    graphCacheTimestamp = null;
    return await buildDependencyGraph();
}

function clearGraphCache() {
    graphCache = null;
    graphCacheChecksum = null;
    graphCacheTimestamp = null;
    return { cleared: true, timestamp: new Date().toISOString() };
}

function getGraphCacheStatus() {
    return {
        cached: graphCache !== null,
        checksum: graphCacheChecksum,
        timestamp: graphCacheTimestamp,
        nodes: graphCache ? Object.keys(graphCache.nodes).length : 0,
        edges: graphCache ? Object.keys(graphCache.edges).length : 0
    };
}

function topologicalSort(graph) {
    const nodes = Object.keys(graph.nodes);
    const inDegree = {};
    const queue = [];
    const result = [];
    const cycles = [];

    for (const id of nodes) {
        const deps = (graph.dependencies[id] || []).filter(dep => nodes.includes(dep));
        inDegree[id] = deps.length;
        if (inDegree[id] === 0) {
            queue.push(id);
        }
    }

    while (queue.length > 0) {
        const id = queue.shift();
        result.push(id);

        const dependents = graph.dependents[id] || [];
        for (const dep of dependents) {
            if (nodes.includes(dep)) {
                inDegree[dep]--;
                if (inDegree[dep] === 0) {
                    queue.push(dep);
                }
            }
        }
    }

    if (result.length !== nodes.length) {
        const remaining = nodes.filter(id => !result.includes(id));
        const visited = new Set();
        const recursionStack = new Set();

        function findCycle(nodeId, path) {
            if (recursionStack.has(nodeId)) {
                const cycleStart = path.indexOf(nodeId);
                cycles.push(path.slice(cycleStart));
                return;
            }
            if (visited.has(nodeId)) return;

            visited.add(nodeId);
            recursionStack.add(nodeId);
            path.push(nodeId);

            const deps = graph.dependencies[nodeId] || [];
            for (const dep of deps) {
                if (remaining.includes(dep)) {
                    findCycle(dep, path.slice());
                }
            }

            recursionStack.delete(nodeId);
        }

        for (const id of remaining) {
            if (!visited.has(id)) {
                findCycle(id, []);
            }
        }

        const uniqueCycles = [];
        const cycleSet = new Set();
        for (const cycle of cycles) {
            const sorted = [...cycle].sort();
            const key = sorted.join('->');
            if (!cycleSet.has(key)) {
                cycleSet.add(key);
                uniqueCycles.push(cycle);
            }
        }

        return {
            order: result,
            hasCycle: true,
            cycles: uniqueCycles
        };
    }

    return {
        order: result,
        hasCycle: false,
        cycles: []
    };
}

function getOrphanModels(graph) {
    const orphans = [];
    const nodes = Object.keys(graph.nodes);

    for (const id of nodes) {
        const deps = graph.dependencies[id] || [];
        const dependents = graph.dependents[id] || [];
        if (deps.length === 0 && dependents.length === 0) {
            orphans.push(id);
        }
    }

    return orphans;
}

function getRootModels(graph) {
    const roots = [];
    const nodes = Object.keys(graph.nodes);

    for (const id of nodes) {
        const deps = graph.dependencies[id] || [];
        if (deps.length === 0) {
            roots.push(id);
        }
    }

    return roots;
}

function getLeafModels(graph) {
    const leaves = [];
    const nodes = Object.keys(graph.nodes);

    for (const id of nodes) {
        const dependents = graph.dependents[id] || [];
        if (dependents.length === 0) {
            leaves.push(id);
        }
    }

    return leaves;
}

function getConnectedComponents(graph) {
    const nodes = Object.keys(graph.nodes);
    const visited = new Set();
    const components = [];

    function dfs(id, component) {
        visited.add(id);
        component.push(id);

        const neighbors = new Set([
            ...(graph.dependencies[id] || []),
            ...(graph.dependents[id] || [])
        ]);

        for (const neighbor of neighbors) {
            if (!visited.has(neighbor) && graph.nodes[neighbor]) {
                dfs(neighbor, component);
            }
        }
    }

    for (const id of nodes) {
        if (!visited.has(id)) {
            const component = [];
            dfs(id, component);
            components.push(component);
        }
    }

    return components;
}

async function getGraphExport() {
    const graph = await getCachedGraph();
    return {
        exportedAt: new Date().toISOString(),
        version: '1.0.0',
        graph: deepClone(graph)
    };
}

async function getGraphVisualizationData() {
    const graph = await getCachedGraph();
    const nodes = Object.keys(graph.nodes).map(id => ({
        id: id,
        label: graph.nodes[id].name || id,
        provider: graph.nodes[id].provider,
        family: graph.nodes[id].family,
        status: graph.nodes[id].status,
        runtimeStatus: graph.nodes[id].runtimeStatus,
        certified: graph.nodes[id].certified,
        health: graph.nodes[id].health,
        score: calculateModelScore(graph.nodes[id]),
        size: calculateModelScore(graph.nodes[id]) / 10 + 5
    }));

    const edges = Object.keys(graph.edges).map(key => {
        const edge = graph.edges[key];
        return {
            source: edge.source,
            target: edge.target,
            type: edge.type || 'depends_on'
        };
    });

    const circular = graph.circularDependencies || [];

    return {
        timestamp: new Date().toISOString(),
        nodes: nodes,
        edges: edges,
        circularDependencies: circular,
        stats: getGraphStats(graph)
    };
}

module.exports = {
    buildDependencyGraph,
    buildProviderGraph,
    buildFamilyGraph,
    buildCapabilityGraph,
    getModelRelationships,
    getModelDependencies,
    getModelDependents,
    resolveExecutionOrder,
    detectCircularDependencies,
    findDependencyPath,
    findShortestPath,
    getGraphStats,
    getGraphSummary,
    validateGraph,
    verifyGraph,
    rebuildGraph,
    clearGraphCache,
    getGraphCacheStatus,
    topologicalSort,
    getOrphanModels,
    getRootModels,
    getLeafModels,
    getConnectedComponents,
    getGraphExport,
    getGraphVisualizationData
};