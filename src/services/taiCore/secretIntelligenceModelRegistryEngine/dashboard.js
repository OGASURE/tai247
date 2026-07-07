/**
 * Secret Intelligence Model Registry Engine - Dashboard
 * W32 - Model Registry Engine - PRODUCTION FINAL
 */

const storage = require('./storage');
const registry = require('./registry');
const certification = require('./certification');
const search = require('./search');
const graph = require('./graph');
const discovery = require('./discovery');
const {
    deepClone,
    calculateModelScore,
    getModelCapabilities
} = require('./helpers');

let dashboardCache = null;
let dashboardCacheTimestamp = null;
const CACHE_TTL = 30000;

function isCacheValid() {
    return dashboardCache !== null && 
           dashboardCacheTimestamp !== null &&
           (Date.now() - dashboardCacheTimestamp) < CACHE_TTL;
}

async function generateDashboard(options = {}) {
    if (isCacheValid() && !options.forceRefresh) {
        return deepClone(dashboardCache);
    }

    const [models, manifestRaw, certSummary, graphSummary, discoverySummary, searchStats] = await Promise.all([
        storage.getModels(),
        registry.getRegistryManifest(),
        certification.getCertificationSummary(),
        graph.getGraphSummary(),
        discovery.getDiscoverySummary(),
        search.getSearchStatistics()
    ]);

    const manifest = manifestRaw || {};

    const total = models.length;
    const online = models.filter(m => m.runtimeStatus === 'online').length;
    const offline = models.filter(m => m.runtimeStatus === 'offline').length;
    const degraded = models.filter(m => m.runtimeStatus === 'degraded').length;
    const maintenance = models.filter(m => m.runtimeStatus === 'maintenance').length;
    const unknown = models.filter(m => m.runtimeStatus === 'unknown').length;

    const certified = models.filter(m => m.certified).length;
    const active = models.filter(m => m.status === 'active').length;
    const draft = models.filter(m => m.status === 'draft').length;
    const deprecated = models.filter(m => m.status === 'deprecated').length;
    const archived = models.filter(m => m.status === 'archived').length;

    const healthy = models.filter(m => m.health >= 70).length;
    const unhealthy = models.filter(m => m.health < 70 && m.health > 0).length;
    const noHealth = models.filter(m => m.health === undefined || m.health === null).length;

    const avgHealth = total > 0 ? models.reduce((sum, m) => sum + (m.health || 0), 0) / total : 0;
    const avgScore = total > 0 ? models.reduce((sum, m) => sum + calculateModelScore(m), 0) / total : 0;

    const providers = new Set(models.map(m => m.provider).filter(Boolean));
    const families = new Set(models.map(m => m.family).filter(Boolean));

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

    const statusDistribution = {
        active,
        draft,
        deprecated,
        archived
    };

    const runtimeDistribution = {
        online,
        offline,
        degraded,
        maintenance,
        unknown
    };

    const capabilityCounts = {};
    for (const m of models) {
        const caps = getModelCapabilities(m);
        for (const cap of caps) {
            if (!capabilityCounts[cap]) capabilityCounts[cap] = 0;
            capabilityCounts[cap]++;
        }
    }

    const topCapabilities = Object.entries(capabilityCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([capability, count]) => ({ capability, count }));

    const recentModels = [...models]
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 10)
        .map(m => ({
            id: m.id,
            name: m.name,
            provider: m.provider,
            family: m.family,
            status: m.status,
            runtimeStatus: m.runtimeStatus,
            certified: m.certified,
            health: m.health,
            createdAt: m.createdAt
        }));

    const recentUpdates = [...models]
        .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
        .slice(0, 10)
        .map(m => ({
            id: m.id,
            name: m.name,
            provider: m.provider,
            updatedAt: m.updatedAt
        }));

    const dashboard = {
        timestamp: new Date().toISOString(),
        summary: {
            totalModels: total,
            online,
            offline,
            degraded,
            maintenance,
            unknown,
            certified,
            active,
            draft,
            deprecated,
            archived,
            healthy,
            unhealthy,
            noHealth,
            avgHealth,
            avgScore,
            providers: providers.size,
            families: families.size,
            capabilities: Object.keys(capabilityCounts).length
        },
        distribution: {
            status: statusDistribution,
            runtime: runtimeDistribution,
            cost: costDistribution,
            health: {
                healthy,
                unhealthy,
                noHealth
            }
        },
        providers: providerDistribution,
        families: familyDistribution,
        topCapabilities,
        certification: certSummary,
        graph: graphSummary,
        discovery: discoverySummary,
        search: searchStats,
        manifest: {
            version: manifest.version || 'unknown',
            schemaVersion: manifest.schemaVersion || 'unknown',
            registryVersion: manifest.registryVersion || 'unknown',
            migrationVersion: manifest.migrationVersion || 'unknown',
            updatedAt: manifest.updatedAt || null,
            lastBackup: manifest.lastBackup || null,
            totalBackups: manifest.totalBackups || 0,
            checksum: manifest.checksum || null
        },
        recent: {
            created: recentModels,
            updated: recentUpdates
        },
        health: {
            overall: total > 0 ? (healthy / total * 100).toFixed(2) : 0,
            certifiedHealth: certified > 0 ? 
                (models.filter(m => m.certified && m.health >= 70).length / certified * 100).toFixed(2) : 0,
            onlineHealth: online > 0 ?
                (models.filter(m => m.runtimeStatus === 'online' && m.health >= 70).length / online * 100).toFixed(2) : 0
        }
    };

    dashboardCache = dashboard;
    dashboardCacheTimestamp = Date.now();

    return deepClone(dashboard);
}

