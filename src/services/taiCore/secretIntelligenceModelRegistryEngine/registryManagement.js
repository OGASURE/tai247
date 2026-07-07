/**
 * Secret Intelligence Model Registry Engine - Registry Management
 * W32 - Model Registry Engine - PRODUCTION FINAL
 */

const registry = require('./registry');
const report = require('./report');
const stats = require('./stats');
const {
    deepClone,
    generateChecksum
} = require('./helpers');
const { REGISTRY_CONFIG } = require('./constants');

let adminConfig = {
    maxModels: REGISTRY_CONFIG.maxModels,
    requireCertification: REGISTRY_CONFIG.requireCertification,
    allowDuplicateProviders: REGISTRY_CONFIG.allowDuplicateProviders,
    enforceVersioning: REGISTRY_CONFIG.enforceVersioning,
    autoDiscover: REGISTRY_CONFIG.autoDiscover,
    backupInterval: REGISTRY_CONFIG.backupInterval,
    maxBackups: REGISTRY_CONFIG.maxBackups,
    computeChecksum: REGISTRY_CONFIG.computeChecksum,
    verifyOnLoad: REGISTRY_CONFIG.verifyOnLoad,
    verifyOnSave: REGISTRY_CONFIG.verifyOnSave
};

const maintenanceHistory = [];
const MAX_HISTORY = 100;
let adminLocks = [];

function getAdminConfig() {
    return deepClone(adminConfig);
}

function updateAdminConfig(updates) {
    const allowedKeys = [
        'maxModels',
        'requireCertification',
        'allowDuplicateProviders',
        'enforceVersioning',
        'autoDiscover',
        'backupInterval',
        'maxBackups',
        'computeChecksum',
        'verifyOnLoad',
        'verifyOnSave'
    ];

    const errors = [];
    const applied = {};

    for (const key of allowedKeys) {
        if (updates[key] !== undefined) {
            if (key === 'maxModels' && (typeof updates[key] !== 'number' || updates[key] < 1)) {
                errors.push('maxModels must be a positive number');
                continue;
            }
            if (key === 'backupInterval' && (typeof updates[key] !== 'number' || updates[key] < 60000)) {
                errors.push('backupInterval must be at least 60000ms');
                continue;
            }
            if (key === 'maxBackups' && (typeof updates[key] !== 'number' || updates[key] < 1)) {
                errors.push('maxBackups must be a positive number');
                continue;
            }
            if (['requireCertification', 'allowDuplicateProviders', 'enforceVersioning', 'autoDiscover', 'computeChecksum', 'verifyOnLoad', 'verifyOnSave'].includes(key)) {
                if (typeof updates[key] !== 'boolean') {
                    errors.push(`${key} must be a boolean`);
                    continue;
                }
            }
            adminConfig[key] = updates[key];
            applied[key] = updates[key];
        }
    }

    appendMaintenanceHistory('updateAdminConfig', { applied, errors });

    return {
        success: errors.length === 0,
        applied,
        errors,
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine'
    };
}

function resetAdminConfig() {
    const previous = deepClone(adminConfig);
    adminConfig = {
        maxModels: REGISTRY_CONFIG.maxModels,
        requireCertification: REGISTRY_CONFIG.requireCertification,
        allowDuplicateProviders: REGISTRY_CONFIG.allowDuplicateProviders,
        enforceVersioning: REGISTRY_CONFIG.enforceVersioning,
        autoDiscover: REGISTRY_CONFIG.autoDiscover,
        backupInterval: REGISTRY_CONFIG.backupInterval,
        maxBackups: REGISTRY_CONFIG.maxBackups,
        computeChecksum: REGISTRY_CONFIG.computeChecksum,
        verifyOnLoad: REGISTRY_CONFIG.verifyOnLoad,
        verifyOnSave: REGISTRY_CONFIG.verifyOnSave
    };

    appendMaintenanceHistory('resetAdminConfig', { previous, current: deepClone(adminConfig) });

    return {
        success: true,
        previous,
        current: deepClone(adminConfig),
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine'
    };
}

async function getRegistryManagementSummary() {
    const [manifest, health, statsData, validationResult, locks] = await Promise.all([
        registry.getRegistryManifest(),
        registry.getRegistryHealth(),
        registry.getRegistryStatistics(),
        registry.validateRegistry(),
        getRegistryLocks()
    ]);

    return {
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine',
        manifest: {
            version: manifest.version,
            schemaVersion: manifest.schemaVersion,
            registryVersion: manifest.registryVersion,
            migrationVersion: manifest.migrationVersion,
            updatedAt: manifest.updatedAt,
            totalModels: manifest.totalModels,
            totalBackups: manifest.totalBackups,
            checksum: manifest.checksum
        },
        health: {
            status: health.status,
            issues: health.issues
        },
        validation: {
            valid: validationResult.valid,
            issues: validationResult.issues,
            warnings: validationResult.warnings
        },
        statistics: {
            total: statsData.total,
            certified: statsData.certified,
            online: statsData.online,
            active: statsData.active,
            healthy: statsData.healthy
        },
        adminConfig: getAdminConfig(),
        activeLocks: locks.length,
        maintenanceHistory: maintenanceHistory.slice(-10),
        timestamp: new Date().toISOString()
    };
}

