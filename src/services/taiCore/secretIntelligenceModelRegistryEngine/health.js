/**
 * Secret Intelligence Model Registry Engine - Health
 * W32 - Model Registry Engine - PRODUCTION FINAL
 */

const storage = require('./storage');
const registry = require('./registry');
const certification = require('./certification');
const graph = require('./graph');
const discovery = require('./discovery');
const stats = require('./stats');
const audit = require('./audit');
const seeds = require('./seeds');
const {
    deepClone,
    generateChecksum
} = require('./helpers');
const { REGISTRY_CONFIG } = require('./constants');

const DEFAULT_RETENTION_DAYS = 30;
const DEFAULT_MAX_RECORDS = REGISTRY_CONFIG.healthHistorySize || 100;
const HEALTH_VERSION = '1.0.0';
const RETENTION_VERSION = '1.0.0';

const STATUSES = {
    HEALTHY: 'healthy',
    DEGRADED: 'degraded',
    UNHEALTHY: 'unhealthy',
    UNKNOWN: 'unknown'
};

const SEVERITIES = {
    INFO: 'info',
    WARNING: 'warning',
    ERROR: 'error',
    CRITICAL: 'critical'
};

const COMPONENTS = {
    REGISTRY: 'registry',
    ENGINE: 'engine',
    DEPENDENCY: 'dependency',
    SEED: 'seed',
    CERTIFICATION: 'certification',
    GRAPH: 'graph',
    DISCOVERY: 'discovery',
    STATISTICS: 'statistics',
    AUDIT: 'audit'
};

const SCOPE_TYPES = {
    COMPONENT: 'component',
    ENTITY: 'entity'
};

let healthStore = [];
let healthChecksum = null;
let retentionPolicy = {
    days: DEFAULT_RETENTION_DAYS,
    maxRecords: DEFAULT_MAX_RECORDS,
    enabled: true
};

function generateHealthId() {
    const timestamp = Date.now().toString(36);
    const random = generateChecksum(`${Date.now()}:${Math.random()}`).substring(0, 8);
    return `health_${timestamp}_${random}`;
}

function deepFreeze(obj) {
    if (obj === null || typeof obj !== 'object') {
        return obj;
    }
    Object.freeze(obj);
    for (const key of Object.keys(obj)) {
        const value = obj[key];
        if (value && typeof value === 'object' && !Object.isFrozen(value)) {
            deepFreeze(value);
        }
    }
    return obj;
}

function validateHealthRecord(record) {
    const errors = [];

    if (!record.scope || typeof record.scope !== 'string') {
        errors.push('scope is required and must be a string');
    }

    if (!record.entity || typeof record.entity !== 'string') {
        errors.push('entity is required and must be a string');
    }

    if (record.scope === SCOPE_TYPES.ENTITY && !record.entityId) {
        errors.push('entityId is required for entity scope');
    }

    if (!record.status || !Object.values(STATUSES).includes(record.status)) {
        errors.push(`status must be one of: ${Object.values(STATUSES).join(', ')}`);
    }

    if (record.score !== undefined && (typeof record.score !== 'number' || record.score < 0 || record.score > 100)) {
        errors.push('score must be a number between 0 and 100');
    }

    if (record.severity && !Object.values(SEVERITIES).includes(record.severity)) {
        errors.push(`severity must be one of: ${Object.values(SEVERITIES).join(', ')}`);
    }

    if (record.checks && !Array.isArray(record.checks)) {
        errors.push('checks must be an array');
    }

    if (record.issues && !Array.isArray(record.issues)) {
        errors.push('issues must be an array');
    }

    if (record.metadata && typeof record.metadata !== 'object') {
        errors.push('metadata must be an object');
    }

    if (record.timestamp && isNaN(new Date(record.timestamp).getTime())) {
        errors.push('timestamp must be a valid ISO date string');
    }

    if (record.checksum) {
        const data = { ...record };
        delete data.checksum;
        const computed = generateChecksum(JSON.stringify(data));
        if (computed !== record.checksum) {
            errors.push('checksum verification failed');
        }
    }

    return {
        valid: errors.length === 0,
        errors
    };
}

function createHealthRecord(entry) {
    const record = {
        id: generateHealthId(),
        timestamp: entry.timestamp || new Date().toISOString(),
        scope: entry.scope || SCOPE_TYPES.COMPONENT,
        entity: entry.entity,
        entityId: entry.entityId || null,
        status: entry.status || STATUSES.UNKNOWN,
        score: entry.score !== undefined ? entry.score : 50,
        severity: entry.severity || SEVERITIES.INFO,
        checks: entry.checks || [],
        issues: entry.issues || [],
        metadata: entry.metadata || {},
        source: entry.source || 'health'
    };

    const validation = validateHealthRecord(record);
    if (!validation.valid) {
        throw new Error(`Invalid health record: ${validation.errors.join(', ')}`);
    }

    const recordCopy = { ...record };
    delete recordCopy.checksum;
    record.checksum = generateChecksum(JSON.stringify(recordCopy));

    return deepFreeze(record);
}

