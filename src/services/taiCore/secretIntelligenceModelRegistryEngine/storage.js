/**
 * Secret Intelligence Model Registry Engine - Storage
 * W32 - Model Registry Engine - PRODUCTION FINAL
 */

const fs = require('fs').promises;
const path = require('path');
const crypto = require('crypto');
const { deepClone, generateId, generateChecksum, encryptData, decryptData } = require('./helpers');
const { DEFAULT_MODEL, REGISTRY_CONFIG, MODEL_STATUS, RUNTIME_STATUS, AVAILABILITY, CATEGORY, MODALITY, COST_TIER, PROVIDERS, FAMILIES } = require('./constants');

const REGISTRY_DIR = path.join(process.cwd(), REGISTRY_CONFIG.storagePath);
const REGISTRY_FILE = path.join(REGISTRY_DIR, 'registry.json');
const REGISTRY_TEMP_FILE = path.join(REGISTRY_DIR, 'registry.tmp.json');
const BACKUP_DIR = path.join(REGISTRY_DIR, 'backups');
const METADATA_FILE = path.join(REGISTRY_DIR, 'metadata.json');
const MIGRATIONS_DIR = path.join(REGISTRY_DIR, 'migrations');
const LOCK_DIR = path.join(REGISTRY_DIR, 'locks');
const LOCK_FILE = path.join(LOCK_DIR, 'registry.lock');
const ENCRYPTION_DIR = path.join(REGISTRY_DIR, 'encryption');
const ENCRYPTION_KEY_FILE = path.join(ENCRYPTION_DIR, 'key');
const AUDIT_DIR = path.join(REGISTRY_DIR, 'audit');
const HEALTH_DIR = path.join(REGISTRY_DIR, 'health');

let registryCache = null;
let metadataCache = null;
let encryptionKey = null;

async function acquireLock() {
    const timeout = REGISTRY_CONFIG.lockTimeout || 30000;
    const retryInterval = REGISTRY_CONFIG.lockRetryInterval || 100;
    const staleThreshold = REGISTRY_CONFIG.lockStaleThreshold || 60000;
    const startTime = Date.now();
    await fs.mkdir(LOCK_DIR, { recursive: true });
    while (true) {
        try {
            try {
                const lockData = await fs.readFile(LOCK_FILE, 'utf8');
                const lock = JSON.parse(lockData);
                if (lock.timestamp && (Date.now() - lock.timestamp) > staleThreshold) {
                    await fs.unlink(LOCK_FILE);
                }
            } catch (e) {}
            const lockContent = JSON.stringify({
                pid: process.pid,
                timestamp: Date.now(),
                hostname: require('os').hostname(),
                uuid: crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(16).toString('hex')
            });
            await fs.writeFile(LOCK_FILE, lockContent, { flag: 'wx' });
            return true;
        } catch (e) {
            if (e.code === 'EEXIST') {
                if (Date.now() - startTime > timeout) {
                    throw new Error('Filesystem lock timeout exceeded');
                }
                await new Promise(resolve => setTimeout(resolve, retryInterval));
            } else {
                throw e;
            }
        }
    }
}

async function releaseLock() {
    try {
        const lockData = await fs.readFile(LOCK_FILE, 'utf8');
        const lock = JSON.parse(lockData);
        if (lock.pid === process.pid) {
            await fs.unlink(LOCK_FILE);
        }
    } catch (e) {}
}

async function getEncryptionKey() {
    if (encryptionKey) return encryptionKey;
    await fs.mkdir(ENCRYPTION_DIR, { recursive: true });
    try {
        const keyData = await fs.readFile(ENCRYPTION_KEY_FILE, 'utf8');
        encryptionKey = keyData.trim();
        return encryptionKey;
    } catch (e) {
        const { generateEncryptionKey: genKey } = require('./helpers');
        const key = genKey(32);
        await fs.writeFile(ENCRYPTION_KEY_FILE, key, 'utf8');
        encryptionKey = key;
        return key;
    }
}

