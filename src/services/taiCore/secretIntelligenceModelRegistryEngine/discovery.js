/**
 * Secret Intelligence Model Registry Engine - Discovery
 * W32 - Model Registry Engine - PRODUCTION FINAL
 */

const storage = require('./storage');
const model = require('./model');
const search = require('./search');
const graph = require('./graph');
const {
    deepClone,
    calculateModelScore,
    getModelCapabilities,
    sortModelsByScore
} = require('./helpers');

let discoveryCache = new Map();
const CACHE_TTL = 60000;
const MAX_CACHE_SIZE = 100;

function cleanExpiredCache() {
    const now = Date.now();
    for (const [key, value] of discoveryCache) {
        if ((now - value.timestamp) > CACHE_TTL) {
            discoveryCache.delete(key);
        }
    }
}

function trimCache() {
    if (discoveryCache.size > MAX_CACHE_SIZE) {
        const entries = Array.from(discoveryCache.entries());
        entries.sort((a, b) => a[1].timestamp - b[1].timestamp);
        const toDelete = entries.slice(0, entries.length - MAX_CACHE_SIZE);
        for (const [key] of toDelete) {
            discoveryCache.delete(key);
        }
    }
}

function getCacheKey(method, params) {
    return `${method}:${JSON.stringify(params)}`;
}

function cacheResult(key, result) {
    discoveryCache.set(key, { result: deepClone(result), timestamp: Date.now() });
    trimCache();
    return result;
}

function getCachedResult(key) {
    cleanExpiredCache();
    const cached = discoveryCache.get(key);
    if (cached && (Date.now() - cached.timestamp) < CACHE_TTL) {
        return cached.result;
    }
    return null;
}

function clearDiscoveryCache() {
    discoveryCache.clear();
    return { cleared: true, timestamp: new Date().toISOString() };
}

async function discoverModels(options = {}) {
    const key = getCacheKey('discoverModels', options);
    const cached = getCachedResult(key);
    if (cached) return cached;

    const results = await model.listModels(options);
    return cacheResult(key, results);
}

async function discoverAvailable(options = {}) {
    const key = getCacheKey('discoverAvailable', options);
    const cached = getCachedResult(key);
    if (cached) return cached;

    const results = await model.findAvailableModels(options);
    return cacheResult(key, results);
}

async function discoverCertified(options = {}) {
    const key = getCacheKey('discoverCertified', options);
    const cached = getCachedResult(key);
    if (cached) return cached;

    const results = await model.findCertifiedModels(options);
    return cacheResult(key, results);
}

async function discoverRecommended(options = {}) {
    const key = getCacheKey('discoverRecommended', options);
    const cached = getCachedResult(key);
    if (cached) return cached;

    const criteria = {
        certified: options.certified !== undefined ? options.certified : true,
        available: options.available !== undefined ? options.available : true,
        minHealth: options.minHealth || 70,
        limit: options.limit || 10,
        weights: options.weights || {}
    };

    if (options.capability) {
        criteria.capability = options.capability;
    }

    if (options.provider) {
        criteria.provider = options.provider;
    }

    if (options.family) {
        criteria.family = options.family;
    }

    const results = await model.rankModels(criteria);
    return cacheResult(key, results);
}

async function discoverByProvider(provider, options = {}) {
    const key = getCacheKey('discoverByProvider', { provider, ...options });
    const cached = getCachedResult(key);
    if (cached) return cached;

    const results = await model.findByProvider(provider, options);
    return cacheResult(key, results);
}

async function discoverByFamily(family, options = {}) {
    const key = getCacheKey('discoverByFamily', { family, ...options });
    const cached = getCachedResult(key);
    if (cached) return cached;

    const results = await model.findByFamily(family, options);
    return cacheResult(key, results);
}

async function discoverByCapability(capability, options = {}) {
    const key = getCacheKey('discoverByCapability', { capability, ...options });
    const cached = getCachedResult(key);
    if (cached) return cached;

    const results = await model.findByCapability(capability, options);
    return cacheResult(key, results);
}

