/**
 * Secret Intelligence Model Registry Engine - Audit
 * W32 - Model Registry Engine - PRODUCTION FINAL
 */

const {
    deepClone,
    generateChecksum
} = require('./helpers');
const { REGISTRY_CONFIG } = require('./constants');

const DEFAULT_RETENTION_DAYS = REGISTRY_CONFIG.auditRetentionDays || 90;
const MAX_AUDIT_RECORDS = 10000;
const AUDIT_VERSION = '1.0.0';

const SEVERITIES = {
    INFO: 'info',
    WARNING: 'warning',
    ERROR: 'error',
    CRITICAL: 'critical'
};

const STATUSES = {
    SUCCESS: 'success',
    FAILURE: 'failure',
    PENDING: 'pending',
    SKIPPED: 'skipped'
};

const ENTITIES = {
    REGISTRY: 'registry',
    MODEL: 'model',
    CERTIFICATION: 'certification',
    SEARCH: 'search',
    GRAPH: 'graph',
    DISCOVERY: 'discovery',
    DASHBOARD: 'dashboard',
    REPORT: 'report',
    STATS: 'stats',
    ROUTER: 'router',
    SYSTEM: 'system',
    ADMIN: 'admin',
    SEED: 'seed',
    HEALTH: 'health'
};

let auditStore = [];
let auditChecksum = null;
let retentionPolicy = {
    days: DEFAULT_RETENTION_DAYS,
    maxRecords: MAX_AUDIT_RECORDS,
    enabled: true
};

