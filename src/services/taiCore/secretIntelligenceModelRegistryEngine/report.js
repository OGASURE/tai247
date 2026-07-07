/**
 * Secret Intelligence Model Registry Engine - Report
 * W32 - Model Registry Engine - PRODUCTION FINAL
 */

const storage = require('./storage');
const registry = require('./registry');
const certification = require('./certification');
const graph = require('./graph');
const discovery = require('./discovery');
const dashboard = require('./dashboard');
const search = require('./search');
const {
    deepClone,
    generateChecksum
} = require('./helpers');
const { REGISTRY_CONFIG } = require('./constants');

let reportCache = new Map();
const CACHE_TTL = 60000;
const MAX_CACHE_SIZE = 50;

const REPORT_TYPES = {
    FULL: 'full',
    SUMMARY: 'summary',
    HEALTH: 'health',
    CAPABILITY: 'capability',
    PROVIDER: 'provider',
    FAMILY: 'family',
    CERTIFICATION: 'certification',
    GRAPH: 'graph',
    DISCOVERY: 'discovery',
    RUNTIME: 'runtime',
    COST: 'cost',
    INVENTORY: 'inventory',
    COMPLIANCE: 'compliance',
    AUDIT: 'audit',
    EXECUTIVE: 'executive',
    TECHNICAL: 'technical',
    JSON: 'json'
};

function cleanExpiredCache() {
    const now = Date.now();
    for (const [key, value] of reportCache) {
        if ((now - value.timestamp) > CACHE_TTL) {
            reportCache.delete(key);
        }
    }
}

function trimCache() {
    if (reportCache.size > MAX_CACHE_SIZE) {
        const entries = Array.from(reportCache.entries());
        entries.sort((a, b) => a[1].timestamp - b[1].timestamp);
        const toDelete = entries.slice(0, entries.length - MAX_CACHE_SIZE);
        for (const [key] of toDelete) {
            reportCache.delete(key);
        }
    }
}

function getCacheKey(reportType, options) {
    return `${reportType}:${JSON.stringify(options)}`;
}

function cacheReport(key, report) {
    reportCache.set(key, { report: deepClone(report), timestamp: Date.now() });
    trimCache();
    return report;
}

function getCachedReport(key) {
    cleanExpiredCache();
    const cached = reportCache.get(key);
    if (cached && (Date.now() - cached.timestamp) < CACHE_TTL) {
        return cached.report;
    }
    return null;
}

function clearReportCache() {
    reportCache.clear();
    return { cleared: true, timestamp: new Date().toISOString() };
}

function getRegistryVersion() {
    return REGISTRY_CONFIG.registryVersion || '1.0.0';
}

function getBaseReportMetadata(reportType) {
    return {
        timestamp: new Date().toISOString(),
        reportType: reportType,
        generatedBy: 'secretIntelligenceModelRegistryEngine',
        registryVersion: getRegistryVersion(),
        reportId: generateChecksum(`${reportType}:${Date.now()}:${Math.random()}`).substring(0, 16)
    };
}

async function generateReport(options = {}) {
    const reportType = options.reportType || REPORT_TYPES.FULL;
    const key = getCacheKey(reportType, options);
    const cached = getCachedReport(key);
    if (cached) return cached;

    const [
        manifest,
        health,
        summary,
        certSummary,
        certStats,
        graphSummary,
        discoverySummary,
        discoveryStats,
        dashboardData,
        registryStats
    ] = await Promise.all([
        registry.getRegistryManifest(),
        registry.getRegistryHealth(),
        dashboard.getDashboardSummary(),
        certification.getCertificationSummary(),
        certification.getCertificationStatistics(),
        graph.getGraphSummary(),
        discovery.getDiscoverySummary(),
        discovery.getDiscoveryStatistics(),
        dashboard.generateDashboard(),
        storage.getRegistryStatistics()
    ]);

    const report = {
        ...getBaseReportMetadata(reportType),
        manifest,
        health,
        summary,
        certification: {
            summary: certSummary,
            statistics: certStats
        },
        graph: graphSummary,
        discovery: {
            summary: discoverySummary,
            statistics: discoveryStats
        },
        dashboard: dashboardData,
        registry: registryStats,
        options: options
    };

    return cacheReport(key, report);
}

