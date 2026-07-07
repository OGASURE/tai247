/**
 * Secret Intelligence Model Registry Engine - Index
 * W32 - Public entry point and integration surface
 */

const constants = require('./constants');
const helpers = require('./helpers');
const storage = require('./storage');
const validation = require('./validation');
const model = require('./model');
const registry = require('./registry');
const certification = require('./certification');
const search = require('./search');
const graph = require('./graph');
const discovery = require('./discovery');
const dashboard = require('./dashboard');
const report = require('./report');
const stats = require('./stats');
const registryManagement = require('./registryManagement');
const seeds = require('./seeds');
const audit = require('./audit');
const health = require('./health');
const router = require('./router');

const ENGINE_NAME = 'Secret Intelligence Model Registry Engine';
const ENGINE_CODE = 'W32';
const ENGINE_VERSION = '1.0.0';
const ENGINE_STATUS = 'production';
const GENERATED_BY = 'secretIntelligenceModelRegistryEngine';

const MODULES = {
    constants,
    helpers,
    storage,
    validation,
    model,
    registry,
    certification,
    search,
    graph,
    discovery,
    dashboard,
    report,
    stats,
    registryManagement,
    seeds,
    audit,
    health,
    router
};

function now() {
    return Date.now();
}

function isoNow() {
    return new Date().toISOString();
}

function clone(value) {
    return typeof helpers.deepClone === 'function'
        ? helpers.deepClone(value)
        : JSON.parse(JSON.stringify(value));
}

async function safeCall(fn, fallback = null, context = 'unknown') {
    try {
        if (typeof fn !== 'function') {
            return clone({
                unavailable: true,
                context,
                timestamp: isoNow()
            });
        }

        return clone(await fn());
    } catch (error) {
        return clone({
            ...(fallback && typeof fallback === 'object' ? fallback : { value: fallback }),
            error: error.message,
            context,
            timestamp: isoNow()
        });
    }
}

function safeCallSync(fn, fallback = null, context = 'unknown') {
    try {
        if (typeof fn !== 'function') {
            return clone({
                unavailable: true,
                context,
                timestamp: isoNow()
            });
        }

        return clone(fn());
    } catch (error) {
        return clone({
            ...(fallback && typeof fallback === 'object' ? fallback : { value: fallback }),
            error: error.message,
            context,
            timestamp: isoNow()
        });
    }
}

function wrapResult(data = {}) {
    return clone({
        ...data,
        engine: ENGINE_NAME,
        code: ENGINE_CODE,
        version: ENGINE_VERSION,
        generatedBy: GENERATED_BY,
        timestamp: isoNow()
    });
}

function getEngineInfo() {
    const moduleNames = Object.keys(MODULES);

    return wrapResult({
        name: ENGINE_NAME,
        code: ENGINE_CODE,
        version: ENGINE_VERSION,
        status: ENGINE_STATUS,
        moduleCount: moduleNames.length,
        moduleNames
    });
}

async function getEngineManifest() {
    const [
        registryManifest,
        seedManifest,
        auditManifest,
        healthManifest,
        routerManifest
    ] = await Promise.all([
        safeCall(() => registry.getRegistryManifest(), { status: 'unavailable' }, 'registry.getRegistryManifest'),
        safeCall(() => seeds.exportSeedManifest(), { status: 'unavailable' }, 'seeds.exportSeedManifest'),
        safeCall(() => audit.getAuditManifest(), { status: 'unavailable' }, 'audit.getAuditManifest'),
        safeCall(() => health.getHealthManifest(), { status: 'unavailable' }, 'health.getHealthManifest'),
        safeCall(() => router.getRouterManifest(), { status: 'unavailable' }, 'router.getRouterManifest')
    ]);

    return wrapResult({
        engine: getEngineInfo(),
        modules: {
            registry: registryManifest,
            seeds: seedManifest,
            audit: auditManifest,
            health: healthManifest,
            router: routerManifest
        }
    });
}

