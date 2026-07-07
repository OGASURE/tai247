/**
 * Secret Intelligence Model Registry Engine - Model
 * W32 - Model Registry Engine - PRODUCTION FINAL
 */

const {
    generateId: generateIdHelper,
    normalizeModel: normalizeModelHelper,
    calculateModelScore: calculateModelScoreHelper,
    getModelCapabilities: getModelCapabilitiesHelper,
    modelSupportsCapability: modelSupportsCapabilityHelper,
    deepClone: deepCloneHelper,
    formatTimestamp: formatTimestampHelper,
    sanitizeTags: sanitizeTagsHelper,
    removeDuplicateDependencies: removeDuplicateDependenciesHelper,
    sortModelsByScore: sortModelsByScoreHelper
} = require('./helpers');

const {
    validateModel: validateModelHelper,
    validateModelUpdate: validateModelUpdateHelper,
    validateProvider: validateProviderHelper,
    validateFamily: validateFamilyHelper,
    applyProviderDefaults: applyProviderDefaultsHelper
} = require('./validation');

const {
    DEFAULT_MODEL: DEFAULT_MODEL_CONST,
    MODEL_STATUS: MODEL_STATUS_CONST,
    RUNTIME_STATUS: RUNTIME_STATUS_CONST,
    AVAILABILITY: AVAILABILITY_CONST,
    CATEGORY: CATEGORY_CONST
} = require('./constants');

const storage = require('./storage');

async function registerModel(modelData, createdBy = 'system') {
    const validation = validateModelHelper(modelData, true);
    if (!validation.valid) {
        throw new Error(`Validation failed: ${validation.errors.join(', ')}`);
    }

    const withDefaults = applyProviderDefaultsHelper(modelData.provider, modelData);
    const normalized = normalizeModelHelper(withDefaults);
    normalized.createdBy = createdBy;
    normalized.status = modelData.status ?? MODEL_STATUS_CONST.DRAFT;
    normalized.runtimeStatus = modelData.runtimeStatus ?? RUNTIME_STATUS_CONST.UNKNOWN;

    const model = await storage.addModel(normalized);
    return deepCloneHelper(model);
}

async function updateModel(id, updates, updatedBy = 'system') {
    const existing = await storage.getModel(id);
    if (!existing) {
        throw new Error(`Model with ID "${id}" not found`);
    }

    const validation = validateModelUpdateHelper(updates);
    if (!validation.valid) {
        throw new Error(`Validation failed: ${validation.errors.join(', ')}`);
    }

    const merged = {
        ...existing,
        ...updates,
        updatedBy: updatedBy
    };

    const withDefaults = applyProviderDefaultsHelper(merged.provider, merged);
    const normalized = normalizeModelHelper(withDefaults);

    const result = await storage.updateModel(id, normalized);
    return deepCloneHelper(result);
}

async function removeModel(id, force = false, removedBy = 'system') {
    const existing = await storage.getModel(id);
    if (!existing) {
        return false;
    }

    if (!force) {
        const models = await storage.getModels();
        const dependents = models.filter(m => m.dependencies && m.dependencies.includes(id));
        if (dependents.length > 0) {
            throw new Error(`Model "${id}" has dependencies: ${dependents.map(m => m.id).join(', ')}. Use force=true to override.`);
        }
    }

    return await storage.removeModel(id);
}

async function getModel(id) {
    const model = await storage.getModel(id);
    return model ? deepCloneHelper(model) : null;
}

async function listModels(options = {}) {
    let models = await storage.getModels();

    models = applyFilters(models, options);
    models = applySorting(models, options);
    models = applyLimit(models, options);

    return models.map(m => deepCloneHelper(m));
}