async function encryptMetadata(metadata) {
    if (!REGISTRY_CONFIG.enableEncryption || !metadata) return metadata;
    if (metadata._encrypted) return metadata;
    try {
        const key = await getEncryptionKey();
        const jsonData = JSON.stringify(metadata);
        const encrypted = encryptData(jsonData, key);
        return {
            _encrypted: true,
            _algorithm: REGISTRY_CONFIG.encryptionAlgorithm,
            ...encrypted
        };
    } catch (e) {
        return metadata;
    }
}

async function decryptMetadata(encryptedData) {
    if (!encryptedData || !encryptedData._encrypted) return encryptedData;
    try {
        const key = await getEncryptionKey();
        const decrypted = decryptData(encryptedData, key);
        return JSON.parse(decrypted);
    } catch (e) {
        return encryptedData;
    }
}

async function ensureRegistryDir() {
    await fs.mkdir(REGISTRY_DIR, { recursive: true });
    await fs.mkdir(BACKUP_DIR, { recursive: true });
    await fs.mkdir(MIGRATIONS_DIR, { recursive: true });
    await fs.mkdir(LOCK_DIR, { recursive: true });
    await fs.mkdir(ENCRYPTION_DIR, { recursive: true });
    await fs.mkdir(AUDIT_DIR, { recursive: true });
    await fs.mkdir(HEALTH_DIR, { recursive: true });
}

async function initializeStorage() {
    await ensureRegistryDir();
    try {
        await fs.access(REGISTRY_FILE);
    } catch (e) {
        await saveRegistry({
            models: [],
            version: '1.0.0',
            schemaVersion: '1.0.0',
            registryVersion: '1.0.0',
            migrationVersion: '1.0.0',
            checksum: null,
            updatedAt: new Date().toISOString()
        });
    }
    try {
        await fs.access(METADATA_FILE);
    } catch (e) {
        await saveMetadata({
            initializedAt: new Date().toISOString(),
            lastBackup: null,
            totalBackups: 0,
            lastMigration: null,
            migrationHistory: [],
            version: '1.0.0',
            checksum: null
        });
    }
    if (REGISTRY_CONFIG.verifyOnLoad) {
        await verifyRegistryIntegrity();
    }
}