async function getRegistryManagementStatus() {
    const [manifest, health, validationResult, locks] = await Promise.all([
        registry.getRegistryManifest(),
        registry.getRegistryHealth(),
        registry.validateRegistry(),
        getRegistryLocks()
    ]);

    const isHealthy = health.status === 'healthy';
    const isValid = validationResult.valid;
    const isLocked = locks.length > 0;

    return {
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine',
        status: isHealthy && isValid ? 'operational' : 'degraded',
        healthy: isHealthy,
        valid: isValid,
        locked: isLocked,
        activeLocks: locks.length,
        totalModels: manifest.totalModels,
        issues: health.issues || [],
        validationIssues: validationResult.issues || []
    };
}

async function getRegistryManifest() {
    return deepClone(await registry.getRegistryManifest());
}

async function getRegistryHealth() {
    return deepClone(await registry.getRegistryHealth());
}

async function validateRegistry() {
    return deepClone(await registry.validateRegistry());
}

async function verifyRegistryIntegrity() {
    return deepClone(await registry.verifyRegistryIntegrity());
}

async function getRegistryChecksum() {
    return await registry.getRegistryChecksum();
}

async function getRegistryStatistics() {
    return deepClone(await registry.getRegistryStatistics());
}

async function exportRegistry(filePath) {
    return await registry.exportRegistry(filePath);
}

async function importRegistry(filePath) {
    appendMaintenanceHistory('importRegistry', { filePath });
    return await registry.importRegistry(filePath);
}

async function backupRegistry() {
    const result = await registry.backupRegistry();
    appendMaintenanceHistory('backupRegistry', { backupPath: result });
    return result;
}

async function restoreRegistry(backupFile) {
    appendMaintenanceHistory('restoreRegistry', { backupFile });
    return await registry.restoreRegistry(backupFile);
}

async function listBackups() {
    return deepClone(await registry.listBackups());
}

async function clearRegistryCache() {
    return await registry.clearCache();
}

async function clearAllCaches() {
    const registryResult = await registry.clearCache();
    const reportResult = report.clearReportCache ? await report.clearReportCache() : { cleared: true };
    const statsResult = stats.clearStatisticsCache ? await stats.clearStatisticsCache() : { cleared: true };

    appendMaintenanceHistory('clearAllCaches', {});
    return {
        success: true,
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine',
        registry: registryResult,
        report: reportResult,
        stats: statsResult
    };
}

async function generateRegistryReport(options = {}) {
    return deepClone(await report.generateReport(options));
}

async function generateRegistryDashboard() {
    const [manifest, health, statsData, validationResult] = await Promise.all([
        registry.getRegistryManifest(),
        registry.getRegistryHealth(),
        registry.getRegistryStatistics(),
        registry.validateRegistry()
    ]);

    return {
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine',
        manifest: {
            version: manifest.version,
            schemaVersion: manifest.schemaVersion,
            registryVersion: manifest.registryVersion,
            migrationVersion: manifest.migrationVersion,
            updatedAt: manifest.updatedAt,
            totalModels: manifest.totalModels,
            totalBackups: manifest.totalBackups,
            checksum: manifest.checksum
        },
        health: {
            status: health.status,
            metrics: health.metrics,
            issues: health.issues
        },
        validation: {
            valid: validationResult.valid,
            issues: validationResult.issues,
            warnings: validationResult.warnings
        },
        statistics: statsData,
        adminConfig: getAdminConfig()
    };
}

async function generateRegistrySnapshot() {
    const [manifest, health, statsData, validationResult] = await Promise.all([
        registry.getRegistryManifest(),
        registry.getRegistryHealth(),
        registry.getRegistryStatistics(),
        registry.validateRegistry()
    ]);

    const snapshot = {
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine',
        snapshotId: generateChecksum(`${Date.now()}:${Math.random()}`).substring(0, 16),
        manifest: {
            version: manifest.version,
            schemaVersion: manifest.schemaVersion,
            registryVersion: manifest.registryVersion,
            migrationVersion: manifest.migrationVersion,
            updatedAt: manifest.updatedAt,
            totalModels: manifest.totalModels,
            totalBackups: manifest.totalBackups,
            checksum: manifest.checksum
        },
        health: {
            status: health.status,
            metrics: health.metrics,
            issues: health.issues
        },
        validation: {
            valid: validationResult.valid,
            issues: validationResult.issues,
            warnings: validationResult.warnings
        },
        statistics: statsData,
        adminConfig: getAdminConfig()
    };

    appendMaintenanceHistory('generateRegistrySnapshot', { snapshotId: snapshot.snapshotId });
    return snapshot;
}

