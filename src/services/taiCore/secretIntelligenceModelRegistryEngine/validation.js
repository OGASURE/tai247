/**
 * Secret Intelligence Model Registry Engine - Validation
 * W32 - Model Registry Engine - PRODUCTION FINAL
 */

const {
    MODEL_STATUS,
    RUNTIME_STATUS,
    AVAILABILITY,
    CATEGORY,
    MODALITY,
    COST_TIER,
    PROVIDERS,
    FAMILIES,
    VALIDATION,
    PROVIDER_DEFAULTS,
    CAPABILITY_MAP,
    DEFAULT_MODEL
} = require('./constants');

const {
    isValidModelId,
    isValidModelName,
    isValidVersion,
    isValidHealth,
    isValidPriority,
    isValidWeight,
    isValidContextWindow,
    isValidMaxOutputTokens,
    isValidUrl,
    normalizeEndpoint,
    sanitizeTags,
    removeDuplicateDependencies
} = require('./helpers');

const ALLOWED_MODEL_FIELDS = new Set([
    ...Object.keys(DEFAULT_MODEL),
    'createdBy',
    'updatedBy',
    'certifiedBy',
    'certifiedAt',
    'decertifiedBy',
    'decertifiedAt',
    'decertificationReason',
    'certificationMetadata',
    'certificationRequirements',
    'homepage',
    'documentation',
    'uptime',
    'reliability',
    'benchmarkScore',
    'providerTrust',
    'latencyMs',
    'lastHealthCheck',
    'healthHistory',
    'dependencies',
    'tags',
    'metadata',
    'certified'
]);

