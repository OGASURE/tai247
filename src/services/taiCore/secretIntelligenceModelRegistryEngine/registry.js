/**
 * Secret Intelligence Model Registry Engine - Registry
 * W32 - Model Registry Engine - PRODUCTION FINAL
 */

const storage = require('./storage');
const model = require('./model');
const { REGISTRY_CONFIG } = require('./constants');
const {
    validateRegistrySchema,
    validateRegistryVersion,
    validateModel
} = require('./validation');

async function getRegistry() {
    return await storage.loadRegistry();
}

async function initializeRegistry(options = {}) {
    await storage.initializeStorage();
    
    if (options.seed !== false) {
        const models = await storage.getModels();
        if (models.length === 0) {
            const { getActiveSeedModels, getCertifiedSeedModels } = require('./seeds');
            const seeds = options.certified ? getCertifiedSeedModels() : getActiveSeedModels();
            for (const seed of seeds) {
                try {
                    await model.registerModel(seed, 'system');
                } catch (e) {}
            }
        }
    }
    
    return await getRegistryManifest();
}

async function reloadRegistry() {
    storage.clearCache();
    return await storage.loadRegistry();
}

async function resetRegistry() {
    const emptyRegistry = {
        models: [],
        version: '1.0.0',
        schemaVersion: '1.0.0',
        registryVersion: '1.0.0',
        migrationVersion: '1.0.0',
        checksum: null,
        updatedAt: new Date().toISOString()
    };
    await storage.saveRegistry(emptyRegistry);
    storage.clearCache();
    return await storage.loadRegistry();
}

async function clearRegistry() {
    storage.clearCache();
    return { cleared: true, timestamp: new Date().toISOString() };
}

async function getRegistryManifest() {
    return await storage.getRegistryManifest();
}

async function getRegistryMetadata() {
    return await storage.loadMetadata();
}

async function updateRegistryMetadata(updates) {
    const metadata = await storage.loadMetadata();
    const updated = {
        ...metadata,
        ...updates,
        updatedAt: new Date().toISOString()
    };
    await storage.saveMetadata(updated);
    return updated;
}

async function getRegistryHealth() {
    const models = await storage.getModels();
    const manifest = await storage.getRegistryManifest();
    const integrity = await storage.verifyRegistryIntegrity();
    const validation = await validateRegistry();
    
    const online = models.filter(m => m.runtimeStatus === 'online').length;
    const certified = models.filter(m => m.certified).length;
    const healthy = models.filter(m => m.health >= 70).length;
    const active = models.filter(m => m.status === 'active').length;
    const deprecated = models.filter(m => m.status === 'deprecated').length;
    
    const issues = [];
    if (!integrity) {
        issues.push('Registry integrity check failed');
    }
    if (!validation.valid) {
        issues.push(`Registry validation failed: ${validation.issues.join(', ')}`);
    }
    
    const status = issues.length === 0 ? 'healthy' : 'degraded';
    
    return {
        status,
        timestamp: new Date().toISOString(),
        metrics: {
            totalModels: models.length,
            online,
            certified,
            healthy,
            active,
            deprecated,
            offline: models.filter(m => m.runtimeStatus === 'offline').length,
            degraded: models.filter(m => m.runtimeStatus === 'degraded').length,
            maintenance: models.filter(m => m.runtimeStatus === 'maintenance').length
        },
        manifest: {
            version: manifest.version,
            schemaVersion: manifest.schemaVersion,
            registryVersion: manifest.registryVersion,
            migrationVersion: manifest.migrationVersion,
            updatedAt: manifest.updatedAt,
            totalModels: manifest.totalModels,
            lastBackup: manifest.lastBackup,
            totalBackups: manifest.totalBackups
        },
        integrity: {
            checksumValid: integrity,
            validationValid: validation.valid
        },
        issues
    };
}

async function verifyRegistryIntegrity() {
    const integrityResult = await storage.verifyRegistryIntegrity();
    const validationResult = await validateRegistry();
    
    return {
        valid: integrityResult && validationResult.valid,
        checksumValid: integrityResult,
        validationValid: validationResult.valid,
        issues: validationResult.issues || [],
        timestamp: new Date().toISOString()
    };
}

async function exportRegistry(filePath) {
    return await storage.exportRegistry(filePath);
}

async function importRegistry(filePath) {
    await storage.importRegistry(filePath);
    storage.clearCache();
    return await getRegistryManifest();
}

async function backupRegistry() {
    return await storage.backupRegistry();
}

async function restoreRegistry(backupFile) {
    await storage.restoreRegistry(backupFile);
    storage.clearCache();
    return await getRegistryManifest();
}

async function listBackups() {
    return await storage.listBackups();
}

async function clearCache() {
    storage.clearCache();
    return { cleared: true, timestamp: new Date().toISOString() };
}