async function compareRegistrySnapshots(snapshot1, snapshot2) {
    const differences = {
        totalModels: {
            before: snapshot1.manifest.totalModels || 0,
            after: snapshot2.manifest.totalModels || 0,
            change: (snapshot2.manifest.totalModels || 0) - (snapshot1.manifest.totalModels || 0)
        },
        checksum: {
            before: snapshot1.manifest.checksum || null,
            after: snapshot2.manifest.checksum || null,
            changed: snapshot1.manifest.checksum !== snapshot2.manifest.checksum
        },
        healthStatus: {
            before: snapshot1.health.status || 'unknown',
            after: snapshot2.health.status || 'unknown',
            changed: snapshot1.health.status !== snapshot2.health.status
        },
        registryVersion: {
            before: snapshot1.manifest.registryVersion || 'unknown',
            after: snapshot2.manifest.registryVersion || 'unknown',
            changed: snapshot1.manifest.registryVersion !== snapshot2.manifest.registryVersion
        },
        schemaVersion: {
            before: snapshot1.manifest.schemaVersion || 'unknown',
            after: snapshot2.manifest.schemaVersion || 'unknown',
            changed: snapshot1.manifest.schemaVersion !== snapshot2.manifest.schemaVersion
        },
        certifiedCount: {
            before: snapshot1.statistics.certified || 0,
            after: snapshot2.statistics.certified || 0,
            change: (snapshot2.statistics.certified || 0) - (snapshot1.statistics.certified || 0)
        },
        onlineCount: {
            before: snapshot1.statistics.online || 0,
            after: snapshot2.statistics.online || 0,
            change: (snapshot2.statistics.online || 0) - (snapshot1.statistics.online || 0)
        }
    };

    return {
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine',
        snapshot1Id: snapshot1.snapshotId || 'unknown',
        snapshot2Id: snapshot2.snapshotId || 'unknown',
        snapshot1Timestamp: snapshot1.timestamp,
        snapshot2Timestamp: snapshot2.timestamp,
        differences,
        hasChanges: Object.values(differences).some(d => d.changed !== undefined ? d.changed : d.change !== 0)
    };
}

async function runRegistryMaintenance(options = {}) {
    const actions = [];
    const errors = [];

    try {
        if (options.validate !== false) {
            const validationResult = await registry.validateRegistry();
            actions.push({ action: 'validate', result: validationResult.valid ? 'success' : 'warning', details: validationResult.issues });
            if (!validationResult.valid) {
                errors.push(`Validation failed: ${validationResult.issues.join(', ')}`);
            }
        }

        if (options.verifyIntegrity !== false) {
            const integrityResult = await registry.verifyRegistryIntegrity();
            actions.push({ action: 'verifyIntegrity', result: integrityResult.valid ? 'success' : 'warning', details: integrityResult.issues });
            if (!integrityResult.valid) {
                errors.push(`Integrity check failed: ${integrityResult.issues.join(', ')}`);
            }
        }

        if (options.optimize !== false) {
            const optimizeResult = await registry.optimizeRegistry();
            actions.push({ action: 'optimize', result: 'success' });
        }

        if (options.compact !== false) {
            const compactResult = await registry.compactRegistry();
            actions.push({ action: 'compact', result: 'success' });
        }

        if (options.rebuildIndexes !== false) {
            const indexes = await registry.rebuildIndexes();
            actions.push({ action: 'rebuildIndexes', result: 'success' });
        }

        if (options.rebuildChecksums !== false) {
            const checksums = await registry.rebuildChecksums();
            actions.push({ action: 'rebuildChecksums', result: 'success', details: { updated: checksums.updated } });
        }

        if (options.backup !== false) {
            const backupPath = await registry.backupRegistry();
            actions.push({ action: 'backup', result: 'success', details: { backupPath } });
        }

        if (options.repair !== false) {
            const repairResult = await registry.repairRegistry();
            actions.push({ action: 'repair', result: repairResult.success ? 'success' : 'warning', details: repairResult.repairs });
            if (!repairResult.success) {
                errors.push(`Repair failed: ${repairResult.repairs.join(', ')}`);
            }
        }

        appendMaintenanceHistory('runRegistryMaintenance', { options, actions, errors });

        return {
            success: errors.length === 0,
            timestamp: new Date().toISOString(),
            generatedBy: 'secretIntelligenceModelRegistryEngine',
            actions,
            errors,
            hasWarnings: actions.some(a => a.result === 'warning')
        };
    } catch (e) {
        appendMaintenanceHistory('runRegistryMaintenance', { options, error: e.message });
        return {
            success: false,
            timestamp: new Date().toISOString(),
            generatedBy: 'secretIntelligenceModelRegistryEngine',
            actions,
            errors: [...errors, e.message]
        };
    }
}

