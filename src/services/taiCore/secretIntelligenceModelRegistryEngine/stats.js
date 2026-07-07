/**
 * Secret Intelligence Model Registry Engine - Statistics
 * W32 - Model Registry Engine - PRODUCTION FINAL
 */

const storage = require('./storage');
const certification = require('./certification');
const graph = require('./graph');
const discovery = require('./discovery');
const {
    deepClone,
    calculateModelScore,
    getModelCapabilities
} = require('./helpers');

let statsCache = new Map();
const CACHE_TTL = 30000;
const MAX_CACHE_SIZE = 50;

function cleanExpiredCache() {
    const now = Date.now();
    for (const [key, value] of statsCache) {
        if ((now - value.timestamp) > CACHE_TTL) {
            statsCache.delete(key);
        }
    }
}

function trimCache() {
    if (statsCache.size > MAX_CACHE_SIZE) {
        const entries = Array.from(statsCache.entries());
        entries.sort((a, b) => a[1].timestamp - b[1].timestamp);
        const toDelete = entries.slice(0, entries.length - MAX_CACHE_SIZE);
        for (const [key] of toDelete) {
            statsCache.delete(key);
        }
    }
}

function getCacheKey(fn, options) {
    return `${fn}:${JSON.stringify(options)}`;
}

function cacheStats(key, stats) {
    statsCache.set(key, { stats: deepClone(stats), timestamp: Date.now() });
    trimCache();
    return deepClone(stats);
}

function getCachedStats(key) {
    cleanExpiredCache();
    const cached = statsCache.get(key);
    if (cached && (Date.now() - cached.timestamp) < CACHE_TTL) {
        return deepClone(cached.stats);
    }
    return null;
}

function clearStatisticsCache() {
    statsCache.clear();
    return { cleared: true, timestamp: new Date().toISOString() };
}

function getBaseStatsMetadata(scope) {
    return {
        timestamp: new Date().toISOString(),
        scope: scope,
        generatedBy: 'secretIntelligenceModelRegistryEngine'
    };
}