function applyFilters(models, options) {
    let result = models;

    if (options.provider) {
        const providers = Array.isArray(options.provider) ? options.provider : [options.provider];
        result = result.filter(m => providers.includes(m.provider));
    }

    if (options.family) {
        const families = Array.isArray(options.family) ? options.family : [options.family];
        result = result.filter(m => families.includes(m.family));
    }

    if (options.status) {
        const statuses = Array.isArray(options.status) ? options.status : [options.status];
        result = result.filter(m => statuses.includes(m.status));
    }

    if (options.runtimeStatus) {
        const statuses = Array.isArray(options.runtimeStatus) ? options.runtimeStatus : [options.runtimeStatus];
        result = result.filter(m => statuses.includes(m.runtimeStatus));
    }

    if (options.category) {
        const categories = Array.isArray(options.category) ? options.category : [options.category];
        result = result.filter(m => categories.includes(m.category));
    }

    if (options.modality) {
        const modalities = Array.isArray(options.modality) ? options.modality : [options.modality];
        result = result.filter(m => modalities.includes(m.modality));
    }

    if (options.certified !== undefined) {
        result = result.filter(m => m.certified === options.certified);
    }

    if (options.availability) {
        const availabilities = Array.isArray(options.availability) ? options.availability : [options.availability];
        result = result.filter(m => availabilities.includes(m.availability));
    }

    if (options.costProfile) {
        const costs = Array.isArray(options.costProfile) ? options.costProfile : [options.costProfile];
        result = result.filter(m => costs.includes(m.costProfile));
    }

    if (options.tags) {
        const tags = Array.isArray(options.tags) ? options.tags : [options.tags];
        result = result.filter(m => m.tags && tags.some(t => m.tags.includes(t)));
    }

    if (options.search) {
        const search = options.search.toLowerCase();
        result = result.filter(m =>
            (m.name && m.name.toLowerCase().includes(search)) ||
            (m.description && m.description.toLowerCase().includes(search)) ||
            (m.provider && m.provider.toLowerCase().includes(search)) ||
            (m.family && m.family.toLowerCase().includes(search)) ||
            (m.tags && m.tags.some(t => t.toLowerCase().includes(search)))
        );
    }

    if (options.minHealth) {
        result = result.filter(m => m.health >= options.minHealth);
    }

    return result;
}

function applySorting(models, options) {
    const result = [...models];

    if (options.sortBy) {
        result.sort((a, b) => {
            const aVal = a[options.sortBy];
            const bVal = b[options.sortBy];
            if (typeof aVal === 'string') {
                return options.order === 'desc' ? bVal.localeCompare(aVal) : aVal.localeCompare(bVal);
            }
            return options.order === 'desc' ? bVal - aVal : aVal - bVal;
        });
    } else {
        result.sort((a, b) => {
            const scoreA = calculateModelScoreHelper(a);
            const scoreB = calculateModelScoreHelper(b);
            return scoreB - scoreA;
        });
    }

    return result;
}

function applyLimit(models, options) {
    if (options.limit) {
        return models.slice(0, options.limit);
    }
    return models;
}

async function enableModel(id, enabledBy = 'system') {
    const model = await storage.getModel(id);
    if (!model) {
        throw new Error(`Model with ID "${id}" not found`);
    }

    if (model.status === MODEL_STATUS_CONST.ARCHIVED) {
        throw new Error(`Cannot enable archived model "${id}"`);
    }

    const updates = {
        status: MODEL_STATUS_CONST.ACTIVE,
        runtimeStatus: RUNTIME_STATUS_CONST.ONLINE,
        updatedBy: enabledBy
    };

    const result = await storage.updateModel(id, updates);
    return deepCloneHelper(result);
}

async function disableModel(id, disabledBy = 'system') {
    const model = await storage.getModel(id);
    if (!model) {
        throw new Error(`Model with ID "${id}" not found`);
    }

    if (model.status === MODEL_STATUS_CONST.ARCHIVED) {
        throw new Error(`Cannot disable archived model "${id}"`);
    }

    const updates = {
        status: MODEL_STATUS_CONST.DRAFT,
        runtimeStatus: RUNTIME_STATUS_CONST.OFFLINE,
        updatedBy: disabledBy
    };

    const result = await storage.updateModel(id, updates);
    return deepCloneHelper(result);
}

async function archiveModel(id, archivedBy = 'system') {
    const model = await storage.getModel(id);
    if (!model) {
        throw new Error(`Model with ID "${id}" not found`);
    }

    const updates = {
        status: MODEL_STATUS_CONST.ARCHIVED,
        runtimeStatus: RUNTIME_STATUS_CONST.OFFLINE,
        updatedBy: archivedBy
    };

    const result = await storage.updateModel(id, updates);
    return deepCloneHelper(result);
}