async function validateRegistryObject(registry) {
    const issues = [];
    
    if (!registry) {
        issues.push('Registry is null or undefined');
        return { valid: false, issues };
    }
    
    if (!registry.version) {
        issues.push('Missing registry version');
    }
    
    if (!registry.schemaVersion) {
        issues.push('Missing schema version');
    }
    
    if (!registry.models || !Array.isArray(registry.models)) {
        issues.push('Invalid models array');
        return { valid: false, issues };
    }
    
    if (registry.checksum) {
        const dataWithoutChecksum = { ...registry };
        delete dataWithoutChecksum.checksum;
        const computed = generateChecksum(dataWithoutChecksum);
        if (computed !== registry.checksum) {
            issues.push('Checksum verification failed');
        }
    }
    
    const ids = registry.models.map(m => m.id);
    const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
    if (duplicates.length > 0) {
        issues.push(`Duplicate model IDs: ${duplicates.join(', ')}`);
    }
    
    const providers = registry.models.map(m => m.provider).filter(Boolean);
    const duplicateProviders = providers.filter((p, index) => providers.indexOf(p) !== index);
    if (duplicateProviders.length > 0 && REGISTRY_CONFIG.allowDuplicateProviders === false) {
        issues.push(`Duplicate providers: ${[...new Set(duplicateProviders)].join(', ')}`);
    }
    
    for (const model of registry.models) {
        if (!model.id) {
            issues.push('Model missing ID');
        }
        if (!model.name) {
            issues.push(`Model ${model.id || 'unknown'} missing name`);
        }
        if (!model.createdAt) {
            issues.push(`Model ${model.id || 'unknown'} missing createdAt`);
        }
        if (!model.updatedAt) {
            issues.push(`Model ${model.id || 'unknown'} missing updatedAt`);
        }
        if (model.status && !Object.values(MODEL_STATUS).includes(model.status)) {
            issues.push(`Model ${model.id} has invalid status: ${model.status}`);
        }
        if (model.runtimeStatus && !Object.values(RUNTIME_STATUS).includes(model.runtimeStatus)) {
            issues.push(`Model ${model.id} has invalid runtimeStatus: ${model.runtimeStatus}`);
        }
        if (model.availability && !Object.values(AVAILABILITY).includes(model.availability)) {
            issues.push(`Model ${model.id} has invalid availability: ${model.availability}`);
        }
        if (model.category && !Object.values(CATEGORY).includes(model.category)) {
            issues.push(`Model ${model.id} has invalid category: ${model.category}`);
        }
        if (model.modality && !Object.values(MODALITY).includes(model.modality)) {
            issues.push(`Model ${model.id} has invalid modality: ${model.modality}`);
        }
        if (model.costProfile && !Object.values(COST_TIER).includes(model.costProfile)) {
            issues.push(`Model ${model.id} has invalid costProfile: ${model.costProfile}`);
        }
        if (model.provider && !Object.values(PROVIDERS).includes(model.provider)) {
            issues.push(`Model ${model.id} has invalid provider: ${model.provider}`);
        }
        if (model.family && !Object.values(FAMILIES).includes(model.family)) {
            issues.push(`Model ${model.id} has invalid family: ${model.family}`);
        }
        if (model.metadata && typeof model.metadata !== 'object') {
            issues.push(`Model ${model.id} has invalid metadata`);
        }
        if (model.dependencies && !Array.isArray(model.dependencies)) {
            issues.push(`Model ${model.id} has invalid dependencies`);
        }
        if (model.tags && !Array.isArray(model.tags)) {
            issues.push(`Model ${model.id} has invalid tags`);
        }
        if (model.health !== undefined && (typeof model.health !== 'number' || model.health < 0 || model.health > 100)) {
            issues.push(`Model ${model.id} has invalid health: ${model.health}`);
        }
        if (model.priority !== undefined && (typeof model.priority !== 'number' || model.priority < 0 || model.priority > 100)) {
            issues.push(`Model ${model.id} has invalid priority: ${model.priority}`);
        }
        if (model.weight !== undefined && (typeof model.weight !== 'number' || model.weight < 1 || model.weight > 100)) {
            issues.push(`Model ${model.id} has invalid weight: ${model.weight}`);
        }
        if (model.contextWindow !== undefined && (typeof model.contextWindow !== 'number' || model.contextWindow < 1 || model.contextWindow > 10000000)) {
            issues.push(`Model ${model.id} has invalid contextWindow: ${model.contextWindow}`);
        }
        if (model.maxOutputTokens !== undefined && (typeof model.maxOutputTokens !== 'number' || model.maxOutputTokens < 1 || model.maxOutputTokens > 1000000)) {
            issues.push(`Model ${model.id} has invalid maxOutputTokens: ${model.maxOutputTokens}`);
        }
    }
    
    return {
        valid: issues.length === 0,
        issues,
        totalModels: registry.models.length
    };
}

async function verifyRegistryIntegrity() {
    try {
        const data = await fs.readFile(REGISTRY_FILE, 'utf8');
        const registry = JSON.parse(data);
        return await validateRegistryObject(registry);
    } catch (e) {
        return {
            valid: false,
            issues: [`Failed to verify registry integrity: ${e.message}`],
            error: e
        };
    }
}

async function loadRegistry() {
    if (registryCache) { return deepClone(registryCache); }
    await ensureRegistryDir();
    try {
        const data = await fs.readFile(REGISTRY_FILE, 'utf8');
        const registry = JSON.parse(data);
        registryCache = deepClone(registry);
        return registry;
    } catch (e) {
        if (e.code === 'ENOENT') {
            const emptyRegistry = {
                models: [],
                version: '1.0.0',
                schemaVersion: '1.0.0',
                registryVersion: '1.0.0',
                migrationVersion: '1.0.0',
                checksum: null,
                updatedAt: new Date().toISOString()
            };
            await saveRegistry(emptyRegistry);
            registryCache = deepClone(emptyRegistry);
            return deepClone(emptyRegistry);
        }
        throw e;
    }
}