async function getEngineHealth() {
    const [overall, routerHealth, registryHealth] = await Promise.all([
        safeCall(() => health.getOverallHealth(), { status: 'unknown' }, 'health.getOverallHealth'),
        safeCall(() => router.getRouterHealth(), { status: 'unknown' }, 'router.getRouterHealth'),
        safeCall(() => registry.getRegistryHealth(), { status: 'unknown' }, 'registry.getRegistryHealth')
    ]);

    const statuses = [
        overall.status,
        routerHealth.status,
        registryHealth.status
    ];

    let status = 'healthy';
    if (statuses.includes('unhealthy')) {
        status = 'unhealthy';
    } else if (statuses.includes('degraded') || statuses.includes('unknown')) {
        status = 'degraded';
    }

    return wrapResult({
        status,
        health: {
            overall,
            router: routerHealth,
            registry: registryHealth
        }
    });
}

async function getEngineReadiness() {
    const readiness = await safeCall(
        () => health.getReadinessStatus(),
        { status: 'unknown' },
        'health.getReadinessStatus'
    );

    return wrapResult({
        status: readiness.status || 'unknown',
        readiness
    });
}

async function getEngineLiveness() {
    const liveness = await safeCall(
        () => health.getLivenessStatus(),
        { status: 'unknown' },
        'health.getLivenessStatus'
    );

    return wrapResult({
        status: liveness.status || 'unknown',
        liveness
    });
}

async function getEngineSummary() {
    const [
        registryHealth,
        registryStats,
        seedSummary,
        auditSummary,
        routerStats,
        healthSummary
    ] = await Promise.all([
        safeCall(() => registry.getRegistryHealth(), { status: 'unavailable' }, 'registry.getRegistryHealth'),
        safeCall(() => registry.getRegistryStatistics(), { status: 'unavailable' }, 'registry.getRegistryStatistics'),
        safeCall(() => seeds.getSeedSummary(), { status: 'unavailable' }, 'seeds.getSeedSummary'),
        safeCall(() => audit.getAuditSummary(), { status: 'unavailable' }, 'audit.getAuditSummary'),
        safeCall(() => router.getRouterStatistics(), { status: 'unavailable' }, 'router.getRouterStatistics'),
        safeCall(() => health.getHealthSummary(), { status: 'unavailable' }, 'health.getHealthSummary')
    ]);

    return wrapResult({
        registry: {
            health: registryHealth,
            statistics: registryStats
        },
        seeds: seedSummary,
        audit: auditSummary,
        router: routerStats,
        health: healthSummary
    });
}

async function getEngineStatistics() {
    const [
        statisticsSummary,
        registryStatistics,
        auditStatistics,
        routerStatistics
    ] = await Promise.all([
        safeCall(() => stats.getStatisticsSummary(), { status: 'unavailable' }, 'stats.getStatisticsSummary'),
        safeCall(() => registry.getRegistryStatistics(), { status: 'unavailable' }, 'registry.getRegistryStatistics'),
        safeCall(() => audit.getAuditStatistics(), { status: 'unavailable' }, 'audit.getAuditStatistics'),
        safeCall(() => router.getRouterStatistics(), { status: 'unavailable' }, 'router.getRouterStatistics')
    ]);

    return wrapResult({
        statistics: statisticsSummary,
        registry: registryStatistics,
        audit: auditStatistics,
        router: routerStatistics
    });
}

async function getEngineDashboard(options = {}) {
    let dashboardData;

    if (typeof dashboard.generateDashboard === 'function') {
        dashboardData = await safeCall(
            () => dashboard.generateDashboard(options),
            { status: 'unavailable' },
            'dashboard.generateDashboard'
        );
    } else if (typeof dashboard.getDashboardData === 'function') {
        dashboardData = await safeCall(
            () => dashboard.getDashboardData(options),
            { status: 'unavailable' },
            'dashboard.getDashboardData'
        );
    } else {
        dashboardData = await safeCall(
            () => dashboard.getDashboardSummary(options),
            { status: 'unavailable' },
            'dashboard.getDashboardSummary'
        );
    }

    return wrapResult({
        dashboard: dashboardData
    });
}