function recordHealthCheck(entry) {
    const record = createHealthRecord(entry);
    healthStore.push(record);
    healthChecksum = generateHealthChecksum();
    applyRetentionPolicy();
    return deepClone(record);
}

function getHealthHistory(options = {}) {
    let records = [...healthStore];

    if (options.entity) {
        const entities = Array.isArray(options.entity) ? options.entity : [options.entity];
        records = records.filter(r => entities.includes(r.entity));
    }

    if (options.entityId) {
        const ids = Array.isArray(options.entityId) ? options.entityId : [options.entityId];
        records = records.filter(r => ids.includes(r.entityId));
    }

    if (options.status) {
        const statuses = Array.isArray(options.status) ? options.status : [options.status];
        records = records.filter(r => statuses.includes(r.status));
    }

    if (options.severity) {
        const severities = Array.isArray(options.severity) ? options.severity : [options.severity];
        records = records.filter(r => severities.includes(r.severity));
    }

    if (options.fromDate) {
        const from = new Date(options.fromDate);
        records = records.filter(r => new Date(r.timestamp) >= from);
    }

    if (options.toDate) {
        const to = new Date(options.toDate);
        records = records.filter(r => new Date(r.timestamp) <= to);
    }

    records.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    if (options.limit) {
        const offset = options.offset || 0;
        records = records.slice(offset, offset + options.limit);
    }

    return deepClone(records);
}

function getHealthRecord(id) {
    const record = healthStore.find(r => r.id === id);
    return record ? deepClone(record) : null;
}

async function getModelHealthStatus(modelId) {
    const model = await storage.getModel(modelId);
    if (!model) {
        return {
            entity: 'model',
            entityId: modelId,
            status: STATUSES.UNKNOWN,
            score: 0,
            issues: ['Model not found'],
            timestamp: new Date().toISOString()
        };
    }

    const issues = [];
    let score = 100;

    if (model.health === undefined || model.health === null) {
        issues.push('Health score not set');
        score -= 20;
    } else if (model.health < 30) {
        issues.push(`Critical health: ${model.health}`);
        score -= 50;
    } else if (model.health < 50) {
        issues.push(`Poor health: ${model.health}`);
        score -= 30;
    } else if (model.health < 70) {
        issues.push(`Degraded health: ${model.health}`);
        score -= 15;
    }

    if (model.runtimeStatus !== 'online') {
        issues.push(`Runtime status: ${model.runtimeStatus}`);
        score -= 25;
    }

    if (model.certified === false) {
        issues.push('Model is not certified');
        score -= 10;
    }

    let status = STATUSES.HEALTHY;
    if (score < 30) status = STATUSES.UNHEALTHY;
    else if (score < 60) status = STATUSES.DEGRADED;

    return {
        entity: 'model',
        entityId: modelId,
        status,
        score: Math.max(0, score),
        issues,
        timestamp: new Date().toISOString()
    };
}

async function getOverallHealth() {
    const [
        registryHealth,
        engineHealth,
        dependencyHealth,
        seedHealth,
        certificationHealth,
        graphHealth,
        discoveryHealth,
        statisticsHealth,
        auditHealth
    ] = await Promise.all([
        getRegistryHealthStatus(),
        getEngineHealthStatus(),
        getDependencyHealthStatus(),
        getSeedHealthStatus(),
        getCertificationHealthStatus(),
        getGraphHealthStatus(),
        getDiscoveryHealthStatus(),
        getStatisticsHealthStatus(),
        getAuditHealthStatus()
    ]);

    const components = {
        registry: registryHealth,
        engine: engineHealth,
        dependencies: dependencyHealth,
        seeds: seedHealth,
        certification: certificationHealth,
        graph: graphHealth,
        discovery: discoveryHealth,
        statistics: statisticsHealth,
        audit: auditHealth
    };

    const unhealthy = Object.values(components).filter(c => c.status === STATUSES.UNHEALTHY);
    const degraded = Object.values(components).filter(c => c.status === STATUSES.DEGRADED);

    let overallStatus = STATUSES.HEALTHY;
    if (unhealthy.length > 0) {
        overallStatus = STATUSES.UNHEALTHY;
    } else if (degraded.length > 0) {
        overallStatus = STATUSES.DEGRADED;
    }

    const scores = Object.values(components).map(c => c.score || 0);
    const averageScore = scores.length > 0 ? scores.reduce((s, v) => s + v, 0) / scores.length : 0;

    const issues = [];
    for (const [name, component] of Object.entries(components)) {
        if (component.issues && component.issues.length > 0) {
            issues.push(...component.issues.map(i => `[${name}] ${i}`));
        }
    }

    return {
        timestamp: new Date().toISOString(),
        status: overallStatus,
        score: Math.round(averageScore),
        components,
        unhealthyComponents: unhealthy.length,
        degradedComponents: degraded.length,
        issues,
        summary: {
            totalComponents: Object.keys(components).length,
            healthy: Object.values(components).filter(c => c.status === STATUSES.HEALTHY).length,
            degraded: degraded.length,
            unhealthy: unhealthy.length
        }
    };
}