async function discoverByCategory(category, options = {}) {
    const key = getCacheKey('discoverByCategory', { category, ...options });
    const cached = getCachedResult(key);
    if (cached) return cached;

    const results = await model.findByCategory(category, options);
    return cacheResult(key, results);
}

async function discoverByCost(costProfiles, options = {}) {
    const key = getCacheKey('discoverByCost', { costProfiles, ...options });
    const cached = getCachedResult(key);
    if (cached) return cached;

    const costs = Array.isArray(costProfiles) ? costProfiles : [costProfiles];
    const results = await model.listModels({ ...options, costProfile: costs });
    return cacheResult(key, results);
}

async function discoverByLatency(maxLatency, options = {}) {
    const key = getCacheKey('discoverByLatency', { maxLatency, ...options });
    const cached = getCachedResult(key);
    if (cached) return cached;

    const results = await search.searchByLatency(maxLatency, options);
    return cacheResult(key, results);
}

async function discoverByHealth(minHealth, maxHealth, options = {}) {
    const key = getCacheKey('discoverByHealth', { minHealth, maxHealth, ...options });
    const cached = getCachedResult(key);
    if (cached) return cached;

    const results = await model.listModels({
        ...options,
        minHealth: minHealth,
        maxHealth: maxHealth
    });
    return cacheResult(key, results);
}

async function discoverByContextWindow(minWindow, maxWindow, options = {}) {
    const key = getCacheKey('discoverByContextWindow', { minWindow, maxWindow, ...options });
    const cached = getCachedResult(key);
    if (cached) return cached;

    const results = await search.searchByContextWindow(minWindow, maxWindow, options);
    return cacheResult(key, results);
}

async function discoverFallbacks(modelId, options = {}) {
    const key = getCacheKey('discoverFallbacks', { modelId, ...options });
    const cached = getCachedResult(key);
    if (cached) return cached;

    const graphData = await graph.buildDependencyGraph();
    const fallbackIds = graphData.dependents[modelId] || [];

    let results = fallbackIds
        .map(id => graphData.nodes[id])
        .filter(Boolean);

    if (options.minHealth) {
        results = results.filter(m => m.health >= options.minHealth);
    }

    if (options.certified) {
        results = results.filter(m => m.certified);
    }

    if (options.available) {
        results = results.filter(m => m.runtimeStatus === 'online');
    }

    results = sortModelsByScore(results, 'desc');

    if (options.limit) {
        results = results.slice(0, options.limit);
    }

    return cacheResult(key, results);
}

async function discoverAlternatives(modelId, options = {}) {
    const key = getCacheKey('discoverAlternatives', { modelId, ...options });
    const cached = getCachedResult(key);
    if (cached) return cached;

    const modelData = await storage.getModel(modelId);
    if (!modelData) {
        throw new Error(`Model with ID "${modelId}" not found`);
    }

    const capabilities = getModelCapabilities(modelData);
    const models = await storage.getModels();

    let results = models.filter(m => {
        if (m.id === modelId) return false;
        const caps = getModelCapabilities(m);
        return capabilities.some(c => caps.includes(c));
    });

    if (options.minHealth) {
        results = results.filter(m => m.health >= options.minHealth);
    }

    if (options.certified) {
        results = results.filter(m => m.certified);
    }

    if (options.available) {
        results = results.filter(m => m.runtimeStatus === 'online');
    }

    if (options.provider) {
        results = results.filter(m => m.provider === options.provider);
    }

    if (options.family) {
        results = results.filter(m => m.family === options.family);
    }

    results = sortModelsByScore(results, 'desc');

    if (options.limit) {
        results = results.slice(0, options.limit);
    }

    return cacheResult(key, results);
}