function validateModel(model, strict = false) {
    const errors = [];
    const warnings = [];

    if (strict) {
        if (!model.name) {
            errors.push('Name is required');
        } else if (!isValidModelName(model.name)) {
            errors.push('Name is invalid (length 1-200)');
        }

        if (!model.provider) {
            errors.push('Provider is required');
        } else if (!Object.values(PROVIDERS).includes(model.provider)) {
            errors.push(`Provider "${model.provider}" is not supported`);
        }

        if (!model.family) {
            errors.push('Family is required');
        } else if (!Object.values(FAMILIES).includes(model.family)) {
            errors.push(`Family "${model.family}" is not supported`);
        }

        if (!model.version) {
            errors.push('Version is required');
        } else if (!isValidVersion(model.version)) {
            errors.push('Version must be in format X.Y.Z');
        }
    }

    if (model.id && !isValidModelId(model.id)) {
        errors.push('ID is invalid (alphanumeric, dots, underscores, hyphens)');
    }

    if (model.status && !Object.values(MODEL_STATUS).includes(model.status)) {
        errors.push(`Status "${model.status}" is not valid`);
    }

    if (model.runtimeStatus && !Object.values(RUNTIME_STATUS).includes(model.runtimeStatus)) {
        errors.push(`Runtime status "${model.runtimeStatus}" is not valid`);
    }

    if (model.availability && !Object.values(AVAILABILITY).includes(model.availability)) {
        errors.push(`Availability "${model.availability}" is not valid`);
    }

    if (model.category && !Object.values(CATEGORY).includes(model.category)) {
        errors.push(`Category "${model.category}" is not valid`);
    }

    if (model.modality && !Object.values(MODALITY).includes(model.modality)) {
        errors.push(`Modality "${model.modality}" is not valid`);
    }

    if (model.costProfile && !Object.values(COST_TIER).includes(model.costProfile)) {
        errors.push(`Cost profile "${model.costProfile}" is not valid`);
    }

    if (model.health !== undefined && !isValidHealth(model.health)) {
        errors.push('Health must be between 0 and 100');
    }

    if (model.priority !== undefined && !isValidPriority(model.priority)) {
        errors.push('Priority must be between 0 and 100');
    }

    if (model.weight !== undefined && !isValidWeight(model.weight)) {
        errors.push('Weight must be between 1 and 100');
    }

    if (model.contextWindow !== undefined && !isValidContextWindow(model.contextWindow)) {
        errors.push('Context window must be between 1 and 10,000,000');
    }

    if (model.maxOutputTokens !== undefined && !isValidMaxOutputTokens(model.maxOutputTokens)) {
        errors.push('Max output tokens must be between 1 and 1,000,000');
    }

    if (model.endpoint && !isValidUrl(model.endpoint)) {
        errors.push('Endpoint must be a valid URL');
    }

    if (model.homepage && !isValidUrl(model.homepage)) {
        errors.push('Homepage must be a valid URL');
    }

    if (model.documentation && !isValidUrl(model.documentation)) {
        errors.push('Documentation must be a valid URL');
    }

    if (model.dependencies && !Array.isArray(model.dependencies)) {
        errors.push('Dependencies must be an array');
    }

    if (model.tags && !Array.isArray(model.tags)) {
        errors.push('Tags must be an array');
    }

    if (model.metadata && typeof model.metadata !== 'object') {
        errors.push('Metadata must be an object');
    }

    if (model.certified !== undefined && typeof model.certified !== 'boolean') {
        errors.push('Certified must be a boolean');
    }

    if (model.uptime !== undefined && (typeof model.uptime !== 'number' || model.uptime < 0 || model.uptime > 100)) {
        errors.push('Uptime must be between 0 and 100');
    }

    if (model.reliability !== undefined && (typeof model.reliability !== 'number' || model.reliability < 0 || model.reliability > 100)) {
        errors.push('Reliability must be between 0 and 100');
    }

    if (model.benchmarkScore !== undefined && (typeof model.benchmarkScore !== 'number' || model.benchmarkScore < 0 || model.benchmarkScore > 100)) {
        errors.push('Benchmark score must be between 0 and 100');
    }

    if (model.providerTrust !== undefined && (typeof model.providerTrust !== 'number' || model.providerTrust < 0 || model.providerTrust > 100)) {
        errors.push('Provider trust must be between 0 and 100');
    }

    if (model.latencyMs !== undefined && (typeof model.latencyMs !== 'number' || model.latencyMs < 0)) {
        errors.push('Latency must be a positive number');
    }

    if (model.createdAt && isNaN(new Date(model.createdAt).getTime())) {
        errors.push('CreatedAt must be a valid ISO date string');
    }

    if (model.updatedAt && isNaN(new Date(model.updatedAt).getTime())) {
        errors.push('UpdatedAt must be a valid ISO date string');
    }

    if (model.certifiedAt && isNaN(new Date(model.certifiedAt).getTime())) {
        errors.push('CertifiedAt must be a valid ISO date string');
    }

    if (model.decertifiedAt && isNaN(new Date(model.decertifiedAt).getTime())) {
        errors.push('DecertifiedAt must be a valid ISO date string');
    }

    if (model.healthHistory && !Array.isArray(model.healthHistory)) {
        errors.push('Health history must be an array');
    }

    if (model.certificationRequirements && typeof model.certificationRequirements !== 'object') {
        errors.push('Certification requirements must be an object');
    }

    if (model.certificationMetadata && typeof model.certificationMetadata !== 'object') {
        errors.push('Certification metadata must be an object');
    }

    const modelKeys = Object.keys(model);
    const unknownKeys = modelKeys.filter(key => !ALLOWED_MODEL_FIELDS.has(key) && !key.startsWith('_'));
    if (unknownKeys.length > 0) {
        warnings.push(`Unknown keys: ${unknownKeys.join(', ')}`);
    }

    return normalizeValidationResult(errors, warnings);
}