async function getRegistryHealthStatus() {
    try {
        const health = await registry.getRegistryHealth();
        const manifest = await registry.getRegistryManifest();

        const issues = health.issues || [];
        const status = health.status === 'healthy' ? STATUSES.HEALTHY :
                      health.status === 'degraded' ? STATUSES.DEGRADED :
                      STATUSES.UNHEALTHY;

        return {
            entity: COMPONENTS.REGISTRY,
            status,
            score: status === STATUSES.HEALTHY ? 90 : status === STATUSES.DEGRADED ? 60 : 30,
            issues,
            metadata: {
                totalModels: manifest.totalModels,
                checksum: manifest.checksum,
                lastBackup: manifest.lastBackup
            },
            timestamp: new Date().toISOString()
        };
    } catch (e) {
        return {
            entity: COMPONENTS.REGISTRY,
            status: STATUSES.UNHEALTHY,
            score: 0,
            issues: [`Registry health check failed: ${e.message}`],
            timestamp: new Date().toISOString()
        };
    }
}

async function getEngineHealthStatus() {
    try {
        const manifest = await registry.getRegistryManifest();
        const models = await storage.getModels();

        const issues = [];
        let score = 100;

        if (!manifest) {
            issues.push('Registry manifest unavailable');
            score -= 50;
        }

        if (models.length === 0) {
            issues.push('No models in registry');
            score -= 20;
        }

        if (!manifest.checksum) {
            issues.push('Registry checksum missing');
            score -= 15;
        }

        const status = score >= 80 ? STATUSES.HEALTHY :
                       score >= 50 ? STATUSES.DEGRADED :
                       STATUSES.UNHEALTHY;

        return {
            entity: COMPONENTS.ENGINE,
            status,
            score,
            issues,
            metadata: {
                totalModels: models.length,
                registryVersion: manifest.version,
                schemaVersion: manifest.schemaVersion
            },
            timestamp: new Date().toISOString()
        };
    } catch (e) {
        return {
            entity: COMPONENTS.ENGINE,
            status: STATUSES.UNHEALTHY,
            score: 0,
            issues: [`Engine health check failed: ${e.message}`],
            timestamp: new Date().toISOString()
        };
    }
}

async function getDependencyHealthStatus() {
    const issues = [];
    let score = 100;
    const dependencies = {};

    try {
        await storage.getModels();
        dependencies.storage = { status: 'ok' };
    } catch (e) {
        dependencies.storage = { status: 'failed', error: e.message };
        issues.push(`Storage dependency failed: ${e.message}`);
        score -= 30;
    }

    try {
        await registry.getRegistryManifest();
        dependencies.registry = { status: 'ok' };
    } catch (e) {
        dependencies.registry = { status: 'failed', error: e.message };
        issues.push(`Registry dependency failed: ${e.message}`);
        score -= 30;
    }

    try {
        await certification.getCertificationSummary();
        dependencies.certification = { status: 'ok' };
    } catch (e) {
        dependencies.certification = { status: 'failed', error: e.message };
        issues.push(`Certification dependency failed: ${e.message}`);
        score -= 20;
    }

    try {
        await graph.getGraphSummary();
        dependencies.graph = { status: 'ok' };
    } catch (e) {
        dependencies.graph = { status: 'failed', error: e.message };
        issues.push(`Graph dependency failed: ${e.message}`);
        score -= 20;
    }

    try {
        await discovery.getDiscoverySummary();
        dependencies.discovery = { status: 'ok' };
    } catch (e) {
        dependencies.discovery = { status: 'failed', error: e.message };
        issues.push(`Discovery dependency failed: ${e.message}`);
        score -= 20;
    }

    try {
        await stats.getStatisticsSummary();
        dependencies.stats = { status: 'ok' };
    } catch (e) {
        dependencies.stats = { status: 'failed', error: e.message };
        issues.push(`Statistics dependency failed: ${e.message}`);
        score -= 20;
    }

    try {
        await audit.getAuditHealth();
        dependencies.audit = { status: 'ok' };
    } catch (e) {
        dependencies.audit = { status: 'failed', error: e.message };
        issues.push(`Audit dependency failed: ${e.message}`);
        score -= 20;
    }

    const status = score >= 80 ? STATUSES.HEALTHY :
                   score >= 50 ? STATUSES.DEGRADED :
                   STATUSES.UNHEALTHY;

    return {
        entity: COMPONENTS.DEPENDENCY,
        status,
        score: Math.max(0, score),
        issues,
        metadata: { dependencies },
        timestamp: new Date().toISOString()
    };
}