async function deprecateModel(id, deprecatedBy = 'system') {
    const model = await storage.getModel(id);
    if (!model) {
        throw new Error(`Model with ID "${id}" not found`);
    }

    const updates = {
        status: MODEL_STATUS_CONST.DEPRECATED,
        updatedBy: deprecatedBy
    };

    const result = await storage.updateModel(id, updates);
    return deepCloneHelper(result);
}

async function certifyModelState(id, certifiedBy = 'system', metadata = {}) {
    const model = await storage.getModel(id);
    if (!model) {
        throw new Error(`Model with ID "${id}" not found`);
    }

    const { validateCertificationRequirements: validateCertReqs } = require('./validation');
    const requirements = validateCertReqs(model);
    if (!requirements.valid) {
        throw new Error(`Model "${id}" does not meet certification requirements: ${requirements.message}`);
    }

    const updates = {
        certified: true,
        certifiedBy: certifiedBy,
        certifiedAt: new Date().toISOString(),
        certificationMetadata: metadata,
        certificationRequirements: requirements
    };

    const result = await storage.updateModel(id, updates);
    return deepCloneHelper(result);
}

async function decertifyModelState(id, decertifiedBy = 'system', reason = '') {
    const model = await storage.getModel(id);
    if (!model) {
        throw new Error(`Model with ID "${id}" not found`);
    }

    if (!model.certified) {
        throw new Error(`Model "${id}" is not certified`);
    }

    const updates = {
        certified: false,
        decertifiedBy: decertifiedBy,
        decertifiedAt: new Date().toISOString(),
        decertificationReason: reason
    };

    const result = await storage.updateModel(id, updates);
    return deepCloneHelper(result);
}

async function findByProvider(provider, options = {}) {
    const validation = validateProviderHelper(provider);
    if (!validation.valid) {
        throw new Error(validation.error);
    }
    return await listModels({ ...options, provider });
}

async function findByFamily(family, options = {}) {
    const validation = validateFamilyHelper(family);
    if (!validation.valid) {
        throw new Error(validation.error);
    }
    return await listModels({ ...options, family });
}

async function findByCapability(capability, options = {}) {
    const models = await storage.getModels();
    const filtered = models.filter(m => modelSupportsCapabilityHelper(m, capability));

    if (options.certified) {
        return filtered.filter(m => m.certified).map(m => deepCloneHelper(m));
    }

    if (options.available) {
        return filtered.filter(m => m.runtimeStatus === RUNTIME_STATUS_CONST.ONLINE).map(m => deepCloneHelper(m));
    }

    if (options.minHealth) {
        return filtered.filter(m => m.health >= options.minHealth).map(m => deepCloneHelper(m));
    }

    return filtered.map(m => deepCloneHelper(m));
}

async function findByRuntimeStatus(status, options = {}) {
    return await listModels({ ...options, runtimeStatus: status });
}

async function findByAvailability(availability, options = {}) {
    return await listModels({ ...options, availability });
}

async function findByCategory(category, options = {}) {
    return await listModels({ ...options, category });
}

async function findByTag(tag, options = {}) {
    return await listModels({ ...options, tags: [tag] });
}

async function findCertifiedModels(options = {}) {
    return await listModels({ ...options, certified: true });
}

async function findAvailableModels(options = {}) {
    const models = await listModels(options);
    return models.filter(m => m.runtimeStatus === RUNTIME_STATUS_CONST.ONLINE);
}

async function supportsCapability(id, capability) {
    const model = await storage.getModel(id);
    if (!model) {
        return false;
    }
    return modelSupportsCapabilityHelper(model, capability);
}

async function getCapabilities(id) {
    const model = await storage.getModel(id);
    if (!model) {
        throw new Error(`Model with ID "${id}" not found`);
    }
    return getModelCapabilitiesHelper(model);
}

async function calculateModelScore(id, weights = {}) {
    const model = await storage.getModel(id);
    if (!model) {
        throw new Error(`Model with ID "${id}" not found`);
    }
    return calculateModelScoreHelper(model, weights);
}