async function optimizeRegistry() {
    const result = await registry.optimizeRegistry();
    appendMaintenanceHistory('optimizeRegistry', { result: result.manifest || result });
    return deepClone(result);
}

async function compactRegistry() {
    const result = await registry.compactRegistry();
    appendMaintenanceHistory('compactRegistry', { result: result.manifest || result });
    return deepClone(result);
}

async function repairRegistry() {
    const result = await registry.repairRegistry();
    appendMaintenanceHistory('repairRegistry', { repairs: result.repairs });
    return deepClone(result);
}

async function rebuildRegistryIndexes() {
    const result = await registry.rebuildIndexes();
    appendMaintenanceHistory('rebuildRegistryIndexes', { totalModels: result.totalModels });
    return deepClone(result);
}

async function rebuildRegistryChecksums() {
    const result = await registry.rebuildChecksums();
    appendMaintenanceHistory('rebuildRegistryChecksums', { updated: result.updated, total: result.total });
    return deepClone(result);
}

async function migrateRegistry(migrationId, migrationFn, description = '') {
    const result = await registry.migrateRegistry(migrationId, migrationFn, description);
    appendMaintenanceHistory('migrateRegistry', { migrationId, description, success: result.success });
    return deepClone(result);
}

async function synchronizeRegistry() {
    const result = await registry.synchronizeRegistry();
    appendMaintenanceHistory('synchronizeRegistry', {});
    return deepClone(result);
}

function lockRegistry(lockData) {
    const lockId = generateChecksum(`${Date.now()}:${Math.random()}`).substring(0, 16);
    const lock = {
        lockId,
        reason: lockData.reason || 'Administrative lock',
        owner: lockData.owner || 'system',
        createdAt: new Date().toISOString(),
        expiresAt: lockData.ttl ? new Date(Date.now() + lockData.ttl).toISOString() : null
    };

    adminLocks.push(lock);
    cleanExpiredLocks();

    appendMaintenanceHistory('lockRegistry', { lockId, reason: lock.reason, owner: lock.owner });

    return {
        success: true,
        lock: deepClone(lock),
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine'
    };
}

function unlockRegistry(lockId) {
    const index = adminLocks.findIndex(l => l.lockId === lockId);
    if (index === -1) {
        return {
            success: false,
            error: `Lock with ID "${lockId}" not found`,
            timestamp: new Date().toISOString(),
            generatedBy: 'secretIntelligenceModelRegistryEngine'
        };
    }

    const removed = adminLocks.splice(index, 1)[0];
    appendMaintenanceHistory('unlockRegistry', { lockId, removed });

    return {
        success: true,
        removed: deepClone(removed),
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine'
    };
}

function getRegistryLocks() {
    cleanExpiredLocks();
    return deepClone(adminLocks);
}

function cleanExpiredLocks() {
    const now = Date.now();
    adminLocks = adminLocks.filter(lock => {
        if (!lock.expiresAt) return true;
        return new Date(lock.expiresAt).getTime() > now;
    });
}

function getMaintenanceHistory() {
    return deepClone(maintenanceHistory);
}

function clearMaintenanceHistory() {
    const cleared = maintenanceHistory.length;
    maintenanceHistory.length = 0;
    return {
        success: true,
        cleared,
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine'
    };
}

function appendMaintenanceHistory(action, details = {}) {
    maintenanceHistory.push({
        action,
        details,
        timestamp: new Date().toISOString()
    });
    if (maintenanceHistory.length > MAX_HISTORY) {
        maintenanceHistory.splice(0, maintenanceHistory.length - MAX_HISTORY);
    }
}

module.exports = {
    getAdminConfig,
    updateAdminConfig,
    resetAdminConfig,
    getRegistryManagementSummary,
    getRegistryManagementStatus,
    getRegistryManifest,
    getRegistryHealth,
    validateRegistry,
    verifyRegistryIntegrity,
    getRegistryChecksum,
    getRegistryStatistics,
    exportRegistry,
    importRegistry,
    backupRegistry,
    restoreRegistry,
    listBackups,
    clearRegistryCache,
    clearAllCaches,
    generateRegistryReport,
    generateRegistryDashboard,
    generateRegistrySnapshot,
    compareRegistrySnapshots,
    runRegistryMaintenance,
    optimizeRegistry,
    compactRegistry,
    repairRegistry,
    rebuildRegistryIndexes,
    rebuildRegistryChecksums,
    migrateRegistry,
    synchronizeRegistry,
    lockRegistry,
    unlockRegistry,
    getRegistryLocks,
    getMaintenanceHistory,
    clearMaintenanceHistory
};