async function getRegistryStatistics() {
    return await storage.getRegistryStatistics();
}

async function validateRegistry() {
    const registry = await storage.loadRegistry();
    const schemaValidation = validateRegistrySchema(registry);
    const versionValidation = validateRegistryVersion(registry);
    
    const issues = [];
    const warnings = [];
    
    if (!schemaValidation.valid) {
        issues.push(...schemaValidation.errors);
    }
    if (schemaValidation.warnings) {
        warnings.push(...schemaValidation.warnings);
    }
    if (!versionValidation.valid) {
        issues.push(...versionValidation.errors);
    }
    if (versionValidation.warnings) {
        warnings.push(...versionValidation.warnings);
    }
    
    const integrityValid = await storage.verifyRegistryIntegrity();
    if (!integrityValid) {
        issues.push('Registry checksum verification failed');
    }
    
    const models = registry.models || [];
    const ids = models.map(m => m.id);
    const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
    if (duplicates.length > 0) {
        issues.push(`Duplicate model IDs: ${duplicates.join(', ')}`);
    }
    
    for (const model of models) {
        const validation = validateModel(model, false);
        if (!validation.valid) {
            issues.push(`Model "${model.id}" validation failed: ${validation.errors.join(', ')}`);
        }
        if (validation.warnings && validation.warnings.length > 0) {
            warnings.push(`Model "${model.id}" warnings: ${validation.warnings.join(', ')}`);
        }
    }
    
    return {
        valid: issues.length === 0,
        timestamp: new Date().toISOString(),
        totalModels: models.length,
        issues,
        warnings,
        integrityValid,
        version: versionValidation,
        schema: schemaValidation
    };
}

async function getRegistryDiff(version1, version2, registry1Data, registry2Data) {
    if (!registry1Data || !registry2Data) {
        return {
            version1,
            version2,
            timestamp: new Date().toISOString(),
            error: 'Both registry objects must be provided',
            changes: []
        };
    }
    
    const models1 = registry1Data.models || [];
    const models2 = registry2Data.models || [];
    
    const ids1 = new Set(models1.map(m => m.id));
    const ids2 = new Set(models2.map(m => m.id));
    
    const added = models2.filter(m => !ids1.has(m.id)).map(m => m.id);
    const removed = models1.filter(m => !ids2.has(m.id)).map(m => m.id);
    const common = models1.filter(m => ids2.has(m.id));
    
    const changed = [];
    for (const model1 of common) {
        const model2 = models2.find(m => m.id === model1.id);
        if (model2 && JSON.stringify(model1) !== JSON.stringify(model2)) {
            changed.push({
                id: model1.id,
                name: model1.name,
                changes: Object.keys(model2).filter(key => 
                    JSON.stringify(model1[key]) !== JSON.stringify(model2[key])
                )
            });
        }
    }
    
    return {
        version1,
        version2,
        timestamp: new Date().toISOString(),
        summary: {
            totalAdded: added.length,
            totalRemoved: removed.length,
            totalChanged: changed.length,
            totalModels1: models1.length,
            totalModels2: models2.length
        },
        added,
        removed,
        changed
    };
}

async function getRegistryChecksum() {
    return await storage.getRegistryChecksum();
}

async function synchronizeRegistry() {
    const registry = await storage.loadRegistry();
    const metadata = await storage.loadMetadata();
    const stats = await storage.getRegistryStatistics();
    
    return {
        timestamp: new Date().toISOString(),
        registry: {
            version: registry.version,
            schemaVersion: registry.schemaVersion,
            registryVersion: registry.registryVersion,
            migrationVersion: registry.migrationVersion,
            updatedAt: registry.updatedAt,
            checksum: registry.checksum
        },
        metadata: {
            initializedAt: metadata.initializedAt,
            lastBackup: metadata.lastBackup,
            totalBackups: metadata.totalBackups,
            lastMigration: metadata.lastMigration,
            migrationCount: (metadata.migrationHistory || []).length
        },
        statistics: stats
    };
}

async function migrateRegistry(migrationId, migrationFn, description = '') {
    const registry = await storage.loadRegistry();
    const metadata = await storage.loadMetadata();
    
    const existingMigration = metadata.migrationHistory?.find(m => m.id === migrationId);
    if (existingMigration) {
        throw new Error(`Migration "${migrationId}" has already been applied`);
    }
    
    try {
        const result = await migrationFn(registry);
        await storage.saveRegistry(result);
        await storage.recordMigration(migrationId, description, { result: 'success' });
        storage.clearCache();
        return {
            success: true,
            migrationId,
            description,
            timestamp: new Date().toISOString()
        };
    } catch (e) {
        await storage.recordMigration(migrationId, description, { result: 'failed', error: e.message });
        throw e;
    }
}