async function saveRegistry(registry) {
    const workingRegistry = deepClone(registry);
    await acquireLock();
    try {
        await ensureRegistryDir();
        
        if (REGISTRY_CONFIG.backupOnStartup) {
            try {
                await fs.access(REGISTRY_FILE);
                const backupDir = path.join(BACKUP_DIR, 'pre-save');
                await fs.mkdir(backupDir, { recursive: true });
                const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
                const backupFile = path.join(backupDir, `registry-pre-save-${timestamp}.json`);
                const currentData = await fs.readFile(REGISTRY_FILE, 'utf8');
                await fs.writeFile(backupFile, currentData, 'utf8');
            } catch (e) {}
        }
        
        workingRegistry.updatedAt = new Date().toISOString();
        
        if (REGISTRY_CONFIG.enableEncryption && workingRegistry.models) {
            for (const model of workingRegistry.models) {
                if (model.metadata && Object.keys(model.metadata).length > 0 && !model.metadata._encrypted) {
                    model.metadata = await encryptMetadata(model.metadata);
                }
            }
        }
        
        if (REGISTRY_CONFIG.computeChecksum) {
            const dataWithoutChecksum = { ...workingRegistry };
            delete dataWithoutChecksum.checksum;
            workingRegistry.checksum = generateChecksum(dataWithoutChecksum);
        }
        
        const jsonData = JSON.stringify(workingRegistry, null, 2);
        await fs.writeFile(REGISTRY_TEMP_FILE, jsonData, 'utf8');
        
        if (REGISTRY_CONFIG.verifyOnSave) {
            const verifyData = await fs.readFile(REGISTRY_TEMP_FILE, 'utf8');
            const parsed = JSON.parse(verifyData);
            if (parsed.checksum && parsed.checksum !== workingRegistry.checksum) {
                throw new Error('Checksum verification failed on save');
            }
        }
        
        await fs.rename(REGISTRY_TEMP_FILE, REGISTRY_FILE);
        registryCache = deepClone(workingRegistry);
        
        if (REGISTRY_CONFIG.backupOnStartup) {
            await backupRegistryInternal();
        }
    } catch (e) {
        try { await fs.unlink(REGISTRY_TEMP_FILE); } catch (unlinkErr) {}
        throw e;
    } finally {
        await releaseLock();
    }
}

async function backupRegistryInternal() {
    await ensureRegistryDir();
    const registry = await loadRegistry();
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupFile = path.join(BACKUP_DIR, `registry-backup-${timestamp}.json`);
    await fs.writeFile(backupFile, JSON.stringify(registry, null, 2), 'utf8');
    const metadata = await loadMetadata();
    metadata.lastBackup = new Date().toISOString();
    metadata.totalBackups = (metadata.totalBackups || 0) + 1;
    await saveMetadata(metadata);
    const maxBackups = REGISTRY_CONFIG.maxBackups || 10;
    const backups = await listBackups();
    if (backups.length > maxBackups) {
        const toDelete = backups.slice(maxBackups);
        for (const file of toDelete) {
            try {
                await fs.unlink(path.join(BACKUP_DIR, file));
            } catch (e) {}
        }
    }
    return backupFile;
}

async function loadMetadata() {
    if (metadataCache) { return deepClone(metadataCache); }
    await ensureRegistryDir();
    try {
        const data = await fs.readFile(METADATA_FILE, 'utf8');
        metadataCache = JSON.parse(data);
        return deepClone(metadataCache);
    } catch (e) {
        if (e.code === 'ENOENT') {
            const emptyMetadata = {
                initializedAt: new Date().toISOString(),
                lastBackup: null,
                totalBackups: 0,
                lastMigration: null,
                migrationHistory: [],
                version: '1.0.0',
                checksum: null
            };
            await saveMetadata(emptyMetadata);
            metadataCache = emptyMetadata;
            return deepClone(emptyMetadata);
        }
        throw e;
    }
}