async function getEngineReport(type = 'full', options = {}) {
    let reportOptions;

    if (typeof type === 'object' && type !== null) {
        reportOptions = clone(type);
    } else {
        reportOptions = {
            ...options,
            reportType: type || options.reportType || 'full'
        };
    }

    let reportData;

    if (typeof report.generateReport === 'function') {
        reportData = await safeCall(
            () => report.generateReport(reportOptions),
            { status: 'unavailable' },
            'report.generateReport'
        );
    } else {
        reportData = await safeCall(
            () => report.generateSummaryReport(reportOptions),
            { status: 'unavailable' },
            'report.generateSummaryReport'
        );
    }

    return wrapResult({
        report: reportData
    });
}

function getEngineAudit(options = {}) {
    const logs = safeCallSync(
        () => audit.getAuditLogs(options),
        [],
        'audit.getAuditLogs'
    );

    return wrapResult({
        logs
    });
}

async function getEngineRoutes() {
    const [manifest, statistics, cache] = await Promise.all([
        safeCall(() => router.getRouterManifest(), { status: 'unavailable' }, 'router.getRouterManifest'),
        safeCall(() => router.getRouterStatistics(), { status: 'unavailable' }, 'router.getRouterStatistics'),
        safeCall(() => router.getRouterCacheStatus(), { status: 'unavailable' }, 'router.getRouterCacheStatus')
    ]);

    return wrapResult({
        manifest,
        statistics,
        cache
    });
}

async function initializeEngine(options = {}) {
    const steps = [];

    const registryInit = await safeCall(
        () => registry.initializeRegistry ? registry.initializeRegistry(options) : registry.getRegistryManifest(),
        { success: false },
        'registry.initializeRegistry'
    );
    steps.push({ step: 'registry_initialize', result: registryInit });

    const seedValidation = await safeCall(
        () => seeds.validateSeedModels(),
        { valid: false },
        'seeds.validateSeedModels'
    );
    steps.push({ step: 'seed_validation', result: seedValidation });

    const seedIntegrity = await safeCall(
        () => seeds.verifySeedIntegrity(),
        { valid: false },
        'seeds.verifySeedIntegrity'
    );
    steps.push({ step: 'seed_integrity', result: seedIntegrity });

    const registryIntegrity = await safeCall(
        () => registry.verifyRegistryIntegrity(),
        { valid: false },
        'registry.verifyRegistryIntegrity'
    );
    steps.push({ step: 'registry_integrity', result: registryIntegrity });

    const healthStatus = await safeCall(
        () => health.getOverallHealth(),
        { status: 'unknown' },
        'health.getOverallHealth'
    );
    steps.push({ step: 'health_check', result: healthStatus });

    const routerManifest = await safeCall(
        () => router.getRouterManifest(),
        { status: 'unavailable' },
        'router.getRouterManifest'
    );
    steps.push({ step: 'router_manifest', result: routerManifest });

    const success = steps.every(step => {
        const result = step.result || {};
        if (result.valid === false) return false;
        if (result.status === 'unhealthy') return false;
        if (result.status === 'unavailable') return false;
        return true;
    });

    try {
        audit.auditLog({
            action: 'engine_initialized',
            entity: 'system',
            entityId: ENGINE_CODE,
            actor: 'system',
            severity: success ? 'info' : 'warning',
            status: success ? 'success' : 'failure',
            metadata: {
                options: clone(options),
                steps
            }
        });
    } catch (e) {}

    return wrapResult({
        success,
        status: success ? 'initialized' : 'degraded',
        steps
    });
}