function validateModelUpdate(updates) {
    const errors = [];
    const warnings = [];

    if (updates.id) {
        errors.push('ID cannot be updated');
    }

    if (updates.createdAt) {
        errors.push('CreatedAt cannot be updated');
    }

    if (updates.name !== undefined && !isValidModelName(updates.name)) {
        errors.push('Name is invalid (length 1-200)');
    }

    if (updates.provider && !Object.values(PROVIDERS).includes(updates.provider)) {
        errors.push(`Provider "${updates.provider}" is not supported`);
    }

    if (updates.family && !Object.values(FAMILIES).includes(updates.family)) {
        errors.push(`Family "${updates.family}" is not supported`);
    }

    if (updates.version && !isValidVersion(updates.version)) {
        errors.push('Version must be in format X.Y.Z');
    }

    if (updates.status && !Object.values(MODEL_STATUS).includes(updates.status)) {
        errors.push(`Status "${updates.status}" is not valid`);
    }

    if (updates.runtimeStatus && !Object.values(RUNTIME_STATUS).includes(updates.runtimeStatus)) {
        errors.push(`Runtime status "${updates.runtimeStatus}" is not valid`);
    }

    if (updates.availability && !Object.values(AVAILABILITY).includes(updates.availability)) {
        errors.push(`Availability "${updates.availability}" is not valid`);
    }

    if (updates.category && !Object.values(CATEGORY).includes(updates.category)) {
        errors.push(`Category "${updates.category}" is not valid`);
    }

    if (updates.modality && !Object.values(MODALITY).includes(updates.modality)) {
        errors.push(`Modality "${updates.modality}" is not valid`);
    }

    if (updates.costProfile && !Object.values(COST_TIER).includes(updates.costProfile)) {
        errors.push(`Cost profile "${updates.costProfile}" is not valid`);
    }

    if (updates.health !== undefined && !isValidHealth(updates.health)) {
        errors.push('Health must be between 0 and 100');
    }

    if (updates.priority !== undefined && !isValidPriority(updates.priority)) {
        errors.push('Priority must be between 0 and 100');
    }

    if (updates.weight !== undefined && !isValidWeight(updates.weight)) {
        errors.push('Weight must be between 1 and 100');
    }

    if (updates.contextWindow !== undefined && !isValidContextWindow(updates.contextWindow)) {
        errors.push('Context window must be between 1 and 10,000,000');
    }

    if (updates.maxOutputTokens !== undefined && !isValidMaxOutputTokens(updates.maxOutputTokens)) {
        errors.push('Max output tokens must be between 1 and 1,000,000');
    }

    if (updates.endpoint && !isValidUrl(updates.endpoint)) {
        errors.push('Endpoint must be a valid URL');
    }

    if (updates.homepage && !isValidUrl(updates.homepage)) {
        errors.push('Homepage must be a valid URL');
    }

    if (updates.documentation && !isValidUrl(updates.documentation)) {
        errors.push('Documentation must be a valid URL');
    }

    if (updates.dependencies && !Array.isArray(updates.dependencies)) {
        errors.push('Dependencies must be an array');
    }

    if (updates.tags && !Array.isArray(updates.tags)) {
        errors.push('Tags must be an array');
    }

    if (updates.metadata && typeof updates.metadata !== 'object') {
        errors.push('Metadata must be an object');
    }

    if (updates.certified !== undefined && typeof updates.certified !== 'boolean') {
        errors.push('Certified must be a boolean');
    }

    if (updates.uptime !== undefined && (typeof updates.uptime !== 'number' || updates.uptime < 0 || updates.uptime > 100)) {
        errors.push('Uptime must be between 0 and 100');
    }

    if (updates.reliability !== undefined && (typeof updates.reliability !== 'number' || updates.reliability < 0 || updates.reliability > 100)) {
        errors.push('Reliability must be between 0 and 100');
    }

    if (updates.benchmarkScore !== undefined && (typeof updates.benchmarkScore !== 'number' || updates.benchmarkScore < 0 || updates.benchmarkScore > 100)) {
        errors.push('Benchmark score must be between 0 and 100');
    }

    if (updates.providerTrust !== undefined && (typeof updates.providerTrust !== 'number' || updates.providerTrust < 0 || updates.providerTrust > 100)) {
        errors.push('Provider trust must be between 0 and 100');
    }

    if (updates.latencyMs !== undefined && (typeof updates.latencyMs !== 'number' || updates.latencyMs < 0)) {
        errors.push('Latency must be a positive number');
    }

    if (updates.updatedAt && isNaN(new Date(updates.updatedAt).getTime())) {
        errors.push('UpdatedAt must be a valid ISO date string');
    }

    if (updates.certifiedAt && isNaN(new Date(updates.certifiedAt).getTime())) {
        errors.push('CertifiedAt must be a valid ISO date string');
    }

    if (updates.decertifiedAt && isNaN(new Date(updates.decertifiedAt).getTime())) {
        errors.push('DecertifiedAt must be a valid ISO date string');
    }

    if (updates.healthHistory && !Array.isArray(updates.healthHistory)) {
        errors.push('Health history must be an array');
    }

    if (updates.certificationRequirements && typeof updates.certificationRequirements !== 'object') {
        errors.push('Certification requirements must be an object');
    }

    if (updates.certificationMetadata && typeof updates.certificationMetadata !== 'object') {
        errors.push('Certification metadata must be an object');
    }

    const updateKeys = Object.keys(updates);
    const unknownKeys = updateKeys.filter(key => !ALLOWED_MODEL_FIELDS.has(key) && !key.startsWith('_'));
    if (unknownKeys.length > 0) {
        warnings.push(`Unknown keys in update: ${unknownKeys.join(', ')}`);
    }

    return normalizeValidationResult(errors, warnings);
}