async function optimizeRegistry() {
    const registry = await storage.loadRegistry();
    const models = registry.models || [];
    
    const optimized = {
        ...registry,
        models: models.map(m => {
            const sorted = { ...m };
            if (sorted.tags && Array.isArray(sorted.tags)) {
                sorted.tags = [...new Set(sorted.tags.filter(t => t && typeof t === 'string'))].sort();
            }
            if (sorted.dependencies && Array.isArray(sorted.dependencies)) {
                sorted.dependencies = [...new Set(sorted.dependencies.filter(d => d && typeof d === 'string'))].sort();
            }
            return sorted;
        })
    };
    
    await storage.saveRegistry(optimized);
    storage.clearCache();
    return await getRegistryManifest();
}

async function compactRegistry() {
    const registry = await storage.loadRegistry();
    const models = registry.models || [];
    
    const compacted = {
        ...registry,
        models: models.filter(m => m.status !== 'archived')
    };
    
    await storage.saveRegistry(compacted);
    storage.clearCache();
    return await getRegistryManifest();
}

async function rebuildIndexes() {
    const models = await storage.getModels();
    
    const indexes = {
        byProvider: {},
        byFamily: {},
        byStatus: {},
        byRuntimeStatus: {},
        byCategory: {},
        byModality: {}
    };
    
    for (const model of models) {
        if (model.provider) {
            if (!indexes.byProvider[model.provider]) indexes.byProvider[model.provider] = [];
            indexes.byProvider[model.provider].push(model.id);
        }
        if (model.family) {
            if (!indexes.byFamily[model.family]) indexes.byFamily[model.family] = [];
            indexes.byFamily[model.family].push(model.id);
        }
        if (model.status) {
            if (!indexes.byStatus[model.status]) indexes.byStatus[model.status] = [];
            indexes.byStatus[model.status].push(model.id);
        }
        if (model.runtimeStatus) {
            if (!indexes.byRuntimeStatus[model.runtimeStatus]) indexes.byRuntimeStatus[model.runtimeStatus] = [];
            indexes.byRuntimeStatus[model.runtimeStatus].push(model.id);
        }
        if (model.category) {
            if (!indexes.byCategory[model.category]) indexes.byCategory[model.category] = [];
            indexes.byCategory[model.category].push(model.id);
        }
        if (model.modality) {
            if (!indexes.byModality[model.modality]) indexes.byModality[model.modality] = [];
            indexes.byModality[model.modality].push(model.id);
        }
    }
    
    return {
        timestamp: new Date().toISOString(),
        indexes,
        totalModels: models.length
    };
}

async function verifyIndexes() {
    const models = await storage.getModels();
    const indexes = await rebuildIndexes();
    
    let verified = true;
    const issues = [];
    
    for (const model of models) {
        if (model.provider && !indexes.indexes.byProvider[model.provider]?.includes(model.id)) {
            verified = false;
            issues.push(`Model ${model.id} missing from provider index: ${model.provider}`);
        }
        if (model.family && !indexes.indexes.byFamily[model.family]?.includes(model.id)) {
            verified = false;
            issues.push(`Model ${model.id} missing from family index: ${model.family}`);
        }
        if (model.status && !indexes.indexes.byStatus[model.status]?.includes(model.id)) {
            verified = false;
            issues.push(`Model ${model.id} missing from status index: ${model.status}`);
        }
    }
    
    return {
        verified,
        timestamp: new Date().toISOString(),
        issues,
        totalModels: models.length
    };
}

async function rebuildChecksums() {
    const registry = await storage.loadRegistry();
    const models = registry.models || [];
    
    let updated = 0;
    for (const model of models) {
        if (model.metadata && typeof model.metadata === 'object') {
            const { generateChecksum } = require('./helpers');
            const checksum = generateChecksum(JSON.stringify(model.metadata));
            if (model.metadata._checksum !== checksum) {
                model.metadata._checksum = checksum;
                updated++;
            }
        }
    }
    
    if (updated > 0) {
        await storage.saveRegistry(registry);
        storage.clearCache();
    }
    
    return {
        timestamp: new Date().toISOString(),
        updated,
        total: models.length
    };
}