async function discoverSimilar(modelId, options = {}) {
    const key = getCacheKey('discoverSimilar', { modelId, ...options });
    const cached = getCachedResult(key);
    if (cached) return cached;

    const target = await storage.getModel(modelId);
    if (!target) {
        throw new Error(`Model with ID "${modelId}" not found`);
    }

    const models = await storage.getModels();
    const targetCaps = getModelCapabilities(target);
    let results = [];

    for (const modelData of models) {
        if (modelData.id === modelId) continue;

        const caps = getModelCapabilities(modelData);
        const commonCaps = targetCaps.filter(c => caps.includes(c));
        const similarity = targetCaps.length > 0 ? commonCaps.length / targetCaps.length : 0;

        if (similarity > (options.minSimilarity || 0.3)) {
            results.push({
                ...modelData,
                similarity: similarity,
                commonCapabilities: commonCaps
            });
        }
    }

    results.sort((a, b) => b.similarity - a.similarity);

    if (options.minHealth) {
        results = results.filter(m => m.health >= options.minHealth);
    }

    if (options.certified) {
        results = results.filter(m => m.certified);
    }

    if (options.available) {
        results = results.filter(m => m.runtimeStatus === 'online');
    }

    const limit = options.limit || 10;
    return cacheResult(key, results.slice(0, limit).map(m => deepClone(m)));
}

async function discoverCompatible(modelId, options = {}) {
    const key = getCacheKey('discoverCompatible', { modelId, ...options });
    const cached = getCachedResult(key);
    if (cached) return cached;

    const modelData = await storage.getModel(modelId);
    if (!modelData) {
        throw new Error(`Model with ID "${modelId}" not found`);
    }

    const models = await storage.getModels();
    const deps = modelData.dependencies || [];

    let results = models.filter(m => {
        if (m.id === modelId) return false;
        const caps = getModelCapabilities(m);
        return deps.every(d => caps.includes(d));
    });

    if (options.minHealth) {
        results = results.filter(m => m.health >= options.minHealth);
    }

    if (options.certified) {
        results = results.filter(m => m.certified);
    }

    if (options.available) {
        results = results.filter(m => m.runtimeStatus === 'online');
    }

    results = sortModelsByScore(results, 'desc');

    if (options.limit) {
        results = results.slice(0, options.limit);
    }

    return cacheResult(key, results);
}

async function discoverDependencies(modelId, options = {}) {
    const key = getCacheKey('discoverDependencies', { modelId, ...options });
    const cached = getCachedResult(key);
    if (cached) return cached;

    const graphData = await graph.buildDependencyGraph();
    const depIds = graphData.dependencies[modelId] || [];

    let results = depIds
        .map(id => graphData.nodes[id])
        .filter(Boolean);

    if (options.minHealth) {
        results = results.filter(m => m.health >= options.minHealth);
    }

    if (options.certified) {
        results = results.filter(m => m.certified);
    }

    if (options.available) {
        results = results.filter(m => m.runtimeStatus === 'online');
    }

    results = sortModelsByScore(results, 'desc');

    if (options.limit) {
        results = results.slice(0, options.limit);
    }

    return cacheResult(key, results);
}

async function discoverDependents(modelId, options = {}) {
    const key = getCacheKey('discoverDependents', { modelId, ...options });
    const cached = getCachedResult(key);
    if (cached) return cached;

    const graphData = await graph.buildDependencyGraph();
    const depIds = graphData.dependents[modelId] || [];

    let results = depIds
        .map(id => graphData.nodes[id])
        .filter(Boolean);

    if (options.minHealth) {
        results = results.filter(m => m.health >= options.minHealth);
    }

    if (options.certified) {
        results = results.filter(m => m.certified);
    }

    if (options.available) {
        results = results.filter(m => m.runtimeStatus === 'online');
    }

    results = sortModelsByScore(results, 'desc');

    if (options.limit) {
        results = results.slice(0, options.limit);
    }

    return cacheResult(key, results);
}

async function discoverExecutionPlan(modelIds, options = {}) {
    const key = getCacheKey('discoverExecutionPlan', { modelIds, ...options });
    const cached = getCachedResult(key);
    if (cached) return cached;

    const graphData = await graph.buildDependencyGraph();
    const result = graph.resolveExecutionOrder(modelIds);

    const orderedModels = result.order
        .map(id => graphData.nodes[id])
        .filter(Boolean);

    return cacheResult(key, {
        order: result.order,
        orderedModels: orderedModels,
        hasCycle: result.hasCycle,
        cycles: result.cycles
    });
}