function validateProvider(provider) {
    if (!provider || typeof provider !== 'string') {
        return { valid: false, error: 'Provider must be a non-empty string' };
    }
    if (!Object.values(PROVIDERS).includes(provider)) {
        return { valid: false, error: `Provider "${provider}" is not supported` };
    }
    return { valid: true };
}

function validateFamily(family) {
    if (!family || typeof family !== 'string') {
        return { valid: false, error: 'Family must be a non-empty string' };
    }
    if (!Object.values(FAMILIES).includes(family)) {
        return { valid: false, error: `Family "${family}" is not supported` };
    }
    return { valid: true };
}

function validateModelId(id) {
    if (!id || typeof id !== 'string') {
        return { valid: false, error: 'Model ID must be a non-empty string' };
    }
    if (!isValidModelId(id)) {
        return { valid: false, error: 'Model ID is invalid (alphanumeric, dots, underscores, hyphens)' };
    }
    return { valid: true };
}

function validateVersion(version) {
    if (!version || typeof version !== 'string') {
        return { valid: false, error: 'Version must be a non-empty string' };
    }
    if (!isValidVersion(version)) {
        return { valid: false, error: 'Version must be in format X.Y.Z' };
    }
    return { valid: true };
}

function validateEndpoint(endpoint) {
    if (!endpoint || typeof endpoint !== 'string') {
        return { valid: false, error: 'Endpoint must be a non-empty string' };
    }
    const normalized = normalizeEndpoint(endpoint);
    if (!isValidUrl(normalized)) {
        return { valid: false, error: 'Endpoint must be a valid URL' };
    }
    return { valid: true, normalized };
}

function validateCapabilities(capabilities) {
    if (!capabilities) {
        return { valid: true, capabilities: [] };
    }
    if (!Array.isArray(capabilities)) {
        return { valid: false, error: 'Capabilities must be an array' };
    }
    const validCapabilities = Object.keys(CAPABILITY_MAP);
    const invalid = capabilities.filter(c => !validCapabilities.includes(c));
    if (invalid.length > 0) {
        return { valid: false, error: `Invalid capabilities: ${invalid.join(', ')}` };
    }
    return { valid: true, capabilities };
}

function validateDependencies(dependencies) {
    if (!dependencies) {
        return { valid: true, dependencies: [] };
    }
    if (!Array.isArray(dependencies)) {
        return { valid: false, error: 'Dependencies must be an array' };
    }
    const cleaned = removeDuplicateDependencies(dependencies);
    const invalid = cleaned.filter(d => typeof d !== 'string' || d.trim().length === 0);
    if (invalid.length > 0) {
        return { valid: false, error: 'Dependencies must be non-empty strings' };
    }
    return { valid: true, dependencies: cleaned };
}

function validateCertificationRequirements(model) {
    const requirements = {
        health: model.health >= 70,
        runtimeStatus: model.runtimeStatus === 'online' || model.runtimeStatus === 'degraded',
        status: model.status === 'active' || model.status === 'draft',
        endpoint: !!(model.endpoint && isValidUrl(model.endpoint)),
        provider: !!(model.provider && Object.values(PROVIDERS).includes(model.provider)),
        family: !!(model.family && Object.values(FAMILIES).includes(model.family)),
        checksum: !!(model.checksumValid !== false),
        integrity: !!(model.integrityValid !== false),
        benchmarkScore: !!(model.benchmarkScore && model.benchmarkScore >= 70),
        providerTrust: !!(model.providerTrust && model.providerTrust >= 70),
        reliability: !!(model.reliability && model.reliability >= 70),
        noCriticalIssues: !model.criticalIssues || model.criticalIssues.length === 0
    };

    const missing = Object.entries(requirements)
        .filter(([key, value]) => !value)
        .map(([key]) => key);

    const score = Object.values(requirements).filter(v => v).length;
    const total = Object.keys(requirements).length;
    const percentage = total > 0 ? (score / total) * 100 : 0;

    return {
        valid: missing.length === 0,
        score,
        total,
        percentage,
        requirements,
        missing,
        message: missing.length > 0 
            ? `Missing certification requirements: ${missing.join(', ')} (${score}/${total} - ${percentage.toFixed(1)}%)` 
            : `All certification requirements met (${score}/${total} - 100%)`
    };
}