function generateAuditId() {
    const timestamp = Date.now().toString(36);
    const random = generateChecksum(`${Date.now()}:${Math.random()}`).substring(0, 8);
    return `audit_${timestamp}_${random}`;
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

function validateAuditRecord(record) {
    const errors = [];

    if (!record.action || typeof record.action !== 'string') {
        errors.push('action is required and must be a string');
    }

    if (!record.entity || typeof record.entity !== 'string') {
        errors.push('entity is required and must be a string');
    }

    if (!record.entityId || typeof record.entityId !== 'string') {
        errors.push('entityId is required and must be a string');
    }

    if (!record.actor || typeof record.actor !== 'string') {
        errors.push('actor is required and must be a string');
    }

    if (record.severity && !Object.values(SEVERITIES).includes(record.severity)) {
        errors.push(`severity must be one of: ${Object.values(SEVERITIES).join(', ')}`);
    }

    if (record.status && !Object.values(STATUSES).includes(record.status)) {
        errors.push(`status must be one of: ${Object.values(STATUSES).join(', ')}`);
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

function createAuditRecord(entry) {
    const record = {
        id: generateAuditId(),
        timestamp: entry.timestamp || new Date().toISOString(),
        action: entry.action,
        entity: entry.entity,
        entityId: entry.entityId,
        actor: entry.actor || 'system',
        severity: entry.severity || SEVERITIES.INFO,
        status: entry.status || STATUSES.SUCCESS,
        metadata: entry.metadata || {},
        changes: entry.changes || null,
        previousValue: entry.previousValue || null,
        newValue: entry.newValue || null,
        reason: entry.reason || null,
        source: entry.source || 'audit',
        version: AUDIT_VERSION
    };

    const validation = validateAuditRecord(record);
    if (!validation.valid) {
        throw new Error(`Invalid audit record: ${validation.errors.join(', ')}`);
    }

    const recordCopy = { ...record };
    delete recordCopy.checksum;
    record.checksum = generateChecksum(JSON.stringify(recordCopy));

    return deepFreeze(record);
}

function auditLog(entry) {
    const record = createAuditRecord(entry);
    auditStore.push(record);
    auditChecksum = generateAuditChecksum();
    applyRetentionPolicy();
    return deepClone(record);
}

function getAuditLogs(options = {}) {
    let logs = [...auditStore];

    if (options.action) {
        const actions = Array.isArray(options.action) ? options.action : [options.action];
        logs = logs.filter(l => actions.includes(l.action));
    }

    if (options.entity) {
        const entities = Array.isArray(options.entity) ? options.entity : [options.entity];
        logs = logs.filter(l => entities.includes(l.entity));
    }

    if (options.entityId) {
        const ids = Array.isArray(options.entityId) ? options.entityId : [options.entityId];
        logs = logs.filter(l => ids.includes(l.entityId));
    }

    if (options.actor) {
        const actors = Array.isArray(options.actor) ? options.actor : [options.actor];
        logs = logs.filter(l => actors.includes(l.actor));
    }

    if (options.severity) {
        const severities = Array.isArray(options.severity) ? options.severity : [options.severity];
        logs = logs.filter(l => severities.includes(l.severity));
    }

    if (options.status) {
        const statuses = Array.isArray(options.status) ? options.status : [options.status];
        logs = logs.filter(l => statuses.includes(l.status));
    }

    if (options.fromDate) {
        const from = new Date(options.fromDate);
        logs = logs.filter(l => new Date(l.timestamp) >= from);
    }

    if (options.toDate) {
        const to = new Date(options.toDate);
        logs = logs.filter(l => new Date(l.timestamp) <= to);
    }

    logs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    if (options.limit) {
        const offset = options.offset || 0;
        logs = logs.slice(offset, offset + options.limit);
    }

    return deepClone(logs);
}

function getAuditLog(id) {
    const record = auditStore.find(l => l.id === id);
    return record ? deepClone(record) : null;
}

function searchAuditLogs(query, options = {}) {
    if (!query || typeof query !== 'string') {
        return [];
    }

    const searchTerm = query.toLowerCase().trim();
    let logs = auditStore.filter(l => {
        const actionMatch = l.action && l.action.toLowerCase().includes(searchTerm);
        const entityMatch = l.entity && l.entity.toLowerCase().includes(searchTerm);
        const entityIdMatch = l.entityId && l.entityId.toLowerCase().includes(searchTerm);
        const actorMatch = l.actor && l.actor.toLowerCase().includes(searchTerm);
        const statusMatch = l.status && l.status.toLowerCase().includes(searchTerm);
        const severityMatch = l.severity && l.severity.toLowerCase().includes(searchTerm);
        const metadataMatch = l.metadata && JSON.stringify(l.metadata).toLowerCase().includes(searchTerm);
        const reasonMatch = l.reason && l.reason.toLowerCase().includes(searchTerm);

        return actionMatch || entityMatch || entityIdMatch || actorMatch ||
               statusMatch || severityMatch || metadataMatch || reasonMatch;
    });

    logs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    if (options.limit) {
        const offset = options.offset || 0;
        logs = logs.slice(offset, offset + options.limit);
    }

    return deepClone(logs);
}

function filterAuditLogs(filterFn, options = {}) {
    if (typeof filterFn !== 'function') {
        throw new Error('filterFn must be a function');
    }

    let logs = auditStore.filter(filterFn);
    logs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    if (options.limit) {
        const offset = options.offset || 0;
        logs = logs.slice(offset, offset + options.limit);
    }

    return deepClone(logs);
}

function getAuditSummary() {
    const total = auditStore.length;
    const latest = auditStore.length > 0 ? auditStore[auditStore.length - 1] : null;
    const earliest = auditStore.length > 0 ? auditStore[0] : null;

    const actions = new Set(auditStore.map(l => l.action));
    const entities = new Set(auditStore.map(l => l.entity));
    const actors = new Set(auditStore.map(l => l.actor));

    const severityCounts = {};
    for (const severity of Object.values(SEVERITIES)) {
        severityCounts[severity] = auditStore.filter(l => l.severity === severity).length;
    }

    const statusCounts = {};
    for (const status of Object.values(STATUSES)) {
        statusCounts[status] = auditStore.filter(l => l.status === status).length;
    }

    return {
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine',
        total,
        latestEvent: latest ? {
            id: latest.id,
            action: latest.action,
            entity: latest.entity,
            timestamp: latest.timestamp
        } : null,
        earliestEvent: earliest ? {
            id: earliest.id,
            action: earliest.action,
            entity: earliest.entity,
            timestamp: earliest.timestamp
        } : null,
        uniqueActions: actions.size,
        uniqueEntities: entities.size,
        uniqueActors: actors.size,
        severityCounts,
        statusCounts,
        retention: retentionPolicy
    };
}

function getAuditStatistics() {
    const actionDistribution = {};
    const entityDistribution = {};
    const actorDistribution = {};
    const severityDistribution = {};
    const statusDistribution = {};

    for (const record of auditStore) {
        actionDistribution[record.action] = (actionDistribution[record.action] || 0) + 1;
        entityDistribution[record.entity] = (entityDistribution[record.entity] || 0) + 1;
        actorDistribution[record.actor] = (actorDistribution[record.actor] || 0) + 1;
        severityDistribution[record.severity] = (severityDistribution[record.severity] || 0) + 1;
        statusDistribution[record.status] = (statusDistribution[record.status] || 0) + 1;
    }

    const topActions = Object.entries(actionDistribution)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([action, count]) => ({ action, count }));

    const topEntities = Object.entries(entityDistribution)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([entity, count]) => ({ entity, count }));

    const topActors = Object.entries(actorDistribution)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([actor, count]) => ({ actor, count }));

    return {
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine',
        totalRecords: auditStore.length,
        actionDistribution,
        entityDistribution,
        actorDistribution,
        severityDistribution,
        statusDistribution,
        topActions,
        topEntities,
        topActors
    };
}