async function rankModels(options = {}) {
    let models = await storage.getModels();

    if (options.provider) {
        const providers = Array.isArray(options.provider) ? options.provider : [options.provider];
        models = models.filter(m => providers.includes(m.provider));
    }

    if (options.family) {
        const families = Array.isArray(options.family) ? options.family : [options.family];
        models = models.filter(m => families.includes(m.family));
    }

    if (options.capability) {
        const capabilities = Array.isArray(options.capability) ? options.capability : [options.capability];
        models = models.filter(m => {
            const caps = getModelCapabilitiesHelper(m);
            return capabilities.every(c => caps.includes(c));
        });
    }

    if (options.certified) {
        models = models.filter(m => m.certified);
    }

    if (options.available) {
        models = models.filter(m => m.runtimeStatus === RUNTIME_STATUS_CONST.ONLINE);
    }

    if (options.minHealth) {
        models = models.filter(m => m.health >= options.minHealth);
    }

    const weights = options.weights || {};
    const ranked = models.map(m => ({
        ...m,
        score: calculateModelScoreHelper(m, weights)
    }));

    ranked.sort((a, b) => b.score - a.score);

    if (options.limit) {
        return ranked.slice(0, options.limit).map(m => deepCloneHelper(m));
    }

    return ranked.map(m => deepCloneHelper(m));
}

async function cloneModelInternal(sourceId, newName, createdBy = 'system', prefix = 'copy') {
    const existing = await storage.getModel(sourceId);
    if (!existing) {
        throw new Error(`Model with ID "${sourceId}" not found`);
    }

    const clone = deepCloneHelper(existing);
    delete clone.id;
    delete clone.createdAt;
    delete clone.updatedAt;
    delete clone.createdBy;
    delete clone.updatedBy;
    delete clone.certifiedAt;
    delete clone.decertifiedAt;
    delete clone._encrypted;

    clone.name = newName || `${clone.name} (${prefix})`;
    clone.status = MODEL_STATUS_CONST.DRAFT;
    clone.runtimeStatus = RUNTIME_STATUS_CONST.UNKNOWN;
    clone.certified = false;

    return await registerModel(clone, createdBy);
}

async function duplicateModel(id, createdBy = 'system') {
    return await cloneModelInternal(id, undefined, createdBy, 'copy');
}

async function cloneModel(id, newName, createdBy = 'system') {
    return await cloneModelInternal(id, newName, createdBy, 'clone');
}

async function compareModels(id1, id2) {
    const model1 = await storage.getModel(id1);
    if (!model1) {
        throw new Error(`Model with ID "${id1}" not found`);
    }

    const model2 = await storage.getModel(id2);
    if (!model2) {
        throw new Error(`Model with ID "${id2}" not found`);
    }

    const score1 = calculateModelScoreHelper(model1);
    const score2 = calculateModelScoreHelper(model2);

    const caps1 = getModelCapabilitiesHelper(model1);
    const caps2 = getModelCapabilitiesHelper(model2);

    const commonCaps = caps1.filter(c => caps2.includes(c));
    const uniqueCaps1 = caps1.filter(c => !caps2.includes(c));
    const uniqueCaps2 = caps2.filter(c => !caps1.includes(c));

    return {
        model1: {
            id: model1.id,
            name: model1.name,
            provider: model1.provider,
            family: model1.family,
            score: score1,
            capabilities: caps1,
            certified: model1.certified,
            health: model1.health
        },
        model2: {
            id: model2.id,
            name: model2.name,
            provider: model2.provider,
            family: model2.family,
            score: score2,
            capabilities: caps2,
            certified: model2.certified,
            health: model2.health
        },
        comparison: {
            scoreDifference: score1 - score2,
            commonCapabilities: commonCaps,
            uniqueToModel1: uniqueCaps1,
            uniqueToModel2: uniqueCaps2,
            capabilityOverlap: caps1.length > 0 ? (commonCaps.length / Math.max(caps1.length, caps2.length)) * 100 : 0
        }
    };
}

async function normalizeModelData(model) {
    return normalizeModelHelper(deepCloneHelper(model));
}

async function exportModel(id) {
    const model = await storage.getModel(id);
    if (!model) {
        throw new Error(`Model with ID "${id}" not found`);
    }
    return deepCloneHelper(model);
}