async function getSeedHealthStatus() {
    try {
        const integrity = await seeds.verifySeedIntegrity();
        const statsData = seeds.getSeedStatistics();

        const issues = [];
        let score = 100;

        if (!integrity.valid) {
            issues.push('Seed integrity check failed');
            score -= 50;
        }

        if (statsData.total === 0) {
            issues.push('No seed models available');
            score -= 30;
        }

        if (statsData.certifiedRate < 30) {
            issues.push(`Low certification rate: ${statsData.certifiedRate.toFixed(1)}%`);
            score -= 15;
        }

        const status = score >= 80 ? STATUSES.HEALTHY :
                       score >= 50 ? STATUSES.DEGRADED :
                       STATUSES.UNHEALTHY;

        return {
            entity: COMPONENTS.SEED,
            status,
            score: Math.max(0, score),
            issues,
            metadata: {
                totalSeeds: statsData.total,
                certifiedRate: statsData.certifiedRate,
                providers: statsData.providers,
                families: statsData.families
            },
            timestamp: new Date().toISOString()
        };
    } catch (e) {
        return {
            entity: COMPONENTS.SEED,
            status: STATUSES.UNHEALTHY,
            score: 0,
            issues: [`Seed health check failed: ${e.message}`],
            timestamp: new Date().toISOString()
        };
    }
}

async function getCertificationHealthStatus() {
    try {
        const summary = await certification.getCertificationSummary();
        const statsData = await certification.getCertificationStatistics();

        const issues = [];
        let score = 100;

        if (summary.totalModels === 0) {
            issues.push('No models to certify');
            score -= 20;
        }

        if (summary.certificationRate < 30) {
            issues.push(`Low certification rate: ${summary.certificationRate}%`);
            score -= 25;
        } else if (summary.certificationRate < 60) {
            issues.push(`Moderate certification rate: ${summary.certificationRate}%`);
            score -= 10;
        }

        if (statsData.averageScore < 50) {
            issues.push(`Low average certification score: ${statsData.averageScore.toFixed(1)}`);
            score -= 20;
        }

        const status = score >= 80 ? STATUSES.HEALTHY :
                       score >= 50 ? STATUSES.DEGRADED :
                       STATUSES.UNHEALTHY;

        return {
            entity: COMPONENTS.CERTIFICATION,
            status,
            score: Math.max(0, score),
            issues,
            metadata: {
                totalModels: summary.totalModels,
                certifiedCount: summary.certifiedCount,
                certificationRate: summary.certificationRate,
                averageScore: statsData.averageScore
            },
            timestamp: new Date().toISOString()
        };
    } catch (e) {
        return {
            entity: COMPONENTS.CERTIFICATION,
            status: STATUSES.UNHEALTHY,
            score: 0,
            issues: [`Certification health check failed: ${e.message}`],
            timestamp: new Date().toISOString()
        };
    }
}

async function getGraphHealthStatus() {
    try {
        const validation = await graph.validateGraph();
        const summary = await graph.getGraphSummary();

        const issues = [];
        let score = 100;

        if (!validation.valid) {
            issues.push(...validation.issues);
            score -= 40;
        }

        if (validation.warnings && validation.warnings.length > 0) {
            issues.push(...validation.warnings);
            score -= 10;
        }

        const circularCount = summary.circularDependencies ? summary.circularDependencies.length : 0;
        if (circularCount > 0) {
            issues.push(`Found ${circularCount} circular dependencies`);
            score -= 20;
        }

        const orphanCount = summary.stats?.orphanModels || 0;
        if (orphanCount > 0) {
            issues.push(`Found ${orphanCount} orphan models`);
            score -= 5;
        }

        const status = score >= 80 ? STATUSES.HEALTHY :
                       score >= 50 ? STATUSES.DEGRADED :
                       STATUSES.UNHEALTHY;

        return {
            entity: COMPONENTS.GRAPH,
            status,
            score: Math.max(0, score),
            issues,
            metadata: {
                totalNodes: summary.stats?.totalNodes || 0,
                totalEdges: summary.stats?.totalEdges || 0,
                circularDependencies: circularCount,
                orphanModels: orphanCount,
                valid: validation.valid
            },
            timestamp: new Date().toISOString()
        };
    } catch (e) {
        return {
            entity: COMPONENTS.GRAPH,
            status: STATUSES.UNHEALTHY,
            score: 0,
            issues: [`Graph health check failed: ${e.message}`],
            timestamp: new Date().toISOString()
        };
    }
}