async function verifyEngine() {
    const [
        registryIntegrity,
        seedIntegrity,
        auditIntegrity,
        healthIntegrity,
        routerManifest
    ] = await Promise.all([
        safeCall(() => registry.verifyRegistryIntegrity(), { valid: false }, 'registry.verifyRegistryIntegrity'),
        safeCall(() => seeds.verifySeedIntegrity(), { valid: false }, 'seeds.verifySeedIntegrity'),
        safeCall(() => audit.verifyAuditIntegrity(), { valid: false }, 'audit.verifyAuditIntegrity'),
        safeCall(() => health.verifyHealthIntegrity(), { valid: false }, 'health.verifyHealthIntegrity'),
        safeCall(() => router.getRouterManifest(), { status: 'unavailable' }, 'router.getRouterManifest')
    ]);

    const valid =
        registryIntegrity.valid !== false &&
        seedIntegrity.valid !== false &&
        auditIntegrity.valid !== false &&
        healthIntegrity.valid !== false &&
        routerManifest.status !== 'unavailable';

    return wrapResult({
        valid,
        results: {
            registry: registryIntegrity,
            seeds: seedIntegrity,
            audit: auditIntegrity,
            health: healthIntegrity,
            router: routerManifest
        }
    });
}

async function validateEngine() {
    const [
        registryValidation,
        seedValidation,
        auditValidation,
        healthValidation
    ] = await Promise.all([
        safeCall(() => registry.validateRegistry(), { valid: false }, 'registry.validateRegistry'),
        safeCall(() => seeds.validateSeedModels(), { valid: false }, 'seeds.validateSeedModels'),
        safeCall(() => audit.validateAuditLogs(), { valid: false }, 'audit.validateAuditLogs'),
        safeCall(() => health.validateHealthHistory(), { valid: false }, 'health.validateHealthHistory')
    ]);

    const valid =
        registryValidation.valid !== false &&
        seedValidation.valid !== false &&
        auditValidation.valid !== false &&
        healthValidation.valid !== false;

    return wrapResult({
        valid,
        results: {
            registry: registryValidation,
            seeds: seedValidation,
            audit: auditValidation,
            health: healthValidation
        }
    });
}

async function clearEngineCaches() {
    const [registryCache, reportCache, statisticsCache, routerCache] = await Promise.all([
        safeCall(
            () => registry.clearCache
                ? registry.clearCache()
                : registry.clearRegistryCache(),
            { cleared: false },
            'registry.clearCache'
        ),
        safeCall(
            () => report.clearReportCache(),
            { cleared: false },
            'report.clearReportCache'
        ),
        safeCall(
            () => stats.clearStatisticsCache(),
            { cleared: false },
            'stats.clearStatisticsCache'
        ),
        safeCall(
            () => router.clearRouterCache(),
            { cleared: false },
            'router.clearRouterCache'
        )
    ]);

    return wrapResult({
        cleared: {
            registry: registryCache,
            report: reportCache,
            statistics: statisticsCache,
            router: routerCache
        }
    });
}

async function shutdownEngine(options = {}) {
    const cacheClear = await clearEngineCaches();

    try {
        audit.auditLog({
            action: 'engine_shutdown',
            entity: 'system',
            entityId: ENGINE_CODE,
            actor: options.actor || 'system',
            severity: 'info',
            status: 'success',
            metadata: {
                options: clone(options),
                cacheClear
            }
        });
    } catch (e) {}

    return wrapResult({
        success: true,
        status: 'shutdown',
        cacheClear,
        shutdownAt: isoNow()
    });
}

module.exports = {
    constants,
    helpers,
    storage,
    validation,
    model,
    registry,
    certification,
    search,
    graph,
    discovery,
    dashboard,
    report,
    stats,
    registryManagement,
    seeds,
    audit,
    health,
    router,

    getEngineInfo,
    getEngineManifest,
    getEngineHealth,
    getEngineReadiness,
    getEngineLiveness,
    getEngineSummary,
    getEngineStatistics,
    getEngineDashboard,
    getEngineReport,
    getEngineAudit,
    getEngineRoutes,
    initializeEngine,
    verifyEngine,
    validateEngine,
    clearEngineCaches,
    shutdownEngine
};