async function getDashboardSummary() {
    const dashboard = await generateDashboard();
    return {
        timestamp: dashboard.timestamp,
        summary: dashboard.summary,
        health: dashboard.health,
        manifest: dashboard.manifest
    };
}

async function getModelOverview() {
    const models = await storage.getModels();
    const total = models.length;

    const byStatus = {};
    const byRuntime = {};
    const byProvider = {};
    const byFamily = {};
    const byCost = {};

    for (const m of models) {
        const status = m.status || 'unknown';
        if (!byStatus[status]) byStatus[status] = 0;
        byStatus[status]++;

        const runtime = m.runtimeStatus || 'unknown';
        if (!byRuntime[runtime]) byRuntime[runtime] = 0;
        byRuntime[runtime]++;

        const provider = m.provider || 'unknown';
        if (!byProvider[provider]) byProvider[provider] = 0;
        byProvider[provider]++;

        const family = m.family || 'unknown';
        if (!byFamily[family]) byFamily[family] = 0;
        byFamily[family]++;

        const cost = m.costProfile || 'unknown';
        if (!byCost[cost]) byCost[cost] = 0;
        byCost[cost]++;
    }

    const certified = models.filter(m => m.certified).length;
    const healthy = models.filter(m => m.health >= 70).length;

    return {
        timestamp: new Date().toISOString(),
        total,
        certified,
        healthy,
        byStatus,
        byRuntime,
        byProvider,
        byFamily,
        byCost
    };
}

async function getProviderOverview() {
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
                totalHealth: 0,
                models: []
            };
        }
        providerMap[provider].count++;
        if (m.certified) providerMap[provider].certified++;
        if (m.runtimeStatus === 'online') providerMap[provider].online++;
        if (m.health !== undefined) providerMap[provider].totalHealth += m.health;
        providerMap[provider].models.push(m.id);
    }

    const result = Object.values(providerMap).map(p => ({
        ...p,
        avgHealth: p.count > 0 ? p.totalHealth / p.count : 0
    }));

    result.sort((a, b) => b.count - a.count);

    return {
        timestamp: new Date().toISOString(),
        totalProviders: result.length,
        providers: result
    };
}