async function generateSummaryReport(options = {}) {
    const key = getCacheKey(REPORT_TYPES.SUMMARY, options);
    const cached = getCachedReport(key);
    if (cached) return cached;

    const [manifest, dashboardSummary, discoverySummary, certSummary] = await Promise.all([
        registry.getRegistryManifest(),
        dashboard.getDashboardSummary(),
        discovery.getDiscoverySummary(),
        certification.getCertificationSummary()
    ]);

    const report = {
        ...getBaseReportMetadata(REPORT_TYPES.SUMMARY),
        manifest: {
            version: manifest.version,
            schemaVersion: manifest.schemaVersion,
            registryVersion: manifest.registryVersion,
            migrationVersion: manifest.migrationVersion,
            updatedAt: manifest.updatedAt,
            totalModels: manifest.totalModels,
            totalBackups: manifest.totalBackups
        },
        summary: dashboardSummary.summary,
        health: dashboardSummary.health,
        certification: {
            total: certSummary.totalModels,
            certified: certSummary.certifiedCount,
            rate: certSummary.certificationRate
        },
        discovery: {
            totalModels: discoverySummary.totalModels,
            certifiedCount: discoverySummary.certifiedCount,
            availableCount: discoverySummary.availableCount,
            healthyCount: discoverySummary.healthyCount
        }
    };

    return cacheReport(key, report);
}

async function generateHealthReport(options = {}) {
    const key = getCacheKey(REPORT_TYPES.HEALTH, options);
    const cached = getCachedReport(key);
    if (cached) return cached;

    const [healthOverview, registryHealth] = await Promise.all([
        dashboard.getHealthOverview(),
        registry.getRegistryHealth()
    ]);

    const report = {
        ...getBaseReportMetadata(REPORT_TYPES.HEALTH),
        registryHealth: registryHealth,
        modelHealth: healthOverview,
        timestamp: new Date().toISOString()
    };

    return cacheReport(key, report);
}

async function generateCapabilityReport(options = {}) {
    const key = getCacheKey(REPORT_TYPES.CAPABILITY, options);
    const cached = getCachedReport(key);
    if (cached) return cached;

    const capabilityOverview = await dashboard.getCapabilityOverview();

    const report = {
        ...getBaseReportMetadata(REPORT_TYPES.CAPABILITY),
        capabilities: capabilityOverview,
        timestamp: new Date().toISOString()
    };

    return cacheReport(key, report);
}

async function generateProviderReport(options = {}) {
    const key = getCacheKey(REPORT_TYPES.PROVIDER, options);
    const cached = getCachedReport(key);
    if (cached) return cached;

    const providerOverview = await dashboard.getProviderOverview();

    const report = {
        ...getBaseReportMetadata(REPORT_TYPES.PROVIDER),
        providers: providerOverview,
        timestamp: new Date().toISOString()
    };

    return cacheReport(key, report);
}

async function generateFamilyReport(options = {}) {
    const key = getCacheKey(REPORT_TYPES.FAMILY, options);
    const cached = getCachedReport(key);
    if (cached) return cached;

    const familyOverview = await dashboard.getFamilyOverview();

    const report = {
        ...getBaseReportMetadata(REPORT_TYPES.FAMILY),
        families: familyOverview,
        timestamp: new Date().toISOString()
    };

    return cacheReport(key, report);
}

async function generateCertificationReport(options = {}) {
    const key = getCacheKey(REPORT_TYPES.CERTIFICATION, options);
    const cached = getCachedReport(key);
    if (cached) return cached;

    const [summary, stats, certifiedModels] = await Promise.all([
        certification.getCertificationSummary(),
        certification.getCertificationStatistics(),
        certification.listCertifiedModels({ limit: 100 })
    ]);

    const report = {
        ...getBaseReportMetadata(REPORT_TYPES.CERTIFICATION),
        summary,
        statistics: stats,
        certifiedModels: certifiedModels.map(m => ({
            id: m.id,
            name: m.name,
            provider: m.provider,
            family: m.family,
            certificationScore: m.certificationScore,
            certifiedAt: m.certifiedAt,
            expiresAt: m.expiresAt
        })),
        timestamp: new Date().toISOString()
    };

    return cacheReport(key, report);
}