async function discoverBestForTask(taskType, options = {}) {
    const key = getCacheKey('discoverBestForTask', { taskType, ...options });
    const cached = getCachedResult(key);
    if (cached) return cached;

    const capabilityMap = {
        chat: 'chat',
        reasoning: 'reasoning',
        code: 'code',
        vision: 'vision',
        audio: 'audio',
        multimodal: 'multimodal',
        embedding: 'embedding',
        search: 'search',
        rag: 'rag'
    };

    const capability = capabilityMap[taskType];
    if (!capability) {
        throw new Error(`Unknown task type: ${taskType}`);
    }

    const results = await model.rankModels({
        capability: capability,
        certified: options.certified !== undefined ? options.certified : true,
        available: options.available !== undefined ? options.available : true,
        minHealth: options.minHealth || 70,
        limit: 1,
        weights: options.weights || {}
    });

    return cacheResult(key, results);
}

async function discoverCheapestForTask(taskType, options = {}) {
    const key = getCacheKey('discoverCheapestForTask', { taskType, ...options });
    const cached = getCachedResult(key);
    if (cached) return cached;

    const results = await discoverBestForTask(taskType, options);
    const sorted = sortByCost(results);

    return cacheResult(key, sorted);
}

async function discoverFastestForTask(taskType, options = {}) {
    const key = getCacheKey('discoverFastestForTask', { taskType, ...options });
    const cached = getCachedResult(key);
    if (cached) return cached;

    const results = await discoverBestForTask(taskType, options);
    const sorted = sortByLatency(results);

    return cacheResult(key, sorted);
}

async function discoverHighestQualityForTask(taskType, options = {}) {
    const key = getCacheKey('discoverHighestQualityForTask', { taskType, ...options });
    const cached = getCachedResult(key);
    if (cached) return cached;

    const results = await discoverBestForTask(taskType, options);
    const sorted = sortByQuality(results);

    return cacheResult(key, sorted);
}

function sortByCost(results) {
    const costOrder = {
        free: 0,
        low: 1,
        medium: 2,
        high: 3,
        premium: 4
    };
    return [...results].sort((a, b) => {
        const aCost = costOrder[a.costProfile] || 5;
        const bCost = costOrder[b.costProfile] || 5;
        return aCost - bCost;
    });
}

function sortByLatency(results) {
    return [...results].sort((a, b) => {
        const aLatency = a.latencyMs || Infinity;
        const bLatency = b.latencyMs || Infinity;
        return aLatency - bLatency;
    });
}

function sortByQuality(results) {
    return [...results].sort((a, b) => {
        const aScore = calculateModelScore(a);
        const bScore = calculateModelScore(b);
        return bScore - aScore;
    });
}