async function importModel(modelData, createdBy = 'system') {
    const validation = validateModelHelper(modelData, true);
    if (!validation.valid) {
        throw new Error(`Validation failed: ${validation.errors.join(', ')}`);
    }
    return await registerModel(modelData, createdBy);
}

async function getModelSummary(id) {
    const model = await storage.getModel(id);
    if (!model) {
        throw new Error(`Model with ID "${id}" not found`);
    }

    const capabilities = getModelCapabilitiesHelper(model);
    const score = calculateModelScoreHelper(model);

    return {
        id: model.id,
        name: model.name,
        provider: model.provider,
        family: model.family,
        version: model.version,
        status: model.status,
        runtimeStatus: model.runtimeStatus,
        certified: model.certified,
        health: model.health,
        score: score,
        capabilities: capabilities,
        createdAt: model.createdAt,
        updatedAt: model.updatedAt,
        tags: model.tags || [],
        costProfile: model.costProfile,
        contextWindow: model.contextWindow
    };
}

async function getModelHealth(id) {
    const model = await storage.getModel(id);
    if (!model) {
        throw new Error(`Model with ID "${id}" not found`);
    }

    const { validateCertificationRequirements: validateCertReqs } = require('./validation');
    const requirements = validateCertReqs(model);

    return {
        id: model.id,
        name: model.name,
        health: model.health || 0,
        runtimeStatus: model.runtimeStatus,
        certified: model.certified,
        certificationScore: requirements.percentage,
        certificationValid: requirements.valid,
        missingRequirements: requirements.missing,
        lastHealthCheck: model.lastHealthCheck || null,
        healthHistory: model.healthHistory || [],
        uptime: model.uptime || null,
        reliability: model.reliability || null,
        latencyMs: model.latencyMs || null
    };
}

async function updateHealthMetrics(id, metrics = {}) {
    const model = await storage.getModel(id);
    if (!model) {
        throw new Error(`Model with ID "${id}" not found`);
    }

    const updates = {
        lastHealthCheck: new Date().toISOString()
    };

    if (metrics.health !== undefined) {
        updates.health = metrics.health;
    }

    if (metrics.uptime !== undefined) {
        updates.uptime = metrics.uptime;
    }

    if (metrics.reliability !== undefined) {
        updates.reliability = metrics.reliability;
    }

    if (metrics.latencyMs !== undefined) {
        updates.latencyMs = metrics.latencyMs;
    }

    if (metrics.runtimeStatus !== undefined) {
        updates.runtimeStatus = metrics.runtimeStatus;
    }

    if (metrics.healthHistory) {
        const history = [...(model.healthHistory || [])];
        history.push({
            timestamp: new Date().toISOString(),
            health: metrics.health || model.health,
            runtimeStatus: metrics.runtimeStatus || model.runtimeStatus
        });

        const maxHistory = 100;
        if (history.length > maxHistory) {
            history.splice(0, history.length - maxHistory);
        }

        updates.healthHistory = history;
    }

    const result = await storage.updateModel(id, updates);
    return deepCloneHelper(result);
}

async function getProviderModels(provider, options = {}) {
    const validation = validateProviderHelper(provider);
    if (!validation.valid) {
        throw new Error(validation.error);
    }
    return await listModels({ ...options, provider });
}

async function getFamilyModels(family, options = {}) {
    const validation = validateFamilyHelper(family);
    if (!validation.valid) {
        throw new Error(validation.error);
    }
    return await listModels({ ...options, family });
}

async function getModelStatistics() {
    const stats = await storage.getRegistryStatistics();
    return stats;
}

module.exports = {
    registerModel,
    updateModel,
    removeModel,
    getModel,
    listModels,
    enableModel,
    disableModel,
    archiveModel,
    deprecateModel,
    certifyModelState,
    decertifyModelState,
    findByProvider,
    findByFamily,
    findByCapability,
    findByRuntimeStatus,
    findByAvailability,
    findByCategory,
    findByTag,
    findCertifiedModels,
    findAvailableModels,
    supportsCapability,
    getCapabilities,
    calculateModelScore,
    rankModels,
    duplicateModel,
    cloneModel,
    compareModels,
    normalizeModelData,
    exportModel,
    importModel,
    getModelSummary,
    getModelHealth,
    updateHealthMetrics,
    getProviderModels,
    getFamilyModels,
    getModelStatistics
};