async function generateGraphReport(options = {}) {
    const key = getCacheKey(REPORT_TYPES.GRAPH, options);
    const cached = getCachedReport(key);
    if (cached) return cached;

    const [graphSummary, graphValidation, graphExport] = await Promise.all([
        graph.getGraphSummary(),
        graph.validateGraph(),
        graph.getGraphExport()
    ]);

    const report = {
        ...getBaseReportMetadata(REPORT_TYPES.GRAPH),
        summary: graphSummary,
        validation: graphValidation,
        export: {
            nodes: graphExport.graph.nodes ? Object.keys(graphExport.graph.nodes).length : 0,
            edges: graphExport.graph.edges ? Object.keys(graphExport.graph.edges).length : 0
        },
        timestamp: new Date().toISOString()
    };

    return cacheReport(key, report);
}

async function generateDiscoveryReport(options = {}) {
    const key = getCacheKey(REPORT_TYPES.DISCOVERY, options);
    const cached = getCachedReport(key);
    if (cached) return cached;

    const [summary, statistics] = await Promise.all([
        discovery.getDiscoverySummary(),
        discovery.getDiscoveryStatistics()
    ]);

    const report = {
        ...getBaseReportMetadata(REPORT_TYPES.DISCOVERY),
        summary,
        statistics,
        timestamp: new Date().toISOString()
    };

    return cacheReport(key, report);
}

async function generateRuntimeReport(options = {}) {
    const key = getCacheKey(REPORT_TYPES.RUNTIME, options);
    const cached = getCachedReport(key);
    if (cached) return cached;

    const runtimeOverview = await dashboard.getRuntimeOverview();

    const report = {
        ...getBaseReportMetadata(REPORT_TYPES.RUNTIME),
        runtime: runtimeOverview,
        timestamp: new Date().toISOString()
    };

    return cacheReport(key, report);
}

async function generateCostReport(options = {}) {
    const key = getCacheKey(REPORT_TYPES.COST, options);
    const cached = getCachedReport(key);
    if (cached) return cached;

    const costOverview = await dashboard.getCostOverview();

    const report = {
        ...getBaseReportMetadata(REPORT_TYPES.COST),
        costs: costOverview,
        timestamp: new Date().toISOString()
    };

    return cacheReport(key, report);
}

async function generateInventoryReport(options = {}) {
    const key = getCacheKey(REPORT_TYPES.INVENTORY, options);
    const cached = getCachedReport(key);
    if (cached) return cached;

    const models = await storage.getModels();

    const inventory = models.map(m => ({
        id: m.id,
        name: m.name,
        provider: m.provider,
        family: m.family,
        version: m.version,
        status: m.status,
        runtimeStatus: m.runtimeStatus,
        certified: m.certified,
        health: m.health,
        costProfile: m.costProfile,
        contextWindow: m.contextWindow,
        createdAt: m.createdAt,
        updatedAt: m.updatedAt
    }));

    const report = {
        ...getBaseReportMetadata(REPORT_TYPES.INVENTORY),
        totalModels: models.length,
        inventory,
        timestamp: new Date().toISOString()
    };

    return cacheReport(key, report);
}

async function generateComplianceReport(options = {}) {
    const key = getCacheKey(REPORT_TYPES.COMPLIANCE, options);
    const cached = getCachedReport(key);
    if (cached) return cached;

    const [certSummary, graphValidation, registryHealth] = await Promise.all([
        certification.getCertificationSummary(),
        graph.validateGraph(),
        registry.getRegistryHealth()
    ]);

    const complianceIssues = [];
    const complianceWarnings = [];

    if (certSummary.certificationRate < 50) {
        complianceWarnings.push('Low certification rate: ' + certSummary.certificationRate.toFixed(1) + '%');
    }

    if (registryHealth.status !== 'healthy') {
        complianceIssues.push('Registry health check failed: ' + registryHealth.issues.join(', '));
    }

    if (!graphValidation.valid) {
        complianceIssues.push('Graph validation failed: ' + graphValidation.issues.join(', '));
    }

    const report = {
        ...getBaseReportMetadata(REPORT_TYPES.COMPLIANCE),
        status: complianceIssues.length === 0 ? 'compliant' : 'non-compliant',
        certificationCompliance: {
            rate: certSummary.certificationRate,
            certified: certSummary.certifiedCount,
            total: certSummary.totalModels,
            status: certSummary.certificationRate >= 50 ? 'pass' : 'fail'
        },
        graphCompliance: {
            valid: graphValidation.valid,
            circularDependencies: (graphValidation.circularDependencies || []).length,
            status: graphValidation.valid ? 'pass' : 'fail'
        },
        registryCompliance: {
            health: registryHealth.status,
            status: registryHealth.status === 'healthy' ? 'pass' : 'fail'
        },
        issues: complianceIssues,
        warnings: complianceWarnings,
        timestamp: new Date().toISOString()
    };

    return cacheReport(key, report);
}