async function discoverByCriteria(criteria = {}) {
    const key = getCacheKey('discoverByCriteria', criteria);
    const cached = getCachedResult(key);
    if (cached) return cached;

    const models = await storage.getModels();
    let results = models;

    if (criteria.provider) {
        const providers = Array.isArray(criteria.provider) ? criteria.provider : [criteria.provider];
        results = results.filter(m => providers.includes(m.provider));
    }

    if (criteria.family) {
        const families = Array.isArray(criteria.family) ? criteria.family : [criteria.family];
        results = results.filter(m => families.includes(m.family));
    }

    if (criteria.status) {
        const statuses = Array.isArray(criteria.status) ? criteria.status : [criteria.status];
        results = results.filter(m => statuses.includes(m.status));
    }

    if (criteria.runtimeStatus) {
        const statuses = Array.isArray(criteria.runtimeStatus) ? criteria.runtimeStatus : [criteria.runtimeStatus];
        results = results.filter(m => statuses.includes(m.runtimeStatus));
    }

    if (criteria.category) {
        const categories = Array.isArray(criteria.category) ? criteria.category : [criteria.category];
        results = results.filter(m => categories.includes(m.category));
    }

    if (criteria.modality) {
        const modalities = Array.isArray(criteria.modality) ? criteria.modality : [criteria.modality];
        results = results.filter(m => modalities.includes(m.modality));
    }

    if (criteria.certified !== undefined) {
        results = results.filter(m => m.certified === criteria.certified);
    }

    if (criteria.availability) {
        const availabilities = Array.isArray(criteria.availability) ? criteria.availability : [criteria.availability];
        results = results.filter(m => availabilities.includes(m.availability));
    }

    if (criteria.costProfile) {
        const costs = Array.isArray(criteria.costProfile) ? criteria.costProfile : [criteria.costProfile];
        results = results.filter(m => costs.includes(m.costProfile));
    }

    if (criteria.minHealth) {
        results = results.filter(m => m.health >= criteria.minHealth);
    }

    if (criteria.maxHealth) {
        results = results.filter(m => m.health <= criteria.maxHealth);
    }

    if (criteria.capability) {
        const capabilities = Array.isArray(criteria.capability) ? criteria.capability : [criteria.capability];
        results = results.filter(m => {
            const caps = getModelCapabilities(m);
            return capabilities.every(c => caps.includes(c));
        });
    }

    if (criteria.tags) {
        const tags = Array.isArray(criteria.tags) ? criteria.tags : [criteria.tags];
        results = results.filter(m => m.tags && tags.every(t => m.tags.includes(t)));
    }

    if (criteria.minContextWindow) {
        results = results.filter(m => (m.contextWindow || 0) >= criteria.minContextWindow);
    }

    if (criteria.maxContextWindow) {
        results = results.filter(m => (m.contextWindow || 0) <= criteria.maxContextWindow);
    }

    if (criteria.maxLatency) {
        results = results.filter(m => (m.latencyMs || 0) <= criteria.maxLatency);
    }

    if (criteria.search) {
        const searchResults = await search.searchModels(criteria.search, { limit: 1000 });
        const searchIds = new Set(searchResults.map(m => m.id));
        results = results.filter(m => searchIds.has(m.id));
    }

    results = sortModelsByScore(results, 'desc');

    if (criteria.limit) {
        results = results.slice(0, criteria.limit);
    }

    return cacheResult(key, results);
}

function rankDiscoveredModels(results, options = {}) {
    const weights = options.weights || {};
    const ranked = results.map(item => ({
        ...item,
        discoveryScore: calculateModelScore(item, weights)
    }));

    ranked.sort((a, b) => b.discoveryScore - a.discoveryScore);

    if (options.limit) {
        return ranked.slice(0, options.limit);
    }

    return ranked;
}

function scoreDiscoveryResult(modelData, criteria = {}) {
    let score = 0;

    if (criteria.healthWeight) {
        score += (modelData.health || 0) * criteria.healthWeight;
    }

    if (criteria.certificationWeight && modelData.certified) {
        score += criteria.certificationWeight;
    }

    if (criteria.availabilityWeight && modelData.runtimeStatus === 'online') {
        score += criteria.availabilityWeight;
    }

    if (criteria.costWeight && modelData.costProfile) {
        const costMap = { free: 10, low: 8, medium: 5, high: 3, premium: 1 };
        score += (costMap[modelData.costProfile] || 0) * criteria.costWeight;
    }

    if (criteria.contextWindowWeight && modelData.contextWindow) {
        const maxWindow = 10000000;
        score += (Math.min(modelData.contextWindow / maxWindow, 1)) * criteria.contextWindowWeight;
    }

    if (criteria.latencyWeight && modelData.latencyMs) {
        const latencyScore = Math.max(0, 1 - (modelData.latencyMs / 5000));
        score += latencyScore * criteria.latencyWeight;
    }

    return Math.min(100, score);
}

function filterDiscoveryResults(results, filters = {}) {
    let filtered = results;

    if (filters.minHealth) {
        filtered = filtered.filter(m => m.health >= filters.minHealth);
    }

    if (filters.maxHealth) {
        filtered = filtered.filter(m => m.health <= filters.maxHealth);
    }

    if (filters.certified !== undefined) {
        filtered = filtered.filter(m => m.certified === filters.certified);
    }

    if (filters.available !== undefined) {
        filtered = filtered.filter(m => m.runtimeStatus === 'online');
    }

    if (filters.provider) {
        const providers = Array.isArray(filters.provider) ? filters.provider : [filters.provider];
        filtered = filtered.filter(m => providers.includes(m.provider));
    }

    if (filters.family) {
        const families = Array.isArray(filters.family) ? filters.family : [filters.family];
        filtered = filtered.filter(m => families.includes(m.family));
    }

    if (filters.costProfile) {
        const costs = Array.isArray(filters.costProfile) ? filters.costProfile : [filters.costProfile];
        filtered = filtered.filter(m => costs.includes(m.costProfile));
    }

    if (filters.capability) {
        const capabilities = Array.isArray(filters.capability) ? filters.capability : [filters.capability];
        filtered = filtered.filter(m => {
            const caps = getModelCapabilities(m);
            return capabilities.every(c => caps.includes(c));
        });
    }

    return filtered;
}