async function getFamilyOverview() {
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
                totalHealth: 0,
                models: []
            };
        }
        familyMap[family].count++;
        if (m.certified) familyMap[family].certified++;
        if (m.runtimeStatus === 'online') familyMap[family].online++;
        if (m.health !== undefined) familyMap[family].totalHealth += m.health;
        familyMap[family].models.push(m.id);
    }

    const result = Object.values(familyMap).map(f => ({
        ...f,
        avgHealth: f.count > 0 ? f.totalHealth / f.count : 0
    }));

    result.sort((a, b) => b.count - a.count);

    return {
        timestamp: new Date().toISOString(),
        totalFamilies: result.length,
        families: result
    };
}

async function getCapabilityOverview() {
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
                    totalHealth: 0,
                    models: []
                };
            }
            capabilityMap[cap].count++;
            if (m.certified) capabilityMap[cap].certified++;
            if (m.runtimeStatus === 'online') capabilityMap[cap].online++;
            if (m.health !== undefined) capabilityMap[cap].totalHealth += m.health;
            capabilityMap[cap].models.push(m.id);
        }
    }

    const result = Object.values(capabilityMap).map(c => ({
        ...c,
        avgHealth: c.count > 0 ? c.totalHealth / c.count : 0
    }));

    result.sort((a, b) => b.count - a.count);

    return {
        timestamp: new Date().toISOString(),
        totalCapabilities: result.length,
        capabilities: result
    };
}

async function getCertificationOverview() {
    const summary = await certification.getCertificationSummary();
    const stats = await certification.getCertificationStatistics();

    return {
        timestamp: new Date().toISOString(),
        summary,
        stats
    };
}

async function getHealthOverview() {
    const models = await storage.getModels();
    const total = models.length;

    const healthy = models.filter(m => m.health >= 70).length;
    const unhealthy = models.filter(m => m.health < 70 && m.health > 0).length;
    const noHealth = models.filter(m => m.health === undefined || m.health === null).length;

    const avgHealth = total > 0 ? models.reduce((sum, m) => sum + (m.health || 0), 0) / total : 0;

    const distribution = {
        excellent: models.filter(m => m.health >= 90).length,
        good: models.filter(m => m.health >= 70 && m.health < 90).length,
        fair: models.filter(m => m.health >= 50 && m.health < 70).length,
        poor: models.filter(m => m.health >= 30 && m.health < 50).length,
        critical: models.filter(m => m.health > 0 && m.health < 30).length,
        unknown: models.filter(m => m.health === undefined || m.health === null).length
    };

    const byProvider = {};
    for (const m of models) {
        const provider = m.provider || 'unknown';
        if (!byProvider[provider]) {
            byProvider[provider] = {
                provider,
                count: 0,
                totalHealth: 0,
                healthy: 0,
                unhealthy: 0
            };
        }
        byProvider[provider].count++;
        byProvider[provider].totalHealth += (m.health || 0);
        if (m.health >= 70) byProvider[provider].healthy++;
        else if (m.health > 0) byProvider[provider].unhealthy++;
    }

    const providerHealth = Object.values(byProvider).map(p => ({
        ...p,
        avgHealth: p.count > 0 ? p.totalHealth / p.count : 0
    }));

    providerHealth.sort((a, b) => b.avgHealth - a.avgHealth);

    return {
        timestamp: new Date().toISOString(),
        summary: {
            total,
            healthy,
            unhealthy,
            noHealth,
            avgHealth
        },
        distribution,
        providerHealth: providerHealth.slice(0, 10)
    };
}

async function getRuntimeOverview() {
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
            byProvider[provider] = {
                provider,
                total: 0,
                online: 0,
                offline: 0,
                degraded: 0
            };
        }
        byProvider[provider].total++;
        if (m.runtimeStatus === 'online') byProvider[provider].online++;
        else if (m.runtimeStatus === 'offline') byProvider[provider].offline++;
        else if (m.runtimeStatus === 'degraded') byProvider[provider].degraded++;
    }

    const providerRuntime = Object.values(byProvider).map(p => ({
        ...p,
        onlineRate: p.total > 0 ? (p.online / p.total * 100) : 0
    }));

    providerRuntime.sort((a, b) => b.onlineRate - a.onlineRate);

    return {
        timestamp: new Date().toISOString(),
        summary: {
            total,
            online,
            offline,
            degraded,
            maintenance,
            unknown,
            availabilityRate: total > 0 ? (online / total * 100) : 0
        },
        byProvider: providerRuntime.slice(0, 10)
    };
}