async function generateAuditReport(options = {}) {
    const key = getCacheKey(REPORT_TYPES.AUDIT, options);
    const cached = getCachedReport(key);
    if (cached) return cached;

    const [manifest, registryStats, recentActivity] = await Promise.all([
        registry.getRegistryManifest(),
        storage.getRegistryStatistics(),
        dashboard.getRecentActivity(50)
    ]);

    const report = {
        ...getBaseReportMetadata(REPORT_TYPES.AUDIT),
        registry: {
            version: manifest.version,
            schemaVersion: manifest.schemaVersion,
            registryVersion: manifest.registryVersion,
            migrationVersion: manifest.migrationVersion,
            initializedAt: manifest.initializedAt,
            lastBackup: manifest.lastBackup,
            totalBackups: manifest.totalBackups
        },
        statistics: registryStats,
        recentActivity: recentActivity.activities,
        timestamp: new Date().toISOString()
    };

    return cacheReport(key, report);
}

async function generateExecutiveReport(options = {}) {
    const key = getCacheKey(REPORT_TYPES.EXECUTIVE, options);
    const cached = getCachedReport(key);
    if (cached) return cached;

    const [summaryReport, healthReport, certificationReport, graphReport, discoveryReport, dashboardMetrics] = await Promise.all([
        generateSummaryReport(),
        generateHealthReport(),
        generateCertificationReport(),
        generateGraphReport(),
        generateDiscoveryReport(),
        dashboard.getDashboardMetrics()
    ]);

    const report = {
        ...getBaseReportMetadata(REPORT_TYPES.EXECUTIVE),
        executiveSummary: {
            totalModels: summaryReport.summary.totalModels,
            certified: summaryReport.certification.certified,
            certificationRate: summaryReport.certification.rate,
            healthy: summaryReport.health.overall,
            online: summaryReport.health.onlineHealth,
            providers: summaryReport.summary.providers,
            families: summaryReport.summary.families
        },
        health: healthReport,
        certification: certificationReport,
        graph: graphReport,
        discovery: discoveryReport,
        metrics: dashboardMetrics.metrics,
        recommendations: [],
        timestamp: new Date().toISOString()
    };

    if (parseFloat(report.executiveSummary.certificationRate) < 50) {
        report.recommendations.push('Increase certification coverage for active models');
    }

    if (parseFloat(report.executiveSummary.healthy) < 70) {
        report.recommendations.push('Improve overall model health');
    }

    if (graphReport.validation && !graphReport.validation.valid) {
        report.recommendations.push('Resolve graph validation issues');
    }

    return cacheReport(key, report);
}

async function generateTechnicalReport(options = {}) {
    const key = getCacheKey(REPORT_TYPES.TECHNICAL, options);
    const cached = getCachedReport(key);
    if (cached) return cached;

    const [
        manifest,
        registryHealth,
        graphSummary,
        graphValidation,
        certSummary,
        discoveryStats,
        registryStats,
        searchStats
    ] = await Promise.all([
        registry.getRegistryManifest(),
        registry.getRegistryHealth(),
        graph.getGraphSummary(),
        graph.validateGraph(),
        certification.getCertificationSummary(),
        discovery.getDiscoveryStatistics(),
        storage.getRegistryStatistics(),
        search.getSearchStatistics()
    ]);

    const report = {
        ...getBaseReportMetadata(REPORT_TYPES.TECHNICAL),
        registry: {
            manifest,
            health: registryHealth,
            statistics: registryStats,
            integrity: {
                checksumValid: registryHealth.integrity?.checksumValid,
                validationValid: registryHealth.integrity?.validationValid
            }
        },
        graph: {
            summary: graphSummary,
            validation: graphValidation,
            circularDependencies: graphSummary.circularDependencies || []
        },
        certification: {
            summary: certSummary,
            statistics: await certification.getCertificationStatistics()
        },
        discovery: discoveryStats,
        search: searchStats,
        diagnostics: {
            timestamp: new Date().toISOString(),
            status: registryHealth.status
        },
        timestamp: new Date().toISOString()
    };

    return cacheReport(key, report);
}