function groupDiscoveryResults(results, groupBy) {
    const grouped = {};
    for (const item of results) {
        const key = item[groupBy] || 'unknown';
        if (!grouped[key]) grouped[key] = [];
        grouped[key].push(item);
    }
    return grouped;
}

async function getDiscoverySummary() {
    const models = await storage.getModels();
    const certified = models.filter(m => m.certified);
    const available = models.filter(m => m.runtimeStatus === 'online');
    const healthy = models.filter(m => m.health >= 70);

    const providers = new Set(models.map(m => m.provider).filter(Boolean));
    const families = new Set(models.map(m => m.family).filter(Boolean));

    const avgHealth = models.length > 0 
        ? models.reduce((sum, m) => sum + (m.health || 0), 0) / models.length 
        : 0;

    return {
        timestamp: new Date().toISOString(),
        totalModels: models.length,
        certifiedCount: certified.length,
        availableCount: available.length,
        healthyCount: healthy.length,
        uniqueProviders: providers.size,
        uniqueFamilies: families.size,
        averageHealth: avgHealth
    };
}

async function getDiscoveryStatistics() {
    const models = await storage.getModels();
    const certified = models.filter(m => m.certified);
    const available = models.filter(m => m.runtimeStatus === 'online');

    const providerDistribution = {};
    for (const model of models) {
        const provider = model.provider || 'unknown';
        if (!providerDistribution[provider]) providerDistribution[provider] = 0;
        providerDistribution[provider]++;
    }

    const familyDistribution = {};
    for (const model of models) {
        const family = model.family || 'unknown';
        if (!familyDistribution[family]) familyDistribution[family] = 0;
        familyDistribution[family]++;
    }

    const costDistribution = {};
    for (const model of models) {
        const cost = model.costProfile || 'unknown';
        if (!costDistribution[cost]) costDistribution[cost] = 0;
        costDistribution[cost]++;
    }

    const certificationRate = models.length > 0 
        ? (certified.length / models.length * 100) 
        : 0;

    const availabilityRate = models.length > 0 
        ? (available.length / models.length * 100) 
        : 0;

    const avgScore = models.length > 0 
        ? models.reduce((sum, m) => sum + calculateModelScore(m), 0) / models.length 
        : 0;

    return {
        timestamp: new Date().toISOString(),
        totalModels: models.length,
        certificationRate: certificationRate,
        availabilityRate: availabilityRate,
        averageScore: avgScore,
        providerDistribution: providerDistribution,
        familyDistribution: familyDistribution,
        costDistribution: costDistribution
    };
}

module.exports = {
    discoverModels,
    discoverAvailable,
    discoverCertified,
    discoverRecommended,
    discoverByProvider,
    discoverByFamily,
    discoverByCapability,
    discoverByCategory,
    discoverByCost,
    discoverByLatency,
    discoverByHealth,
    discoverByContextWindow,
    discoverFallbacks,
    discoverAlternatives,
    discoverSimilar,
    discoverCompatible,
    discoverDependencies,
    discoverDependents,
    discoverExecutionPlan,
    discoverBestForTask,
    discoverCheapestForTask,
    discoverFastestForTask,
    discoverHighestQualityForTask,
    discoverByCriteria,
    rankDiscoveredModels,
    scoreDiscoveryResult,
    filterDiscoveryResults,
    groupDiscoveryResults,
    getDiscoverySummary,
    getDiscoveryStatistics,
    clearDiscoveryCache
};