async function getCostOverview() {
    const models = await storage.getModels();
    const costMap = {};

    for (const m of models) {
        const cost = m.costProfile || 'unknown';
        if (!costMap[cost]) {
            costMap[cost] = {
                tier: cost,
                count: 0,
                certified: 0,
                online: 0,
                totalHealth: 0,
                models: []
            };
        }
        costMap[cost].count++;
        if (m.certified) costMap[cost].certified++;
        if (m.runtimeStatus === 'online') costMap[cost].online++;
        if (m.health !== undefined) costMap[cost].totalHealth += m.health;
        costMap[cost].models.push(m.id);
    }

    const result = Object.values(costMap).map(c => ({
        ...c,
        avgHealth: c.count > 0 ? c.totalHealth / c.count : 0
    }));

    const costOrder = { free: 0, low: 1, medium: 2, high: 3, premium: 4 };
    result.sort((a, b) => (costOrder[a.tier] || 5) - (costOrder[b.tier] || 5));

    return {
        timestamp: new Date().toISOString(),
        total: models.length,
        distribution: result
    };
}

async function getGraphOverview() {
    const summary = await graph.getGraphSummary();
    const stats = summary.stats || {};

    return {
        timestamp: new Date().toISOString(),
        stats,
        circularDependencies: summary.circularDependencies || [],
        components: summary.components || [],
        nodes: summary.nodes || []
    };
}

async function getDiscoveryOverview() {
    const summary = await discovery.getDiscoverySummary();
    const stats = await discovery.getDiscoveryStatistics();

    return {
        timestamp: new Date().toISOString(),
        summary,
        stats
    };
}

async function getSearchOverview() {
    const stats = await search.getSearchStatistics();

    return {
        timestamp: new Date().toISOString(),
        stats
    };
}

async function getRecentActivity(limit = 20) {
    const models = await storage.getModels();
    const activities = [];

    for (const m of models) {
        if (m.createdAt) {
            activities.push({
                type: 'created',
                modelId: m.id,
                modelName: m.name,
                provider: m.provider,
                timestamp: m.createdAt
            });
        }
        if (m.updatedAt) {
            activities.push({
                type: 'updated',
                modelId: m.id,
                modelName: m.name,
                provider: m.provider,
                timestamp: m.updatedAt
            });
        }
        if (m.certifiedAt) {
            activities.push({
                type: 'certified',
                modelId: m.id,
                modelName: m.name,
                provider: m.provider,
                timestamp: m.certifiedAt
            });
        }
    }

    activities.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    return {
        timestamp: new Date().toISOString(),
        activities: activities.slice(0, limit)
    };
}

async function getDashboardMetrics() {
    const dashboard = await generateDashboard();
    const models = await storage.getModels();

    const totalHealth = models.reduce((sum, m) => sum + (m.health || 0), 0);
    const avgHealth = models.length > 0 ? totalHealth / models.length : 0;

    const totalScore = models.reduce((sum, m) => sum + calculateModelScore(m), 0);
    const avgScore = models.length > 0 ? totalScore / models.length : 0;

    const certifiedCount = models.filter(m => m.certified).length;
    const onlineCount = models.filter(m => m.runtimeStatus === 'online').length;

    return {
        timestamp: new Date().toISOString(),
        metrics: {
            totalModels: models.length,
            avgHealth,
            avgScore,
            certifiedCount,
            certifiedRate: models.length > 0 ? (certifiedCount / models.length * 100) : 0,
            onlineCount,
            onlineRate: models.length > 0 ? (onlineCount / models.length * 100) : 0,
            providers: dashboard.summary.providers,
            families: dashboard.summary.families,
            capabilities: dashboard.summary.capabilities,
            backupCount: dashboard.manifest.totalBackups || 0
        }
    };
}