function getAuditTimeline() {
    const timeline = {};

    for (const record of auditStore) {
        const date = new Date(record.timestamp).toISOString().split('T')[0];
        if (!timeline[date]) {
            timeline[date] = { date, count: 0, records: [] };
        }
        timeline[date].count++;
        timeline[date].records.push({
            id: record.id,
            action: record.action,
            entity: record.entity,
            severity: record.severity,
            status: record.status,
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

function getAuditActions() {
    const actions = [...new Set(auditStore.map(l => l.action))];
    return deepClone(actions.sort());
}

function getAuditEntities() {
    const entities = [...new Set(auditStore.map(l => l.entity))];
    return deepClone(entities.sort());
}

function getAuditActors() {
    const actors = [...new Set(auditStore.map(l => l.actor))];
    return deepClone(actors.sort());
}

function getAuditSeverityBreakdown() {
    const breakdown = {};
    for (const severity of Object.values(SEVERITIES)) {
        breakdown[severity] = auditStore.filter(l => l.severity === severity).length;
    }
    return deepClone(breakdown);
}

function getAuditStatusBreakdown() {
    const breakdown = {};
    for (const status of Object.values(STATUSES)) {
        breakdown[status] = auditStore.filter(l => l.status === status).length;
    }
    return deepClone(breakdown);
}

function generateAuditChecksum() {
    if (auditStore.length === 0) {
        return generateChecksum('empty');
    }
    const data = auditStore.map(l => ({ id: l.id, checksum: l.checksum }));
    return generateChecksum(JSON.stringify(data));
}

function getAuditIntegrity() {
    const checksum = generateAuditChecksum();
    const isValid = checksum === auditChecksum;

    return {
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine',
        checksum,
        storedChecksum: auditChecksum,
        valid: isValid,
        totalRecords: auditStore.length
    };
}

function verifyAuditIntegrity() {
    const integrity = getAuditIntegrity();
    const failedRecords = auditStore
        .filter(record => {
            const { valid } = validateAuditRecord(record);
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
        totalRecords: auditStore.length
    };
}

function validateAuditLogs() {
    const errors = [];
    const warnings = [];

    for (const record of auditStore) {
        const validation = validateAuditRecord(record);
        if (!validation.valid) {
            errors.push({ id: record.id, errors: validation.errors });
        }
    }

    if (auditStore.length > MAX_AUDIT_RECORDS) {
        warnings.push(`Audit log exceeds max records: ${auditStore.length} > ${MAX_AUDIT_RECORDS}`);
    }

    return {
        valid: errors.length === 0,
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine',
        totalRecords: auditStore.length,
        errors,
        warnings
    };
}

function exportAuditLogs(options = {}) {
    let records = auditStore;

    if (options.fromDate) {
        const from = new Date(options.fromDate);
        records = records.filter(l => new Date(l.timestamp) >= from);
    }

    if (options.toDate) {
        const to = new Date(options.toDate);
        records = records.filter(l => new Date(l.timestamp) <= to);
    }

    if (options.action) {
        const actions = Array.isArray(options.action) ? options.action : [options.action];
        records = records.filter(l => actions.includes(l.action));
    }

    if (options.entity) {
        const entities = Array.isArray(options.entity) ? options.entity : [options.entity];
        records = records.filter(l => entities.includes(l.entity));
    }

    return {
        exportedAt: new Date().toISOString(),
        version: AUDIT_VERSION,
        generatedBy: 'secretIntelligenceModelRegistryEngine',
        manifest: {
            totalRecords: records.length,
            checksum: generateChecksum(JSON.stringify(records)),
            retention: retentionPolicy
        },
        records: deepClone(records)
    };
}

function importAuditLogs(payload, options = {}) {
    if (!payload || !payload.records || !Array.isArray(payload.records)) {
        throw new Error('Invalid audit log payload: missing records array');
    }

    if (options.replace) {
        auditStore = [];
        auditChecksum = null;
    }

    const imported = [];
    for (const recordData of payload.records) {
        try {
            const record = createAuditRecord(recordData);
            auditStore.push(record);
            imported.push(record.id);
        } catch (e) {
            if (!options.ignoreErrors) {
                throw new Error(`Failed to import record: ${e.message}`);
            }
        }
    }

    auditChecksum = generateAuditChecksum();
    applyRetentionPolicy();

    return {
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine',
        imported: imported.length,
        total: auditStore.length,
        ids: imported
    };
}

function clearAuditLogs() {
    const count = auditStore.length;
    auditStore = [];
    auditChecksum = generateAuditChecksum();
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

    auditStore = auditStore.filter(l => new Date(l.timestamp) >= cutoffDate);

    if (auditStore.length > retentionPolicy.maxRecords) {
        auditStore.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
        auditStore = auditStore.slice(-retentionPolicy.maxRecords);
    }

    auditChecksum = generateAuditChecksum();
}

function pruneAuditLogs(options = {}) {
    const before = auditStore.length;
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

    auditStore = auditStore.filter(l => new Date(l.timestamp) >= cutoffDate);

    if (options.maxRecords && auditStore.length > options.maxRecords) {
        auditStore.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
        auditStore = auditStore.slice(-options.maxRecords);
    }

    auditChecksum = generateAuditChecksum();
    const after = auditStore.length;

    return {
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine',
        pruned: before - after,
        remaining: after,
        cutoffDate: cutoffDate.toISOString()
    };
}

function getAuditRetentionPolicy() {
    return deepClone(retentionPolicy);
}

function setAuditRetentionPolicy(policy) {
    if (policy.days !== undefined && (typeof policy.days !== 'number' || policy.days < 1)) {
        throw new Error('retention days must be a positive number');
    }

    if (policy.maxRecords !== undefined && (typeof policy.maxRecords !== 'number' || policy.maxRecords < 100)) {
        throw new Error('max records must be at least 100');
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

function resetAuditRetentionPolicy() {
    const previous = deepClone(retentionPolicy);
    retentionPolicy = {
        days: DEFAULT_RETENTION_DAYS,
        maxRecords: MAX_AUDIT_RECORDS,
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

function getAuditHealth() {
    const integrity = verifyAuditIntegrity();
    const validation = validateAuditLogs();
    const summary = getAuditSummary();

    const isHealthy = integrity.valid && validation.valid && summary.total > 0;
    const isDegraded = integrity.valid && validation.valid && summary.total === 0;
    const isUnhealthy = !integrity.valid || !validation.valid;

    let status = 'healthy';
    let issues = [];

    if (isUnhealthy) {
        status = 'unhealthy';
        if (!integrity.valid) {
            issues.push('Integrity check failed');
        }
        if (!validation.valid) {
            issues.push('Validation failed');
        }
    } else if (isDegraded) {
        status = 'degraded';
        issues.push('No audit records found');
    }

    if (summary.total > retentionPolicy.maxRecords) {
        status = 'degraded';
        issues.push(`Audit log exceeds max records: ${summary.total} > ${retentionPolicy.maxRecords}`);
    }

    return {
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine',
        status,
        issues,
        totalRecords: summary.total,
        integrity: {
            valid: integrity.valid,
            checksumValid: integrity.checksumValid,
            recordsValid: integrity.recordsValid
        },
        validation: {
            valid: validation.valid,
            errors: validation.errors.length,
            warnings: validation.warnings.length
        },
        retention: retentionPolicy
    };
}

function getAuditManifest() {
    const summary = getAuditSummary();
    const integrity = getAuditIntegrity();

    return {
        version: AUDIT_VERSION,
        generatedAt: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine',
        totalRecords: summary.total,
        checksum: integrity.checksum,
        storedChecksum: integrity.storedChecksum,
        integrityValid: integrity.valid,
        retention: retentionPolicy,
        uniqueActions: summary.uniqueActions,
        uniqueEntities: summary.uniqueEntities,
        uniqueActors: summary.uniqueActors,
        earliestEvent: summary.earliestEvent,
        latestEvent: summary.latestEvent
    };
}

module.exports = {
    SEVERITIES,
    STATUSES,
    ENTITIES,
    auditLog,
    createAuditRecord,
    getAuditLogs,
    getAuditLog,
    searchAuditLogs,
    filterAuditLogs,
    getAuditSummary,
    getAuditStatistics,
    getAuditTimeline,
    getAuditActions,
    getAuditEntities,
    getAuditActors,
    getAuditSeverityBreakdown,
    getAuditStatusBreakdown,
    getAuditIntegrity,
    verifyAuditIntegrity,
    validateAuditRecord,
    validateAuditLogs,
    exportAuditLogs,
    importAuditLogs,
    clearAuditLogs,
    pruneAuditLogs,
    getAuditRetentionPolicy,
    setAuditRetentionPolicy,
    resetAuditRetentionPolicy,
    generateAuditChecksum,
    getAuditHealth,
    getAuditManifest
};