function validateSearchQuery(query) {
    const errors = [];

    if (!query || typeof query !== 'string') {
        return { valid: false, error: 'Search query must be a non-empty string' };
    }

    if (query.length < 2) {
        errors.push('Search query must be at least 2 characters');
    }

    if (query.length > 500) {
        errors.push('Search query must be less than 500 characters');
    }

    const dangerous = /[<>{}()\[\]\\;'"`]/g;
    if (dangerous.test(query)) {
        errors.push('Search query contains invalid characters');
    }

    return {
        valid: errors.length === 0,
        errors,
        sanitized: query.trim().toLowerCase()
    };
}

function validateRegistrySchema(registry) {
    const errors = [];
    const warnings = [];

    if (!registry || typeof registry !== 'object') {
        errors.push('Registry must be an object');
        return { valid: false, errors, warnings };
    }

    if (!registry.version) {
        errors.push('Registry version is required');
    } else if (typeof registry.version !== 'string') {
        errors.push('Registry version must be a string');
    }

    if (!registry.schemaVersion) {
        errors.push('Schema version is required');
    } else if (typeof registry.schemaVersion !== 'string') {
        errors.push('Schema version must be a string');
    }

    if (!registry.registryVersion) {
        errors.push('Registry version is required');
    } else if (typeof registry.registryVersion !== 'string') {
        errors.push('Registry version must be a string');
    }

    if (!registry.migrationVersion) {
        warnings.push('Migration version is recommended');
    }

    if (!registry.models) {
        errors.push('Models array is required');
    } else if (!Array.isArray(registry.models)) {
        errors.push('Models must be an array');
    }

    if (!registry.updatedAt) {
        warnings.push('UpdatedAt is recommended');
    } else if (isNaN(new Date(registry.updatedAt).getTime())) {
        errors.push('UpdatedAt must be a valid ISO date string');
    }

    if (registry.checksum && typeof registry.checksum !== 'string') {
        errors.push('Checksum must be a string');
    }

    return {
        valid: errors.length === 0,
        errors,
        warnings
    };
}

function validateRegistryVersion(registry) {
    const errors = [];
    const warnings = [];

    const currentVersion = '1.0.0';
    const currentSchemaVersion = '1.0.0';
    const currentMigrationVersion = '1.0.0';

    if (!registry.version) {
        errors.push('Registry version is missing');
    } else if (registry.version !== currentVersion) {
        warnings.push(`Registry version ${registry.version} does not match current ${currentVersion}`);
    }

    if (!registry.schemaVersion) {
        errors.push('Schema version is missing');
    } else if (registry.schemaVersion !== currentSchemaVersion) {
        warnings.push(`Schema version ${registry.schemaVersion} does not match current ${currentSchemaVersion}`);
    }

    if (registry.migrationVersion && registry.migrationVersion !== currentMigrationVersion) {
        warnings.push(`Migration version ${registry.migrationVersion} does not match current ${currentMigrationVersion}`);
    }

    return {
        valid: errors.length === 0,
        compatible: warnings.length === 0,
        errors,
        warnings,
        currentVersion,
        currentSchemaVersion,
        currentMigrationVersion
    };
}

function applyProviderDefaults(provider, model) {
    const defaults = PROVIDER_DEFAULTS[provider] || {};
    return {
        ...defaults,
        ...model
    };
}

function normalizeValidationResult(errors, warnings = []) {
    return {
        valid: errors.length === 0,
        errors,
        warnings
    };
}

module.exports = {
    validateModel,
    validateModelUpdate,
    validateProvider,
    validateFamily,
    validateModelId,
    validateVersion,
    validateEndpoint,
    validateCapabilities,
    validateDependencies,
    validateCertificationRequirements,
    validateSearchQuery,
    validateRegistrySchema,
    validateRegistryVersion,
    applyProviderDefaults,
    normalizeValidationResult,
    ALLOWED_MODEL_FIELDS
};