async function getDashboardAlerts() {
    const models = await storage.getModels();
    const alerts = [];

    const criticalHealth = models.filter(m => m.health > 0 && m.health < 30);
    for (const m of criticalHealth) {
        alerts.push({
            severity: 'critical',
            type: 'health',
            message: `Model "${m.name}" has critically low health: ${m.health}`,
            modelId: m.id,
            timestamp: new Date().toISOString()
        });
    }

    const offlineModels = models.filter(m => m.runtimeStatus === 'offline' && m.status === 'active');
    for (const m of offlineModels) {
        alerts.push({
            severity: 'warning',
            type: 'runtime',
            message: `Active model "${m.name}" is offline`,
            modelId: m.id,
            timestamp: new Date().toISOString()
        });
    }

    const uncertifiedActive = models.filter(m => m.status === 'active' && !m.certified);
    for (const m of uncertifiedActive) {
        alerts.push({
            severity: 'info',
            type: 'certification',
            message: `Active model "${m.name}" is not certified`,
            modelId: m.id,
            timestamp: new Date().toISOString()
        });
    }

    const graphSummary = await graph.getGraphSummary();
    if (graphSummary.circularDependencies && graphSummary.circularDependencies.length > 0) {
        alerts.push({
            severity: 'warning',
            type: 'graph',
            message: `Found ${graphSummary.circularDependencies.length} circular dependencies in model graph`,
            details: graphSummary.circularDependencies,
            timestamp: new Date().toISOString()
        });
    }

    const expired = await certification.getExpiredCertifications({ limit: 10 });
    for (const m of expired) {
        alerts.push({
            severity: 'warning',
            type: 'certification',
            message: `Model "${m.name}" has expired certification`,
            modelId: m.id,
            timestamp: new Date().toISOString()
        });
    }

    alerts.sort((a, b) => {
        const severityOrder = { critical: 0, warning: 1, info: 2 };
        return severityOrder[a.severity] - severityOrder[b.severity];
    });

    return {
        timestamp: new Date().toISOString(),
        totalAlerts: alerts.length,
        alerts: alerts.slice(0, 20)
    };
}

async function getDashboardWidgets() {
    const [metrics, alerts, recent] = await Promise.all([
        getDashboardMetrics(),
        getDashboardAlerts(),
        getRecentActivity(10)
    ]);

    return {
        timestamp: new Date().toISOString(),
        widgets: {
            metrics: {
                title: 'Registry Metrics',
                data: metrics.metrics
            },
            alerts: {
                title: 'Active Alerts',
                data: {
                    total: alerts.totalAlerts,
                    critical: alerts.alerts.filter(a => a.severity === 'critical').length,
                    warning: alerts.alerts.filter(a => a.severity === 'warning').length,
                    info: alerts.alerts.filter(a => a.severity === 'info').length
                }
            },
            recent: {
                title: 'Recent Activity',
                data: recent.activities
            },
            health: {
                title: 'Model Health',
                data: await getHealthOverview()
            },
            certification: {
                title: 'Certification Status',
                data: await getCertificationOverview()
            }
        }
    };
}

async function refreshDashboard() {
    dashboardCache = null;
    dashboardCacheTimestamp = null;
    return await generateDashboard({ forceRefresh: true });
}

function clearDashboardCache() {
    dashboardCache = null;
    dashboardCacheTimestamp = null;
    return { cleared: true, timestamp: new Date().toISOString() };
}

module.exports = {
    generateDashboard,
    getDashboardSummary,
    getModelOverview,
    getProviderOverview,
    getFamilyOverview,
    getCapabilityOverview,
    getCertificationOverview,
    getHealthOverview,
    getRuntimeOverview,
    getCostOverview,
    getGraphOverview,
    getDiscoveryOverview,
    getSearchOverview,
    getRecentActivity,
    getDashboardMetrics,
    getDashboardAlerts,
    getDashboardWidgets,
    refreshDashboard,
    clearDashboardCache
};