async function repairRegistry() {
    const repairs = [];
    const issues = [];
    
    try {
        const registry = await storage.loadRegistry();
        const validation = await validateRegistry();
        
        if (validation.valid) {
            return {
                success: true,
                timestamp: new Date().toISOString(),
                repairs: ['No repairs needed - registry is valid'],
                totalModels: validation.totalModels,
                modified: false
            };
        }
        
        let modified = false;
        const models = registry.models || [];
        
        for (const issue of validation.issues) {
            if (issue.includes('missing createdAt')) {
                const modelId = issue.match(/model "([^"]+)"/)?.[1];
                if (modelId) {
                    const model = models.find(m => m.id === modelId);
                    if (model && !model.createdAt) {
                        model.createdAt = new Date().toISOString();
                        modified = true;
                        repairs.push(`Added createdAt to model ${modelId}`);
                    }
                }
            }
            if (issue.includes('missing updatedAt')) {
                const modelId = issue.match(/model "([^"]+)"/)?.[1];
                if (modelId) {
                    const model = models.find(m => m.id === modelId);
                    if (model && !model.updatedAt) {
                        model.updatedAt = new Date().toISOString();
                        modified = true;
                        repairs.push(`Added updatedAt to model ${modelId}`);
                    }
                }
            }
            if (issue.includes('invalid status')) {
                const modelId = issue.match(/model "([^"]+)"/)?.[1];
                if (modelId) {
                    const model = models.find(m => m.id === modelId);
                    if (model && model.status && !['draft', 'active', 'deprecated', 'archived'].includes(model.status)) {
                        model.status = 'draft';
                        modified = true;
                        repairs.push(`Fixed invalid status on model ${modelId}`);
                    }
                }
            }
            if (issue.includes('invalid runtimeStatus')) {
                const modelId = issue.match(/model "([^"]+)"/)?.[1];
                if (modelId) {
                    const model = models.find(m => m.id === modelId);
                    if (model && model.runtimeStatus && !['online', 'offline', 'degraded', 'maintenance', 'unknown'].includes(model.runtimeStatus)) {
                        model.runtimeStatus = 'unknown';
                        modified = true;
                        repairs.push(`Fixed invalid runtimeStatus on model ${modelId}`);
                    }
                }
            }
            if (issue.includes('Duplicate model IDs')) {
                const ids = issue.match(/duplicate model IDs: ([^)]+)/)?.[1]?.split(', ');
                if (ids) {
                    const seen = new Set();
                    for (const model of models) {
                        if (ids.includes(model.id) && seen.has(model.id)) {
                            const newId = `${model.id}_${Date.now()}`;
                            model.id = newId;
                            modified = true;
                            repairs.push(`Renamed duplicate model ID ${model.id} to ${newId}`);
                        }
                        seen.add(model.id);
                    }
                }
            }
        }
        
        if (modified) {
            await storage.saveRegistry(registry);
            storage.clearCache();
        }
        
        return {
            success: true,
            timestamp: new Date().toISOString(),
            repairs: repairs.length > 0 ? repairs : ['No repairs needed'],
            totalModels: models.length,
            modified
        };
    } catch (e) {
        const recovery = await storage.recoverFromCorruption();
        if (recovery.recovered) {
            return {
                success: true,
                timestamp: new Date().toISOString(),
                repairs: ['Recovered from backup: ' + recovery.backupFile],
                totalModels: (await storage.getModels()).length,
                modified: true
            };
        }
        throw new Error(`Repair failed: ${e.message}`);
    }
}

async function registryExists() {
    try {
        const registry = await storage.loadRegistry();
        return !!registry;
    } catch {
        return false;
    }
}

async function registryVersion() {
    const manifest = await storage.getRegistryManifest();
    return manifest.version;
}

async function registrySchemaVersion() {
    const manifest = await storage.getRegistryManifest();
    return manifest.schemaVersion;
}

async function getRegistrySummary() {
    const manifest = await storage.getRegistryManifest();
    const stats = await storage.getRegistryStatistics();
    const health = await getRegistryHealth();
    const integrity = await verifyRegistryIntegrity();
    
    return {
        timestamp: new Date().toISOString(),
        manifest,
        statistics: stats,
        health: {
            status: health.status,
            issues: health.issues
        },
        integrity: {
            valid: integrity.valid,
            checksumValid: integrity.checksumValid,
            validationValid: integrity.validationValid
        },
        version: {
            current: manifest.version,
            schema: manifest.schemaVersion,
            registry: manifest.registryVersion,
            migration: manifest.migrationVersion
        }
    };
}

module.exports = {
    getRegistry,
    initializeRegistry,
    reloadRegistry,
    resetRegistry,
    clearRegistry,
    getRegistryManifest,
    getRegistryMetadata,
    updateRegistryMetadata,
    getRegistryHealth,
    verifyRegistryIntegrity,
    exportRegistry,
    importRegistry,
    backupRegistry,
    restoreRegistry,
    listBackups,
    clearCache,
    getRegistryStatistics,
    validateRegistry,
    getRegistryDiff,
    getRegistryChecksum,
    synchronizeRegistry,
    migrateRegistry,
    optimizeRegistry,
    compactRegistry,
    rebuildIndexes,
    verifyIndexes,
    rebuildChecksums,
    repairRegistry,
    registryExists,
    registryVersion,
    registrySchemaVersion,
    getRegistrySummary
};