async function getDiscoveryHealthStatus() {
    try {
        const statsData = await discovery.getDiscoveryStatistics();

        const issues = [];
        let score = 100;

        if (statsData.totalModels === 0) {
            issues.push('No models discovered');
            score -= 20;
        }

        if (statsData.availabilityRate < 30) {
            issues.push(`Low availability rate: ${statsData.availabilityRate.toFixed(1)}%`);
            score -= 20;
        }

        if (statsData.certificationRate < 30) {
            issues.push(`Low certification rate: ${statsData.certificationRate.toFixed(1)}%`);
            score -= 15;
        }

        const status = score >= 80 ? STATUSES.HEALTHY :
                       score >= 50 ? STATUSES.DEGRADED :
                       STATUSES.UNHEALTHY;

        return {
            entity: COMPONENTS.DISCOVERY,
            status,
            score: Math.max(0, score),
            issues,
            metadata: {
                totalModels: statsData.totalModels,
                availabilityRate: statsData.availabilityRate,
                certificationRate: statsData.certificationRate,
                averageScore: statsData.averageScore
            },
            timestamp: new Date().toISOString()
        };
    } catch (e) {
        return {
            entity: COMPONENTS.DISCOVERY,
            status: STATUSES.UNHEALTHY,
            score: 0,
            issues: [`Discovery health check failed: ${e.message}`],
            timestamp: new Date().toISOString()
        };
    }
}

async function getStatisticsHealthStatus() {
    try {
        const summary = await stats.getStatisticsSummary();

        const issues = [];
        let score = 100;

        if (summary.total === 0) {
            issues.push('No statistics available');
            score -= 20;
        }

        if (summary.health.average < 50) {
            issues.push(`Low average health: ${summary.health.average.toFixed(1)}`);
            score -= 20;
        }

        if (summary.onlineRate < 30) {
            issues.push(`Low online rate: ${summary.onlineRate.toFixed(1)}%`);
            score -= 15;
        }

        const status = score >= 80 ? STATUSES.HEALTHY :
                       score >= 50 ? STATUSES.DEGRADED :
                       STATUSES.UNHEALTHY;

        return {
            entity: COMPONENTS.STATISTICS,
            status,
            score: Math.max(0, score),
            issues,
            metadata: {
                total: summary.total,
                avgHealth: summary.health.average,
                onlineRate: summary.onlineRate,
                certifiedRate: summary.certifiedRate
            },
            timestamp: new Date().toISOString()
        };
    } catch (e) {
        return {
            entity: COMPONENTS.STATISTICS,
            status: STATUSES.UNHEALTHY,
            score: 0,
            issues: [`Statistics health check failed: ${e.message}`],
            timestamp: new Date().toISOString()
        };
    }
}

async function getAuditHealthStatus() {
    try {
        const health = await audit.getAuditHealth();

        const issues = health.issues || [];
        const score = health.status === 'healthy' ? 90 :
                     health.status === 'degraded' ? 60 : 30;

        const status = health.status === 'healthy' ? STATUSES.HEALTHY :
                      health.status === 'degraded' ? STATUSES.DEGRADED :
                      STATUSES.UNHEALTHY;

        return {
            entity: COMPONENTS.AUDIT,
            status,
            score,
            issues,
            metadata: {
                totalRecords: health.totalRecords,
                retention: health.retention
            },
            timestamp: new Date().toISOString()
        };
    } catch (e) {
        return {
            entity: COMPONENTS.AUDIT,
            status: STATUSES.UNHEALTHY,
            score: 0,
            issues: [`Audit health check failed: ${e.message}`],
            timestamp: new Date().toISOString()
        };
    }
}

async function getReadinessStatus() {
    const overall = await getOverallHealth();
    const issues = [];

    if (overall.status === STATUSES.UNHEALTHY) {
        issues.push('Overall engine is unhealthy');
    }

    if (overall.components.registry.status === STATUSES.UNHEALTHY) {
        issues.push('Registry component is unhealthy');
    }

    if (overall.components.engine.status === STATUSES.UNHEALTHY) {
        issues.push('Engine component is unhealthy');
    }

    if (overall.components.dependencies.status === STATUSES.UNHEALTHY) {
        issues.push('Dependencies component is unhealthy');
    }

    if (overall.components.audit.status === STATUSES.UNHEALTHY) {
        issues.push('Audit component is unhealthy');
    }

    const ready = issues.length === 0 && overall.status !== STATUSES.UNHEALTHY;

    return {
        timestamp: new Date().toISOString(),
        ready,
        status: ready ? 'ready' : 'not_ready',
        issues,
        summary: overall.summary
    };
}