async function saveMetadata(metadata) {
    await ensureRegistryDir();
    metadata.updatedAt = new Date().toISOString();
    await fs.writeFile(METADATA_FILE, JSON.stringify(metadata, null, 2), 'utf8');
    metadataCache = deepClone(metadata);
}

async function getModels() {
    const registry = await loadRegistry();
    const models = registry.models || [];
    if (REGISTRY_CONFIG.enableEncryption) {
        for (const model of models) {
            if (model.metadata && model.metadata._encrypted) {
                model.metadata = await decryptMetadata(model.metadata);
            }
        }
    }
    return models;
}

async function getModel(id) {
    const models = await getModels();
    return models.find(m => m.id === id) || null;
}

async function addModel(model) {
    const registry = await loadRegistry();
    const models = registry.models || [];
    if (models.some(m => m.id === model.id)) {
        throw new Error(`Model with ID "${model.id}" already exists`);
    }
    const newModel = {
        ...DEFAULT_MODEL,
        ...model,
        id: model.id || generateId(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
    };
    models.push(newModel);
    registry.models = models;
    await saveRegistry(registry);
    return deepClone(newModel);
}

async function updateModel(id, updates) {
    const registry = await loadRegistry();
    const models = registry.models || [];
    const index = models.findIndex(m => m.id === id);
    if (index === -1) {
        throw new Error(`Model with ID "${id}" not found`);
    }
    const updated = {
        ...models[index],
        ...updates,
        id: models[index].id,
        createdAt: models[index].createdAt,
        updatedAt: new Date().toISOString()
    };
    models[index] = updated;
    registry.models = models;
    await saveRegistry(registry);
    return deepClone(updated);
}

async function removeModel(id) {
    const registry = await loadRegistry();
    const models = registry.models || [];
    const initialLength = models.length;
    registry.models = models.filter(m => m.id !== id);
    if (registry.models.length === initialLength) {
        return false;
    }
    await saveRegistry(registry);
    return true;
}

async function backupRegistry() {
    return await backupRegistryInternal();
}

async function restoreRegistry(backupFile) {
    const data = await fs.readFile(backupFile, 'utf8');
    const registry = JSON.parse(data);
    await saveRegistry(registry);
}

async function listBackups() {
    await ensureRegistryDir();
    try {
        const files = await fs.readdir(BACKUP_DIR);
        const preSaveDir = path.join(BACKUP_DIR, 'pre-save');
        let allFiles = files.filter(f => f.startsWith('registry-backup-') && f.endsWith('.json'));
        try {
            const preSaveFiles = await fs.readdir(preSaveDir);
            allFiles = allFiles.concat(preSaveFiles.filter(f => f.startsWith('registry-pre-save-') && f.endsWith('.json')));
        } catch (e) {}
        return allFiles.sort().reverse();
    } catch (e) {
        return [];
    }
}

async function getRegistryManifest() {
    const registry = await loadRegistry();
    const metadata = await loadMetadata();
    const models = registry.models || [];
    return {
        version: registry.version || '1.0.0',
        schemaVersion: registry.schemaVersion || '1.0.0',
        registryVersion: registry.registryVersion || '1.0.0',
        migrationVersion: registry.migrationVersion || '1.0.0',
        updatedAt: registry.updatedAt,
        totalModels: models.length,
        initializedAt: metadata.initializedAt,
        lastBackup: metadata.lastBackup,
        totalBackups: metadata.totalBackups || 0,
        lastMigration: metadata.lastMigration,
        migrationCount: (metadata.migrationHistory || []).length,
        checksum: registry.checksum,
        backupCount: await listBackups().then(files => files.length)
    };
}

async function recordMigration(migrationId, description, details = {}) {
    const metadata = await loadMetadata();
    if (!metadata.migrationHistory) { metadata.migrationHistory = []; }
    metadata.migrationHistory.push({
        id: migrationId,
        description: description,
        details: details,
        timestamp: new Date().toISOString()
    });
    metadata.lastMigration = new Date().toISOString();
    await saveMetadata(metadata);
}

async function getRegistryStatistics() {
    const registry = await loadRegistry();
    const models = registry.models || [];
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
    const healthy = models.filter(m => m.health >= 70).length;
    const unhealthy = models.filter(m => m.health < 70 && m.health > 0).length;
    const noHealth = models.filter(m => m.health === undefined || m.health === null).length;
    const providers = new Set(models.map(m => m.provider).filter(Boolean));
    const families = new Set(models.map(m => m.family).filter(Boolean));
    const checksumValid = (await verifyRegistryIntegrity()).valid;
    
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
    
    const statusDistribution = {};
    for (const model of models) {
        const status = model.status || 'unknown';
        if (!statusDistribution[status]) statusDistribution[status] = 0;
        statusDistribution[status]++;
    }
    
    const runtimeDistribution = {};
    for (const model of models) {
        const status = model.runtimeStatus || 'unknown';
        if (!runtimeDistribution[status]) runtimeDistribution[status] = 0;
        runtimeDistribution[status]++;
    }
    
    const totalHealth = models.reduce((sum, m) => sum + (m.health || 0), 0);
    const avgHealth = total > 0 ? totalHealth / total : 0;
    
    const totalContextWindow = models.reduce((sum, m) => sum + (m.contextWindow || 0), 0);
    const avgContextWindow = total > 0 ? totalContextWindow / total : 0;
    
    const totalLatency = models.reduce((sum, m) => sum + (m.latencyMs || 0), 0);
    const avgLatency = total > 0 ? totalLatency / total : 0;
    
    return {
        total,
        certified,
        online,
        offline,
        degraded,
        maintenance,
        unknown,
        active,
        draft,
        deprecated,
        archived,
        healthy,
        unhealthy,
        noHealth,
        providers: providers.size,
        families: families.size,
        checksumValid,
        lastBackup: (await loadMetadata()).lastBackup,
        updatedAt: registry.updatedAt,
        providerDistribution,
        familyDistribution,
        costDistribution,
        statusDistribution,
        runtimeDistribution,
        averageHealth: avgHealth,
        averageContextWindow: avgContextWindow,
        averageLatency: avgLatency
    };
}

function clearCache() {
    registryCache = null;
    metadataCache = null;
}

async function exportRegistry(filePath) {
    const registry = await loadRegistry();
    await fs.writeFile(filePath, JSON.stringify(registry, null, 2), 'utf8');
}

async function importRegistry(filePath) {
    const data = await fs.readFile(filePath, 'utf8');
    const registry = JSON.parse(data);
    
    const validation = await validateRegistryObject(registry);
    if (!validation.valid) {
        throw new Error(`Registry validation failed: ${validation.issues.join(', ')}`);
    }
    
    await saveRegistry(registry);
}

async function getRegistryChecksum() {
    const registry = await loadRegistry();
    return registry.checksum || null;
}

async function recoverFromCorruption() {
    try {
        const backups = await listBackups();
        if (backups.length === 0) {
            throw new Error('No backups available for recovery');
        }
        const latestBackup = path.join(BACKUP_DIR, backups[0]);
        await restoreRegistry(latestBackup);
        return { recovered: true, backupFile: latestBackup };
    } catch (e) {
        return { recovered: false, error: e.message };
    }
}

module.exports = {
    ensureRegistryDir,
    initializeStorage,
    loadRegistry,
    saveRegistry,
    loadMetadata,
    saveMetadata,
    getModels,
    getModel,
    addModel,
    updateModel,
    removeModel,
    backupRegistry,
    restoreRegistry,
    listBackups,
    getRegistryManifest,
    recordMigration,
    getRegistryStatistics,
    clearCache,
    exportRegistry,
    importRegistry,
    getRegistryChecksum,
    verifyRegistryIntegrity,
    validateRegistryObject,
    acquireLock,
    releaseLock,
    getEncryptionKey,
    encryptMetadata,
    decryptMetadata,
    recoverFromCorruption,
    REGISTRY_DIR,
    REGISTRY_FILE,
    BACKUP_DIR,
    METADATA_FILE,
    MIGRATIONS_DIR,
    LOCK_DIR,
    ENCRYPTION_DIR,
    AUDIT_DIR,
    HEALTH_DIR
};