function calculateMedian(values) {
    if (!values || values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function calculatePercentile(values, percentile) {
    if (!values || values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const index = Math.ceil((percentile / 100) * sorted.length) - 1;
    return sorted[Math.max(0, Math.min(index, sorted.length - 1))];
}

function calculateStdDev(values) {
    if (!values || values.length < 2) return 0;
    const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
    const squaredDiffs = values.map(v => Math.pow(v - mean, 2));
    return Math.sqrt(squaredDiffs.reduce((sum, v) => sum + v, 0) / values.length);
}

function calculateOutliers(values, threshold = 1.5) {
    if (!values || values.length < 4) return [];
    const sorted = [...values].sort((a, b) => a - b);
    const q1 = calculatePercentile(sorted, 25);
    const q3 = calculatePercentile(sorted, 75);
    const iqr = q3 - q1;
    const lowerBound = q1 - threshold * iqr;
    const upperBound = q3 + threshold * iqr;
    return values.filter(v => v < lowerBound || v > upperBound);
}

async function getStatistics(options = {}) {
    const key = getCacheKey('getStatistics', options);
    const cached = getCachedStats(key);
    if (cached) return cached;

    const models = await storage.getModels();
    const registryStats = await storage.getRegistryStatistics();
    const total = models.length;

    const certified = models.filter(m => m.certified).length;
    const online = models.filter(m => m.runtimeStatus === 'online').length;
    const offline = models.filter(m => m.runtimeStatus === 'offline').length;
    const degraded = models.filter(m => m.runtimeStatus === 'degraded').length;
    const maintenance = models.filter(m => m.runtimeStatus === 'maintenance').length;
    const unknown = models.filter(m => m.runtimeStatus === 'unknown').length;

    const active = models.filter(m => m.status === 'active').length;
    const draft = models.filter(m => m.status === 'draft').length;
    const deprecated = models.filter(m => m.status === 'deprecated').length;
    const archived = models.filter(m => m.status === 'archived').length;

    const healthValues = models.map(m => m.health).filter(v => v !== undefined && v !== null);
    const contextWindowValues = models.map(m => m.contextWindow).filter(v => v !== undefined && v !== null);
    const latencyValues = models.map(m => m.latencyMs).filter(v => v !== undefined && v !== null);
    const scoreValues = models.map(m => calculateModelScore(m));

    const providerDistribution = {};
    for (const m of models) {
        const provider = m.provider || 'unknown';
        if (!providerDistribution[provider]) providerDistribution[provider] = 0;
        providerDistribution[provider]++;
    }

    const familyDistribution = {};
    for (const m of models) {
        const family = m.family || 'unknown';
        if (!familyDistribution[family]) familyDistribution[family] = 0;
        familyDistribution[family]++;
    }

    const costDistribution = {};
    for (const m of models) {
        const cost = m.costProfile || 'unknown';
        if (!costDistribution[cost]) costDistribution[cost] = 0;
        costDistribution[cost]++;
    }

    const stats = {
        ...getBaseStatsMetadata('full'),
        summary: {
            total,
            certified,
            certifiedRate: total > 0 ? (certified / total * 100) : 0,
            online,
            onlineRate: total > 0 ? (online / total * 100) : 0,
            offline,
            degraded,
            maintenance,
            unknown,
            active,
            draft,
            deprecated,
            archived,
            providers: Object.keys(providerDistribution).length,
            families: Object.keys(familyDistribution).length
        },
        health: {
            count: healthValues.length,
            min: healthValues.length > 0 ? Math.min(...healthValues) : 0,
            max: healthValues.length > 0 ? Math.max(...healthValues) : 0,
            average: healthValues.length > 0 ? healthValues.reduce((s, v) => s + v, 0) / healthValues.length : 0,
            median: calculateMedian(healthValues),
            stdDev: calculateStdDev(healthValues)
        },
        contextWindow: {
            count: contextWindowValues.length,
            min: contextWindowValues.length > 0 ? Math.min(...contextWindowValues) : 0,
            max: contextWindowValues.length > 0 ? Math.max(...contextWindowValues) : 0,
            average: contextWindowValues.length > 0 ? contextWindowValues.reduce((s, v) => s + v, 0) / contextWindowValues.length : 0,
            median: calculateMedian(contextWindowValues)
        },
        latency: {
            count: latencyValues.length,
            min: latencyValues.length > 0 ? Math.min(...latencyValues) : 0,
            max: latencyValues.length > 0 ? Math.max(...latencyValues) : 0,
            average: latencyValues.length > 0 ? latencyValues.reduce((s, v) => s + v, 0) / latencyValues.length : 0,
            median: calculateMedian(latencyValues)
        },
        scores: {
            count: scoreValues.length,
            min: scoreValues.length > 0 ? Math.min(...scoreValues) : 0,
            max: scoreValues.length > 0 ? Math.max(...scoreValues) : 0,
            average: scoreValues.length > 0 ? scoreValues.reduce((s, v) => s + v, 0) / scoreValues.length : 0,
            median: calculateMedian(scoreValues)
        },
        distribution: {
            provider: providerDistribution,
            family: familyDistribution,
            cost: costDistribution
        },
        registry: registryStats
    };

    return cacheStats(key, stats);
}

async function getStatisticsSummary(options = {}) {
    const key = getCacheKey('getStatisticsSummary', options);
    const cached = getCachedStats(key);
    if (cached) return cached;

    const fullStats = await getStatistics(options);

    const stats = {
        ...getBaseStatsMetadata('summary'),
        total: fullStats.summary.total,
        certified: fullStats.summary.certified,
        certifiedRate: fullStats.summary.certifiedRate,
        online: fullStats.summary.online,
        onlineRate: fullStats.summary.onlineRate,
        health: {
            average: fullStats.health.average,
            median: fullStats.health.median,
            min: fullStats.health.min,
            max: fullStats.health.max
        },
        scores: {
            average: fullStats.scores.average,
            median: fullStats.scores.median
        },
        providers: fullStats.summary.providers,
        families: fullStats.summary.families,
        registry: {
            totalBackups: fullStats.registry.totalBackups || 0,
            checksumValid: fullStats.registry.checksumValid
        }
    };

    return cacheStats(key, stats);
}

async function getProviderStatistics(options = {}) {
    const key = getCacheKey('getProviderStatistics', options);
    const cached = getCachedStats(key);
    if (cached) return cached;

    const models = await storage.getModels();
    const providerMap = {};

    for (const m of models) {
        const provider = m.provider || 'unknown';
        if (!providerMap[provider]) {
            providerMap[provider] = {
                provider,
                count: 0,
                certified: 0,
                online: 0,
                healthValues: [],
                scoreValues: [],
                models: []
            };
        }
        providerMap[provider].count++;
        if (m.certified) providerMap[provider].certified++;
        if (m.runtimeStatus === 'online') providerMap[provider].online++;
        if (m.health !== undefined) providerMap[provider].healthValues.push(m.health);
        providerMap[provider].scoreValues.push(calculateModelScore(m));
        providerMap[provider].models.push(m.id);
    }

    const stats = {
        ...getBaseStatsMetadata('provider'),
        totalProviders: Object.keys(providerMap).length,
        providers: Object.values(providerMap).map(p => ({
            ...p,
            certifiedRate: p.count > 0 ? (p.certified / p.count * 100) : 0,
            onlineRate: p.count > 0 ? (p.online / p.count * 100) : 0,
            avgHealth: p.healthValues.length > 0 ? p.healthValues.reduce((s, v) => s + v, 0) / p.healthValues.length : 0,
            avgScore: p.scoreValues.length > 0 ? p.scoreValues.reduce((s, v) => s + v, 0) / p.scoreValues.length : 0
        }))
    };

    stats.providers.sort((a, b) => b.count - a.count);

    return cacheStats(key, stats);
}

async function getFamilyStatistics(options = {}) {
    const key = getCacheKey('getFamilyStatistics', options);
    const cached = getCachedStats(key);
    if (cached) return cached;

    const models = await storage.getModels();
    const familyMap = {};

    for (const m of models) {
        const family = m.family || 'unknown';
        if (!familyMap[family]) {
            familyMap[family] = {
                family,
                count: 0,
                certified: 0,
                online: 0,
                healthValues: [],
                scoreValues: [],
                models: []
            };
        }
        familyMap[family].count++;
        if (m.certified) familyMap[family].certified++;
        if (m.runtimeStatus === 'online') familyMap[family].online++;
        if (m.health !== undefined) familyMap[family].healthValues.push(m.health);
        familyMap[family].scoreValues.push(calculateModelScore(m));
        familyMap[family].models.push(m.id);
    }

    const stats = {
        ...getBaseStatsMetadata('family'),
        totalFamilies: Object.keys(familyMap).length,
        families: Object.values(familyMap).map(f => ({
            ...f,
            certifiedRate: f.count > 0 ? (f.certified / f.count * 100) : 0,
            onlineRate: f.count > 0 ? (f.online / f.count * 100) : 0,
            avgHealth: f.healthValues.length > 0 ? f.healthValues.reduce((s, v) => s + v, 0) / f.healthValues.length : 0,
            avgScore: f.scoreValues.length > 0 ? f.scoreValues.reduce((s, v) => s + v, 0) / f.scoreValues.length : 0
        }))
    };

    stats.families.sort((a, b) => b.count - a.count);

    return cacheStats(key, stats);
}

async function getCapabilityStatistics(options = {}) {
    const key = getCacheKey('getCapabilityStatistics', options);
    const cached = getCachedStats(key);
    if (cached) return cached;

    const models = await storage.getModels();
    const capabilityMap = {};

    for (const m of models) {
        const caps = getModelCapabilities(m);
        for (const cap of caps) {
            if (!capabilityMap[cap]) {
                capabilityMap[cap] = {
                    capability: cap,
                    count: 0,
                    certified: 0,
                    online: 0,
                    healthValues: [],
                    scoreValues: [],
                    models: []
                };
            }
            capabilityMap[cap].count++;
            if (m.certified) capabilityMap[cap].certified++;
            if (m.runtimeStatus === 'online') capabilityMap[cap].online++;
            if (m.health !== undefined) capabilityMap[cap].healthValues.push(m.health);
            capabilityMap[cap].scoreValues.push(calculateModelScore(m));
            capabilityMap[cap].models.push(m.id);
        }
    }

    const stats = {
        ...getBaseStatsMetadata('capability'),
        totalCapabilities: Object.keys(capabilityMap).length,
        capabilities: Object.values(capabilityMap).map(c => ({
            ...c,
            certifiedRate: c.count > 0 ? (c.certified / c.count * 100) : 0,
            onlineRate: c.count > 0 ? (c.online / c.count * 100) : 0,
            avgHealth: c.healthValues.length > 0 ? c.healthValues.reduce((s, v) => s + v, 0) / c.healthValues.length : 0,
            avgScore: c.scoreValues.length > 0 ? c.scoreValues.reduce((s, v) => s + v, 0) / c.scoreValues.length : 0
        }))
    };

    stats.capabilities.sort((a, b) => b.count - a.count);

    return cacheStats(key, stats);
}

async function getCertificationStatistics(options = {}) {
    const key = getCacheKey('getCertificationStatistics', options);
    const cached = getCachedStats(key);
    if (cached) return cached;

    const certStats = await certification.getCertificationStatistics();
    const summary = await certification.getCertificationSummary();

    const stats = {
        ...getBaseStatsMetadata('certification'),
        totalCertified: certStats.totalCertified,
        averageScore: certStats.averageScore,
        minScore: certStats.minScore,
        maxScore: certStats.maxScore,
        distribution: certStats.distribution,
        certificationRate: summary.certificationRate,
        statusBreakdown: summary.statusBreakdown,
        providerBreakdown: summary.providerBreakdown,
        familyBreakdown: summary.familyBreakdown
    };

    return cacheStats(key, stats);
}

async function getRuntimeStatistics(options = {}) {
    const key = getCacheKey('getRuntimeStatistics', options);
    const cached = getCachedStats(key);
    if (cached) return cached;

    const models = await storage.getModels();
    const total = models.length;

    const online = models.filter(m => m.runtimeStatus === 'online').length;
    const offline = models.filter(m => m.runtimeStatus === 'offline').length;
    const degraded = models.filter(m => m.runtimeStatus === 'degraded').length;
    const maintenance = models.filter(m => m.runtimeStatus === 'maintenance').length;
    const unknown = models.filter(m => m.runtimeStatus === 'unknown').length;

    const byProvider = {};
    for (const m of models) {
        const provider = m.provider || 'unknown';
        if (!byProvider[provider]) {
            byProvider[provider] = { provider, total: 0, online: 0, offline: 0, degraded: 0, maintenance: 0, unknown: 0 };
        }
        byProvider[provider].total++;
        if (m.runtimeStatus === 'online') byProvider[provider].online++;
        else if (m.runtimeStatus === 'offline') byProvider[provider].offline++;
        else if (m.runtimeStatus === 'degraded') byProvider[provider].degraded++;
        else if (m.runtimeStatus === 'maintenance') byProvider[provider].maintenance++;
        else byProvider[provider].unknown++;
    }

    const stats = {
        ...getBaseStatsMetadata('runtime'),
        total,
        online,
        offline,
        degraded,
        maintenance,
        unknown,
        availabilityRate: total > 0 ? (online / total * 100) : 0,
        byProvider: Object.values(byProvider).map(p => ({
            ...p,
            onlineRate: p.total > 0 ? (p.online / p.total * 100) : 0
        }))
    };

    stats.byProvider.sort((a, b) => b.onlineRate - a.onlineRate);

    return cacheStats(key, stats);
}

async function getHealthStatistics(options = {}) {
    const key = getCacheKey('getHealthStatistics', options);
    const cached = getCachedStats(key);
    if (cached) return cached;

    const models = await storage.getModels();
    const healthValues = models.map(m => m.health).filter(v => v !== undefined && v !== null);

    const total = models.length;
    const healthy = models.filter(m => m.health >= 70).length;
    const unhealthy = models.filter(m => m.health < 70 && m.health > 0).length;
    const noHealth = models.filter(m => m.health === undefined || m.health === null).length;

    const stats = {
        ...getBaseStatsMetadata('health'),
        total,
        healthy,
        unhealthy,
        noHealth,
        healthyRate: total > 0 ? (healthy / total * 100) : 0,
        stats: {
            count: healthValues.length,
            min: healthValues.length > 0 ? Math.min(...healthValues) : 0,
            max: healthValues.length > 0 ? Math.max(...healthValues) : 0,
            average: healthValues.length > 0 ? healthValues.reduce((s, v) => s + v, 0) / healthValues.length : 0,
            median: calculateMedian(healthValues),
            stdDev: calculateStdDev(healthValues)
        },
        distribution: {
            excellent: models.filter(m => m.health >= 90).length,
            good: models.filter(m => m.health >= 70 && m.health < 90).length,
            fair: models.filter(m => m.health >= 50 && m.health < 70).length,
            poor: models.filter(m => m.health >= 30 && m.health < 50).length,
            critical: models.filter(m => m.health > 0 && m.health < 30).length,
            unknown: noHealth
        }
    };

    return cacheStats(key, stats);
}

async function getCostStatistics(options = {}) {
    const key = getCacheKey('getCostStatistics', options);
    const cached = getCachedStats(key);
    if (cached) return cached;

    const models = await storage.getModels();
    const costMap = {};

    for (const m of models) {
        const cost = m.costProfile || 'unknown';
        if (!costMap[cost]) {
            costMap[cost] = { tier: cost, count: 0, certified: 0, online: 0, healthValues: [] };
        }
        costMap[cost].count++;
        if (m.certified) costMap[cost].certified++;
        if (m.runtimeStatus === 'online') costMap[cost].online++;
        if (m.health !== undefined) costMap[cost].healthValues.push(m.health);
    }

    const costOrder = { free: 0, low: 1, medium: 2, high: 3, premium: 4 };
    const stats = {
        ...getBaseStatsMetadata('cost'),
        total: models.length,
        distribution: Object.values(costMap).map(c => ({
            ...c,
            certifiedRate: c.count > 0 ? (c.certified / c.count * 100) : 0,
            onlineRate: c.count > 0 ? (c.online / c.count * 100) : 0,
            avgHealth: c.healthValues.length > 0 ? c.healthValues.reduce((s, v) => s + v, 0) / c.healthValues.length : 0
        })).sort((a, b) => (costOrder[a.tier] || 5) - (costOrder[b.tier] || 5))
    };

    return cacheStats(key, stats);
}

async function getContextWindowStatistics(options = {}) {
    const key = getCacheKey('getContextWindowStatistics', options);
    const cached = getCachedStats(key);
    if (cached) return cached;

    const models = await storage.getModels();
    const values = models.map(m => m.contextWindow).filter(v => v !== undefined && v !== null);

    const stats = {
        ...getBaseStatsMetadata('contextWindow'),
        count: values.length,
        total: models.length,
        min: values.length > 0 ? Math.min(...values) : 0,
        max: values.length > 0 ? Math.max(...values) : 0,
        average: values.length > 0 ? values.reduce((s, v) => s + v, 0) / values.length : 0,
        median: calculateMedian(values),
        stdDev: calculateStdDev(values),
        percentile95: calculatePercentile(values, 95)
    };

    return cacheStats(key, stats);
}

async function getLatencyStatistics(options = {}) {
    const key = getCacheKey('getLatencyStatistics', options);
    const cached = getCachedStats(key);
    if (cached) return cached;

    const models = await storage.getModels();
    const values = models.map(m => m.latencyMs).filter(v => v !== undefined && v !== null);

    const stats = {
        ...getBaseStatsMetadata('latency'),
        count: values.length,
        total: models.length,
        min: values.length > 0 ? Math.min(...values) : 0,
        max: values.length > 0 ? Math.max(...values) : 0,
        average: values.length > 0 ? values.reduce((s, v) => s + v, 0) / values.length : 0,
        median: calculateMedian(values),
        stdDev: calculateStdDev(values),
        percentile95: calculatePercentile(values, 95)
    };

    return cacheStats(key, stats);
}

async function getTokenStatistics(options = {}) {
    const key = getCacheKey('getTokenStatistics', options);
    const cached = getCachedStats(key);
    if (cached) return cached;

    const models = await storage.getModels();
    const inputValues = models.map(m => m.maxInputTokens).filter(v => v !== undefined && v !== null);
    const outputValues = models.map(m => m.maxOutputTokens).filter(v => v !== undefined && v !== null);

    const stats = {
        ...getBaseStatsMetadata('token'),
        input: {
            count: inputValues.length,
            min: inputValues.length > 0 ? Math.min(...inputValues) : 0,
            max: inputValues.length > 0 ? Math.max(...inputValues) : 0,
            average: inputValues.length > 0 ? inputValues.reduce((s, v) => s + v, 0) / inputValues.length : 0,
            median: calculateMedian(inputValues)
        },
        output: {
            count: outputValues.length,
            min: outputValues.length > 0 ? Math.min(...outputValues) : 0,
            max: outputValues.length > 0 ? Math.max(...outputValues) : 0,
            average: outputValues.length > 0 ? outputValues.reduce((s, v) => s + v, 0) / outputValues.length : 0,
            median: calculateMedian(outputValues)
        }
    };

    return cacheStats(key, stats);
}

async function getGraphStatistics(options = {}) {
    const key = getCacheKey('getGraphStatistics', options);
    const cached = getCachedStats(key);
    if (cached) return cached;

    const summary = await graph.getGraphSummary();
    const stats = summary.stats || {};

    const result = {
        ...getBaseStatsMetadata('graph'),
        totalNodes: stats.totalNodes || 0,
        totalEdges: stats.totalEdges || 0,
        averageDegree: stats.averageDegree || 0,
        maxInDegree: stats.maxInDegree || 0,
        maxOutDegree: stats.maxOutDegree || 0,
        totalProviders: stats.totalProviders || 0,
        totalFamilies: stats.totalFamilies || 0,
        totalCapabilities: stats.totalCapabilities || 0,
        circularDependencies: stats.circularDependencies || 0,
        orphanModels: stats.orphanModels || 0,
        rootModels: stats.rootModels || 0,
        leafModels: stats.leafModels || 0,
        connectedComponents: stats.connectedComponents || 0,
        hasCycle: (stats.circularDependencies || 0) > 0
    };

    return cacheStats(key, result);
}

async function getDiscoveryStatistics(options = {}) {
    const key = getCacheKey('getDiscoveryStatistics', options);
    const cached = getCachedStats(key);
    if (cached) return cached;

    const stats = await discovery.getDiscoveryStatistics();

    const result = {
        ...getBaseStatsMetadata('discovery'),
        totalModels: stats.totalModels,
        certificationRate: stats.certificationRate,
        availabilityRate: stats.availabilityRate,
        averageScore: stats.averageScore,
        providerDistribution: stats.providerDistribution,
        familyDistribution: stats.familyDistribution,
        costDistribution: stats.costDistribution
    };

    return cacheStats(key, result);
}

async function getRegistryStatistics(options = {}) {
    const key = getCacheKey('getRegistryStatistics', options);
    const cached = getCachedStats(key);
    if (cached) return cached;

    const stats = await storage.getRegistryStatistics();

    const result = {
        ...getBaseStatsMetadata('registry'),
        total: stats.total || 0,
        certified: stats.certified || 0,
        online: stats.online || 0,
        offline: stats.offline || 0,
        degraded: stats.degraded || 0,
        active: stats.active || 0,
        draft: stats.draft || 0,
        deprecated: stats.deprecated || 0,
        archived: stats.archived || 0,
        healthy: stats.healthy || 0,
        unhealthy: stats.unhealthy || 0,
        providers: stats.providers || 0,
        families: stats.families || 0,
        checksumValid: stats.checksumValid || false,
        lastBackup: stats.lastBackup || null,
        updatedAt: stats.updatedAt || null,
        providerDistribution: stats.providerDistribution || {},
        familyDistribution: stats.familyDistribution || {},
        costDistribution: stats.costDistribution || {},
        statusDistribution: stats.statusDistribution || {},
        runtimeDistribution: stats.runtimeDistribution || {},
        averageHealth: stats.averageHealth || 0,
        averageContextWindow: stats.averageContextWindow || 0,
        averageLatency: stats.averageLatency || 0
    };

    return cacheStats(key, result);
}

async function getDistributionStatistics(options = {}) {
    const key = getCacheKey('getDistributionStatistics', options);
    const cached = getCachedStats(key);
    if (cached) return cached;

    const models = await storage.getModels();

    const providerDist = {};
    const familyDist = {};
    const costDist = {};
    const statusDist = {};
    const runtimeDist = {};
    const capabilityDist = {};

    for (const m of models) {
        const provider = m.provider || 'unknown';
        providerDist[provider] = (providerDist[provider] || 0) + 1;

        const family = m.family || 'unknown';
        familyDist[family] = (familyDist[family] || 0) + 1;

        const cost = m.costProfile || 'unknown';
        costDist[cost] = (costDist[cost] || 0) + 1;

        const status = m.status || 'unknown';
        statusDist[status] = (statusDist[status] || 0) + 1;

        const runtime = m.runtimeStatus || 'unknown';
        runtimeDist[runtime] = (runtimeDist[runtime] || 0) + 1;

        const caps = getModelCapabilities(m);
        for (const cap of caps) {
            capabilityDist[cap] = (capabilityDist[cap] || 0) + 1;
        }
    }

    const stats = {
        ...getBaseStatsMetadata('distribution'),
        total: models.length,
        provider: {
            distribution: providerDist,
            unique: Object.keys(providerDist).length
        },
        family: {
            distribution: familyDist,
            unique: Object.keys(familyDist).length
        },
        cost: {
            distribution: costDist,
            unique: Object.keys(costDist).length
        },
        status: {
            distribution: statusDist,
            unique: Object.keys(statusDist).length
        },
        runtime: {
            distribution: runtimeDist,
            unique: Object.keys(runtimeDist).length
        },
        capability: {
            distribution: capabilityDist,
            unique: Object.keys(capabilityDist).length
        }
    };

    return cacheStats(key, stats);
}

async function getAggregateStatistics(options = {}) {
    const key = getCacheKey('getAggregateStatistics', options);
    const cached = getCachedStats(key);
    if (cached) return cached;

    const models = await storage.getModels();
    const total = models.length;

    const healthValues = models.map(m => m.health).filter(v => v !== undefined && v !== null);
    const contextValues = models.map(m => m.contextWindow).filter(v => v !== undefined && v !== null);
    const latencyValues = models.map(m => m.latencyMs).filter(v => v !== undefined && v !== null);
    const scoreValues = models.map(m => calculateModelScore(m));

    const certified = models.filter(m => m.certified).length;
    const online = models.filter(m => m.runtimeStatus === 'online').length;

    const stats = {
        ...getBaseStatsMetadata('aggregate'),
        total,
        certified,
        online,
        health: {
            average: healthValues.length > 0 ? healthValues.reduce((s, v) => s + v, 0) / healthValues.length : 0,
            median: calculateMedian(healthValues),
            min: healthValues.length > 0 ? Math.min(...healthValues) : 0,
            max: healthValues.length > 0 ? Math.max(...healthValues) : 0
        },
        contextWindow: {
            average: contextValues.length > 0 ? contextValues.reduce((s, v) => s + v, 0) / contextValues.length : 0,
            median: calculateMedian(contextValues),
            min: contextValues.length > 0 ? Math.min(...contextValues) : 0,
            max: contextValues.length > 0 ? Math.max(...contextValues) : 0
        },
        latency: {
            average: latencyValues.length > 0 ? latencyValues.reduce((s, v) => s + v, 0) / latencyValues.length : 0,
            median: calculateMedian(latencyValues),
            min: latencyValues.length > 0 ? Math.min(...latencyValues) : 0,
            max: latencyValues.length > 0 ? Math.max(...latencyValues) : 0
        },
        score: {
            average: scoreValues.length > 0 ? scoreValues.reduce((s, v) => s + v, 0) / scoreValues.length : 0,
            median: calculateMedian(scoreValues),
            min: scoreValues.length > 0 ? Math.min(...scoreValues) : 0,
            max: scoreValues.length > 0 ? Math.max(...scoreValues) : 0
        }
    };

    return cacheStats(key, stats);
}

async function getTrendStatistics(options = {}) {
    const key = getCacheKey('getTrendStatistics', options);
    const cached = getCachedStats(key);
    if (cached) return cached;

    const models = await storage.getModels();

    const byCreationDate = {};
    const byStatus = {};

    for (const m of models) {
        if (m.createdAt) {
            const date = new Date(m.createdAt).toISOString().split('T')[0];
            if (!byCreationDate[date]) byCreationDate[date] = 0;
            byCreationDate[date]++;
        }
        if (m.status) {
            if (!byStatus[m.status]) byStatus[m.status] = 0;
            byStatus[m.status]++;
        }
    }

    const dates = Object.keys(byCreationDate).sort();
    const creationTrend = dates.map(date => ({
        date,
        count: byCreationDate[date]
    }));

    const stats = {
        ...getBaseStatsMetadata('trend'),
        total: models.length,
        creationTrend,
        statusDistribution: byStatus,
        latestCreated: dates.length > 0 ? dates[dates.length - 1] : null,
        earliestCreated: dates.length > 0 ? dates[0] : null
    };

    return cacheStats(key, stats);
}

async function getTopModels(count = 10, criteria = 'score') {
    const key = getCacheKey('getTopModels', { count, criteria });
    const cached = getCachedStats(key);
    if (cached) return cached;

    const models = await storage.getModels();
    const scored = models.map(m => ({
        ...m,
        score: calculateModelScore(m)
    }));

    scored.sort((a, b) => b.score - a.score);
    const top = scored.slice(0, count);

    const stats = {
        ...getBaseStatsMetadata('topModels'),
        criteria,
        count: top.length,
        models: top.map(m => ({
            id: m.id,
            name: m.name,
            provider: m.provider,
            family: m.family,
            score: m.score,
            certified: m.certified,
            health: m.health,
            runtimeStatus: m.runtimeStatus
        }))
    };

    return cacheStats(key, stats);
}

async function getBottomModels(count = 10, criteria = 'score') {
    const key = getCacheKey('getBottomModels', { count, criteria });
    const cached = getCachedStats(key);
    if (cached) return cached;

    const models = await storage.getModels();
    const scored = models.map(m => ({
        ...m,
        score: calculateModelScore(m)
    }));

    scored.sort((a, b) => a.score - b.score);
    const bottom = scored.slice(0, count);

    const stats = {
        ...getBaseStatsMetadata('bottomModels'),
        criteria,
        count: bottom.length,
        models: bottom.map(m => ({
            id: m.id,
            name: m.name,
            provider: m.provider,
            family: m.family,
            score: m.score,
            certified: m.certified,
            health: m.health,
            runtimeStatus: m.runtimeStatus
        }))
    };

    return cacheStats(key, stats);
}

async function getOutlierStatistics(options = {}) {
    const key = getCacheKey('getOutlierStatistics', options);
    const cached = getCachedStats(key);
    if (cached) return cached;

    const models = await storage.getModels();
    const threshold = options.threshold || 1.5;

    const healthValues = models.map(m => m.health).filter(v => v !== undefined && v !== null);
    const contextValues = models.map(m => m.contextWindow).filter(v => v !== undefined && v !== null);
    const latencyValues = models.map(m => m.latencyMs).filter(v => v !== undefined && v !== null);

    const healthOutliers = calculateOutliers(healthValues, threshold);
    const contextOutliers = calculateOutliers(contextValues, threshold);
    const latencyOutliers = calculateOutliers(latencyValues, threshold);

    const outlierModels = models.filter(m => {
        const isHealthOutlier = m.health !== undefined && healthOutliers.includes(m.health);
        const isContextOutlier = m.contextWindow !== undefined && contextOutliers.includes(m.contextWindow);
        const isLatencyOutlier = m.latencyMs !== undefined && latencyOutliers.includes(m.latencyMs);
        return isHealthOutlier || isContextOutlier || isLatencyOutlier;
    });

    const stats = {
        ...getBaseStatsMetadata('outlier'),
        threshold,
        totalModels: models.length,
        outlierCount: outlierModels.length,
        healthOutliers: {
            count: healthOutliers.length,
            values: healthOutliers.slice(0, 20)
        },
        contextWindowOutliers: {
            count: contextOutliers.length,
            values: contextOutliers.slice(0, 20)
        },
        latencyOutliers: {
            count: latencyOutliers.length,
            values: latencyOutliers.slice(0, 20)
        },
        outlierModels: outlierModels.slice(0, 20).map(m => ({
            id: m.id,
            name: m.name,
            provider: m.provider,
            health: m.health,
            contextWindow: m.contextWindow,
            latencyMs: m.latencyMs
        }))
    };

    return cacheStats(key, stats);
}

async function getStatisticsSnapshot(options = {}) {
    const key = getCacheKey('getStatisticsSnapshot', options);
    const cached = getCachedStats(key);
    if (cached) return cached;

    const [
        stats,
        summary,
        providerStats,
        familyStats,
        healthStats,
        runtimeStats,
        costStats,
        graphStats,
        discoveryStats
    ] = await Promise.all([
        getStatistics(),
        getStatisticsSummary(),
        getProviderStatistics(),
        getFamilyStatistics(),
        getHealthStatistics(),
        getRuntimeStatistics(),
        getCostStatistics(),
        getGraphStatistics(),
        getDiscoveryStatistics()
    ]);

    const snapshot = {
        ...getBaseStatsMetadata('snapshot'),
        capturedAt: new Date().toISOString(),
        statistics: stats,
        summary,
        providers: providerStats,
        families: familyStats,
        health: healthStats,
        runtime: runtimeStats,
        cost: costStats,
        graph: graphStats,
        discovery: discoveryStats
    };

    return cacheStats(key, snapshot);
}

async function compareStatisticsSnapshots(snapshot1, snapshot2) {
    const stats = {
        timestamp: new Date().toISOString(),
        scope: 'comparison',
        generatedBy: 'secretIntelligenceModelRegistryEngine',
        comparisons: {
            totalModels: {
                before: snapshot1.statistics?.summary?.total || 0,
                after: snapshot2.statistics?.summary?.total || 0,
                change: (snapshot2.statistics?.summary?.total || 0) - (snapshot1.statistics?.summary?.total || 0)
            },
            certified: {
                before: snapshot1.statistics?.summary?.certified || 0,
                after: snapshot2.statistics?.summary?.certified || 0,
                change: (snapshot2.statistics?.summary?.certified || 0) - (snapshot1.statistics?.summary?.certified || 0)
            },
            certifiedRate: {
                before: snapshot1.statistics?.summary?.certifiedRate || 0,
                after: snapshot2.statistics?.summary?.certifiedRate || 0,
                change: (snapshot2.statistics?.summary?.certifiedRate || 0) - (snapshot1.statistics?.summary?.certifiedRate || 0)
            },
            online: {
                before: snapshot1.statistics?.summary?.online || 0,
                after: snapshot2.statistics?.summary?.online || 0,
                change: (snapshot2.statistics?.summary?.online || 0) - (snapshot1.statistics?.summary?.online || 0)
            },
            averageHealth: {
                before: snapshot1.statistics?.health?.average || 0,
                after: snapshot2.statistics?.health?.average || 0,
                change: (snapshot2.statistics?.health?.average || 0) - (snapshot1.statistics?.health?.average || 0)
            },
            averageScore: {
                before: snapshot1.statistics?.scores?.average || 0,
                after: snapshot2.statistics?.scores?.average || 0,
                change: (snapshot2.statistics?.scores?.average || 0) - (snapshot1.statistics?.scores?.average || 0)
            }
        },
        snapshot1Timestamp: snapshot1.timestamp,
        snapshot2Timestamp: snapshot2.timestamp
    };

    return deepClone(stats);
}

module.exports = {
    getStatistics,
    getStatisticsSummary,
    getProviderStatistics,
    getFamilyStatistics,
    getCapabilityStatistics,
    getCertificationStatistics,
    getRuntimeStatistics,
    getHealthStatistics,
    getCostStatistics,
    getContextWindowStatistics,
    getLatencyStatistics,
    getTokenStatistics,
    getGraphStatistics,
    getDiscoveryStatistics,
    getRegistryStatistics,
    getDistributionStatistics,
    getAggregateStatistics,
    getTrendStatistics,
    getTopModels,
    getBottomModels,
    getOutlierStatistics,
    getStatisticsSnapshot,
    compareStatisticsSnapshots,
    clearStatisticsCache
};