async function getLivenessStatus() {
    const timestamp = new Date().toISOString();
    let alive = true;
    const issues = [];

    try {
        await storage.getModels();
    } catch (e) {
        alive = false;
        issues.push(`Storage check failed: ${e.message}`);
    }

    try {
        await registry.getRegistryManifest();
    } catch (e) {
        alive = false;
        issues.push(`Registry check failed: ${e.message}`);
    }

    const memUsage = process.memoryUsage();

    return {
        timestamp,
        alive,
        issues,
        uptime: process.uptime ? Math.floor(process.uptime()) : null,
        pid: process.pid,
        memory: {
            rss: Math.round(memUsage.rss / 1024 / 1024),
            heapTotal: Math.round(memUsage.heapTotal / 1024 / 1024),
            heapUsed: Math.round(memUsage.heapUsed / 1024 / 1024),
            external: Math.round(memUsage.external / 1024 / 1024)
        }
    };
}

function getHealthSummary() {
    const total = healthStore.length;
    const latest = healthStore.length > 0 ? healthStore[healthStore.length - 1] : null;

    const statusCounts = {};
    for (const status of Object.values(STATUSES)) {
        statusCounts[status] = healthStore.filter(r => r.status === status).length;
    }

    const entities = new Set(healthStore.map(r => r.entity));

    return {
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine',
        totalRecords: total,
        statusCounts,
        uniqueEntities: entities.size,
        latestRecord: latest ? {
            id: latest.id,
            entity: latest.entity,
            status: latest.status,
            score: latest.score,
            timestamp: latest.timestamp
        } : null,
        retention: retentionPolicy
    };
}

function getHealthStatistics() {
    const statusDistribution = {};
    const entityDistribution = {};
    const severityDistribution = {};

    for (const record of healthStore) {
        statusDistribution[record.status] = (statusDistribution[record.status] || 0) + 1;
        entityDistribution[record.entity] = (entityDistribution[record.entity] || 0) + 1;
        severityDistribution[record.severity] = (severityDistribution[record.severity] || 0) + 1;
    }

    const scores = healthStore.map(r => r.score).filter(s => s !== undefined && s !== null);
    const avgScore = scores.length > 0 ? scores.reduce((s, v) => s + v, 0) / scores.length : 0;

    return {
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine',
        totalRecords: healthStore.length,
        avgScore,
        statusDistribution,
        entityDistribution,
        severityDistribution
    };
}

function getHealthTimeline() {
    const timeline = {};

    for (const record of healthStore) {
        const date = new Date(record.timestamp).toISOString().split('T')[0];
        if (!timeline[date]) {
            timeline[date] = { date, count: 0, records: [] };
        }
        timeline[date].count++;
        timeline[date].records.push({
            id: record.id,
            entity: record.entity,
            status: record.status,
            score: record.score,
            timestamp: record.timestamp
        });
    }

    const sortedTimeline = Object.values(timeline)
        .sort((a, b) => a.date.localeCompare(b.date))
        .map(day => ({
            ...day,
            records: day.records.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
        }));

    return {
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine',
        totalDays: sortedTimeline.length,
        timeline: deepClone(sortedTimeline)
    };
}

function getHealthIssues() {
    const allIssues = [];
    for (const record of healthStore) {
        if (record.issues && record.issues.length > 0) {
            allIssues.push({
                id: record.id,
                entity: record.entity,
                entityId: record.entityId,
                status: record.status,
                severity: record.severity,
                issues: record.issues,
                timestamp: record.timestamp
            });
        }
    }

    allIssues.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    return {
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine',
        totalIssues: allIssues.length,
        issues: deepClone(allIssues.slice(0, 100))
    };
}

function getDegradedComponents() {
    const degraded = healthStore
        .filter(r => r.status === STATUSES.DEGRADED)
        .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    return {
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine',
        count: degraded.length,
        components: deepClone(degraded.slice(0, 50))
    };
}

function getUnhealthyComponents() {
    const unhealthy = healthStore
        .filter(r => r.status === STATUSES.UNHEALTHY)
        .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    return {
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine',
        count: unhealthy.length,
        components: deepClone(unhealthy.slice(0, 50))
    };
}