async function generateJSONReport(options = {}) {
    const key = getCacheKey(REPORT_TYPES.JSON, options);
    const cached = getCachedReport(key);
    if (cached) return cached;

    const fullReport = await generateReport(options);

    const report = {
        ...getBaseReportMetadata(REPORT_TYPES.JSON),
        data: fullReport,
        format: 'json',
        timestamp: new Date().toISOString()
    };

    return cacheReport(key, report);
}

async function generateReportStatistics() {
    const reports = Array.from(reportCache.entries());
    const total = reports.length;
    const cached = reports.filter(([key, value]) => {
        return (Date.now() - value.timestamp) < CACHE_TTL;
    }).length;

    const types = {};
    for (const [key] of reports) {
        const type = key.split(':')[0];
        if (!types[type]) types[type] = 0;
        types[type]++;
    }

    return {
        timestamp: new Date().toISOString(),
        totalReports: total,
        cachedReports: cached,
        expiredReports: total - cached,
        reportTypes: types,
        cacheSize: reportCache.size,
        maxCacheSize: MAX_CACHE_SIZE,
        cacheTTL: CACHE_TTL
    };
}

function listAvailableReports() {
    const now = new Date().toISOString();
    return {
        timestamp: now,
        reports: [
            {
                type: REPORT_TYPES.FULL,
                description: 'Complete registry report with all sections',
                endpoint: 'generateReport()'
            },
            {
                type: REPORT_TYPES.SUMMARY,
                description: 'High-level summary of registry state',
                endpoint: 'generateSummaryReport()'
            },
            {
                type: REPORT_TYPES.HEALTH,
                description: 'Detailed health status of all models',
                endpoint: 'generateHealthReport()'
            },
            {
                type: REPORT_TYPES.CAPABILITY,
                description: 'Capability distribution across models',
                endpoint: 'generateCapabilityReport()'
            },
            {
                type: REPORT_TYPES.PROVIDER,
                description: 'Provider distribution and statistics',
                endpoint: 'generateProviderReport()'
            },
            {
                type: REPORT_TYPES.FAMILY,
                description: 'Family distribution and statistics',
                endpoint: 'generateFamilyReport()'
            },
            {
                type: REPORT_TYPES.CERTIFICATION,
                description: 'Certification status and statistics',
                endpoint: 'generateCertificationReport()'
            },
            {
                type: REPORT_TYPES.GRAPH,
                description: 'Model dependency graph analysis',
                endpoint: 'generateGraphReport()'
            },
            {
                type: REPORT_TYPES.DISCOVERY,
                description: 'Discovery statistics and insights',
                endpoint: 'generateDiscoveryReport()'
            },
            {
                type: REPORT_TYPES.RUNTIME,
                description: 'Runtime status distribution',
                endpoint: 'generateRuntimeReport()'
            },
            {
                type: REPORT_TYPES.COST,
                description: 'Cost profile distribution',
                endpoint: 'generateCostReport()'
            },
            {
                type: REPORT_TYPES.INVENTORY,
                description: 'Complete model inventory',
                endpoint: 'generateInventoryReport()'
            },
            {
                type: REPORT_TYPES.COMPLIANCE,
                description: 'Compliance status against requirements',
                endpoint: 'generateComplianceReport()'
            },
            {
                type: REPORT_TYPES.AUDIT,
                description: 'Audit trail and registry changes',
                endpoint: 'generateAuditReport()'
            },
            {
                type: REPORT_TYPES.EXECUTIVE,
                description: 'Executive summary with recommendations',
                endpoint: 'generateExecutiveReport()'
            },
            {
                type: REPORT_TYPES.TECHNICAL,
                description: 'Technical diagnostic report',
                endpoint: 'generateTechnicalReport()'
            },
            {
                type: REPORT_TYPES.JSON,
                description: 'Raw JSON report data',
                endpoint: 'generateJSONReport()'
            }
        ],
        total: 17
    };
}

module.exports = {
    generateReport,
    generateSummaryReport,
    generateHealthReport,
    generateCapabilityReport,
    generateProviderReport,
    generateFamilyReport,
    generateCertificationReport,
    generateGraphReport,
    generateDiscoveryReport,
    generateRuntimeReport,
    generateCostReport,
    generateInventoryReport,
    generateComplianceReport,
    generateAuditReport,
    generateExecutiveReport,
    generateTechnicalReport,
    generateJSONReport,
    generateReportStatistics,
    listAvailableReports,
    clearReportCache,
    REPORT_TYPES
};