function calculateHealthScore(checks) {
    if (!checks || !Array.isArray(checks) || checks.length === 0) {
        return 50;
    }

    let score = 100;
    const weights = {
        [STATUSES.HEALTHY]: 0,
        [STATUSES.DEGRADED]: -15,
        [STATUSES.UNHEALTHY]: -40,
        [STATUSES.UNKNOWN]: -10
    };

    for (const check of checks) {
        const penalty = weights[check.status] || 0;
        score += penalty;
        if (check.severity === SEVERITIES.CRITICAL && check.status !== STATUSES.HEALTHY) {
            score -= 10;
        }
        score = Math.max(0, Math.min(100, score));
    }

    return Math.max(0, Math.min(100, score));
}

function detectHealthDegradation(entityId, options = {}) {
    const records = healthStore
        .filter(r => r.entityId === entityId)
        .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

    if (records.length < 2) {
        return {
            entityId,
            degraded: false,
            reason: 'Insufficient history',
            records: records.length
        };
    }

    const window = options.window || 10;
    const recent = records.slice(-window);
    const unhealthy = recent.filter(r => r.status === STATUSES.UNHEALTHY).length;
    const degraded = recent.filter(r => r.status === STATUSES.DEGRADED).length;

    const degradationRatio = (unhealthy + degraded) / recent.length;
    const isDegraded = degradationRatio >= 0.5;

    return {
        entityId,
        degraded: isDegraded,
        ratio: degradationRatio,
        unhealthyCount: unhealthy,
        degradedCount: degraded,
        totalRecent: recent.length,
        reason: isDegraded ? `Degradation detected: ${(degradationRatio * 100).toFixed(0)}% of recent checks failed` : 'No degradation detected',
        window
    };
}

function generateHealthChecksum() {
    if (healthStore.length === 0) {
        return generateChecksum('empty');
    }
    const data = healthStore.map(r => ({ id: r.id, checksum: r.checksum }));
    return generateChecksum(JSON.stringify(data));
}

function getHealthIntegrity() {
    const checksum = generateHealthChecksum();
    const isValid = checksum === healthChecksum;

    return {
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine',
        checksum,
        storedChecksum: healthChecksum,
        valid: isValid,
        totalRecords: healthStore.length
    };
}

function verifyHealthIntegrity() {
    const integrity = getHealthIntegrity();
    const failedRecords = healthStore
        .filter(record => {
            const { valid } = validateHealthRecord(record);
            return !valid;
        })
        .map(record => record.id);

    return {
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine',
        valid: integrity.valid && failedRecords.length === 0,
        checksumValid: integrity.valid,
        recordsValid: failedRecords.length === 0,
        failedRecords,
        totalRecords: healthStore.length
    };
}

function validateHealthHistory() {
    const errors = [];
    const warnings = [];

    for (const record of healthStore) {
        const validation = validateHealthRecord(record);
        if (!validation.valid) {
            errors.push({ id: record.id, errors: validation.errors });
        }
    }

    if (healthStore.length > retentionPolicy.maxRecords) {
        warnings.push(`Health history exceeds max records: ${healthStore.length} > ${retentionPolicy.maxRecords}`);
    }

    return {
        valid: errors.length === 0,
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine',
        totalRecords: healthStore.length,
        errors,
        warnings
    };
}

function exportHealthHistory(options = {}) {
    let records = healthStore;

    if (options.fromDate) {
        const from = new Date(options.fromDate);
        records = records.filter(r => new Date(r.timestamp) >= from);
    }

    if (options.toDate) {
        const to = new Date(options.toDate);
        records = records.filter(r => new Date(r.timestamp) <= to);
    }

    if (options.entity) {
        const entities = Array.isArray(options.entity) ? options.entity : [options.entity];
        records = records.filter(r => entities.includes(r.entity));
    }

    return {
        exportedAt: new Date().toISOString(),
        version: HEALTH_VERSION,
        generatedBy: 'secretIntelligenceModelRegistryEngine',
        manifest: {
            totalRecords: records.length,
            checksum: generateChecksum(JSON.stringify(records)),
            retention: retentionPolicy
        },
        records: deepClone(records)
    };
}

function importHealthHistory(payload, options = {}) {
    if (!payload || !payload.records || !Array.isArray(payload.records)) {
        throw new Error('Invalid health history payload: missing records array');
    }

    if (options.replace) {
        healthStore = [];
        healthChecksum = null;
    }

    const imported = [];
    for (const recordData of payload.records) {
        try {
            const record = createHealthRecord(recordData);
            healthStore.push(record);
            imported.push(record.id);
        } catch (e) {
            if (!options.ignoreErrors) {
                throw new Error(`Failed to import record: ${e.message}`);
            }
        }
    }

    healthChecksum = generateHealthChecksum();
    applyRetentionPolicy();

    return {
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine',
        imported: imported.length,
        total: healthStore.length,
        ids: imported
    };
}

function clearHealthHistory() {
    const count = healthStore.length;
    healthStore = [];
    healthChecksum = generateHealthChecksum();
    return {
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine',
        cleared: count
    };
}

function applyRetentionPolicy() {
    if (!retentionPolicy.enabled) return;

    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - retentionPolicy.days);

    healthStore = healthStore.filter(r => new Date(r.timestamp) >= cutoffDate);

    if (healthStore.length > retentionPolicy.maxRecords) {
        healthStore.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
        healthStore = healthStore.slice(-retentionPolicy.maxRecords);
    }

    healthChecksum = generateHealthChecksum();
}

function pruneHealthHistory(options = {}) {
    const before = healthStore.length;
    let cutoffDate;

    if (options.olderThan) {
        cutoffDate = new Date(options.olderThan);
    } else if (options.days) {
        cutoffDate = new Date();
        cutoffDate.setDate(cutoffDate.getDate() - options.days);
    } else {
        cutoffDate = new Date();
        cutoffDate.setDate(cutoffDate.getDate() - retentionPolicy.days);
    }

    healthStore = healthStore.filter(r => new Date(r.timestamp) >= cutoffDate);

    if (options.maxRecords && healthStore.length > options.maxRecords) {
        healthStore.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
        healthStore = healthStore.slice(-options.maxRecords);
    }

    healthChecksum = generateHealthChecksum();
    const after = healthStore.length;

    return {
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine',
        pruned: before - after,
        remaining: after,
        cutoffDate: cutoffDate.toISOString()
    };
}

function getHealthRetentionPolicy() {
    return deepClone(retentionPolicy);
}

function setHealthRetentionPolicy(policy) {
    if (policy.days !== undefined && (typeof policy.days !== 'number' || policy.days < 1)) {
        throw new Error('retention days must be a positive number');
    }

    if (policy.maxRecords !== undefined && (typeof policy.maxRecords !== 'number' || policy.maxRecords < 10)) {
        throw new Error('max records must be at least 10');
    }

    if (policy.enabled !== undefined && typeof policy.enabled !== 'boolean') {
        throw new Error('enabled must be a boolean');
    }

    retentionPolicy = {
        days: policy.days !== undefined ? policy.days : retentionPolicy.days,
        maxRecords: policy.maxRecords !== undefined ? policy.maxRecords : retentionPolicy.maxRecords,
        enabled: policy.enabled !== undefined ? policy.enabled : retentionPolicy.enabled
    };

    applyRetentionPolicy();

    return {
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine',
        policy: deepClone(retentionPolicy)
    };
}

function resetHealthRetentionPolicy() {
    const previous = deepClone(retentionPolicy);
    retentionPolicy = {
        days: DEFAULT_RETENTION_DAYS,
        maxRecords: DEFAULT_MAX_RECORDS,
        enabled: true
    };

    applyRetentionPolicy();

    return {
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine',
        previous,
        current: deepClone(retentionPolicy)
    };
}

function getHealthManifest() {
    const summary = getHealthSummary();
    const integrity = getHealthIntegrity();

    return {
        version: HEALTH_VERSION,
        historyVersion: HEALTH_VERSION,
        retentionVersion: RETENTION_VERSION,
        generatedAt: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine',
        totalRecords: summary.totalRecords,
        checksum: integrity.checksum,
        storedChecksum: integrity.storedChecksum,
        integrityValid: integrity.valid,
        retention: retentionPolicy,
        uniqueEntities: summary.uniqueEntities,
        latestRecord: summary.latestRecord
    };
}

module.exports = {
    recordHealthCheck,
    createHealthRecord,
    getHealthHistory,
    getHealthRecord,
    getModelHealthStatus,
    getOverallHealth,
    getRegistryHealthStatus,
    getEngineHealthStatus,
    getDependencyHealthStatus,
    getSeedHealthStatus,
    getCertificationHealthStatus,
    getGraphHealthStatus,
    getDiscoveryHealthStatus,
    getStatisticsHealthStatus,
    getAuditHealthStatus,
    getReadinessStatus,
    getLivenessStatus,
    getHealthSummary,
    getHealthStatistics,
    getHealthTimeline,
    getHealthIssues,
    getDegradedComponents,
    getUnhealthyComponents,
    calculateHealthScore,
    detectHealthDegradation,
    validateHealthRecord,
    validateHealthHistory,
    verifyHealthIntegrity,
    generateHealthChecksum,
    exportHealthHistory,
    importHealthHistory,
    clearHealthHistory,
    pruneHealthHistory,
    getHealthRetentionPolicy,
    setHealthRetentionPolicy,
    resetHealthRetentionPolicy,
    getHealthManifest
};