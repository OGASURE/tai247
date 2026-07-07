/**
 * Secret Intelligence Model Registry Engine - Helpers
 * W32 - Model Registry Engine - PRODUCTION FINAL
 */

const crypto = require('crypto');
const { VALIDATION, CAPABILITY_MAP } = require('./constants');

const ENCRYPTION_ALGORITHM = 'aes-256-gcm';
const KEY_LENGTH = 32;
const IV_LENGTH = 16;
const AUTH_TAG_LENGTH = 16;

function generateId(prefix = 'model') {
    const timestamp = Date.now().toString(36);
    const random = crypto.randomBytes(8).toString('hex');
    return `${prefix}_${timestamp}_${random}`;
}

function generateChecksum(data) {
    const str = typeof data === 'string' ? data : JSON.stringify(data);
    return crypto.createHash('sha256').update(str).digest('hex');
}

function generateEncryptionKey(length = KEY_LENGTH) {
    if (length < 16 || length > 64) {
        throw new Error('Encryption key length must be between 16 and 64 bytes');
    }
    return crypto.randomBytes(length).toString('base64');
}

function encryptData(data, key) {
    if (!data || typeof data !== 'string') {
        throw new Error('Data to encrypt must be a non-empty string');
    }
    
    let keyBuffer;
    try {
        keyBuffer = Buffer.from(key, 'base64');
    } catch (e) {
        throw new Error('Invalid encryption key format: must be base64 encoded');
    }
    
    if (keyBuffer.length !== KEY_LENGTH) {
        throw new Error(`Invalid key length: expected ${KEY_LENGTH} bytes, got ${keyBuffer.length}`);
    }
    
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv(ENCRYPTION_ALGORITHM, keyBuffer, iv);
    
    let encrypted = cipher.update(data, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const tag = cipher.getAuthTag().toString('hex');
    
    return {
        encrypted: encrypted,
        iv: iv.toString('hex'),
        tag: tag
    };
}

function decryptData(encryptedData, key) {
    if (!encryptedData || typeof encryptedData !== 'object') {
        throw new Error('Invalid encrypted data: must be an object');
    }
    
    if (!encryptedData.encrypted || typeof encryptedData.encrypted !== 'string') {
        throw new Error('Invalid encrypted data: missing or invalid encrypted field');
    }
    
    if (!encryptedData.iv || typeof encryptedData.iv !== 'string') {
        throw new Error('Invalid encrypted data: missing or invalid iv field');
    }
    
    if (!encryptedData.tag || typeof encryptedData.tag !== 'string') {
        throw new Error('Invalid encrypted data: missing or invalid tag field');
    }
    
    let keyBuffer;
    try {
        keyBuffer = Buffer.from(key, 'base64');
    } catch (e) {
        throw new Error('Invalid encryption key format: must be base64 encoded');
    }
    
    if (keyBuffer.length !== KEY_LENGTH) {
        throw new Error(`Invalid key length: expected ${KEY_LENGTH} bytes, got ${keyBuffer.length}`);
    }
    
    let ivBuffer;
    let tagBuffer;
    let encryptedBuffer;
    
    try {
        ivBuffer = Buffer.from(encryptedData.iv, 'hex');
        if (ivBuffer.length !== IV_LENGTH) {
            throw new Error(`Invalid IV length: expected ${IV_LENGTH} bytes, got ${ivBuffer.length}`);
        }
    } catch (e) {
        throw new Error('Invalid IV: must be a valid hex string');
    }
    
    try {
        tagBuffer = Buffer.from(encryptedData.tag, 'hex');
        if (tagBuffer.length !== AUTH_TAG_LENGTH) {
            throw new Error(`Invalid auth tag length: expected ${AUTH_TAG_LENGTH} bytes, got ${tagBuffer.length}`);
        }
    } catch (e) {
        throw new Error('Invalid auth tag: must be a valid hex string');
    }
    
    try {
        encryptedBuffer = Buffer.from(encryptedData.encrypted, 'hex');
    } catch (e) {
        throw new Error('Invalid encrypted data: must be a valid hex string');
    }
    
    try {
        const decipher = crypto.createDecipheriv(ENCRYPTION_ALGORITHM, keyBuffer, ivBuffer);
        decipher.setAuthTag(tagBuffer);
        let decrypted = decipher.update(encryptedBuffer, 'hex', 'utf8');
        decrypted += decipher.final('utf8');
        return decrypted;
    } catch (e) {
        throw new Error(`Decryption failed: ${e.message}`);
    }
}

function isValidModelId(id) {
    if (!id || typeof id !== 'string') return false;
    return VALIDATION.id.pattern.test(id);
}

function isValidModelName(name) {
    if (!name || typeof name !== 'string') return false;
    return name.length >= VALIDATION.name.minLength && name.length <= VALIDATION.name.maxLength;
}

function isValidVersion(version) {
    if (!version || typeof version !== 'string') return false;
    return VALIDATION.version.pattern.test(version);
}

function isValidHealth(health) {
    return typeof health === 'number' && health >= VALIDATION.health.min && health <= VALIDATION.health.max;
}

function isValidPriority(priority) {
    return typeof priority === 'number' && priority >= VALIDATION.priority.min && priority <= VALIDATION.priority.max;
}

function isValidWeight(weight) {
    return typeof weight === 'number' && weight >= VALIDATION.weight.min && weight <= VALIDATION.weight.max;
}

function isValidContextWindow(contextWindow) {
    return typeof contextWindow === 'number' && contextWindow >= VALIDATION.contextWindow.min && contextWindow <= VALIDATION.contextWindow.max;
}

function isValidMaxOutputTokens(maxOutputTokens) {
    return typeof maxOutputTokens === 'number' && maxOutputTokens >= VALIDATION.maxOutputTokens.min && maxOutputTokens <= VALIDATION.maxOutputTokens.max;
}

function isValidUrl(url) {
    try {
        new URL(url);
        return true;
    } catch (e) {
        return false;
    }
}

function deepClone(obj) {
    if (typeof structuredClone === 'function') {
        try {
            return structuredClone(obj);
        } catch (e) {
            return fallbackDeepClone(obj);
        }
    }
    return fallbackDeepClone(obj);
}

function fallbackDeepClone(obj) {
    if (obj === null || typeof obj !== 'object') return obj;
    
    if (obj instanceof Date) return new Date(obj.getTime());
    if (obj instanceof Buffer) return Buffer.from(obj);
    if (obj instanceof Map) {
        const map = new Map();
        for (const [key, value] of obj) {
            map.set(deepClone(key), deepClone(value));
        }
        return map;
    }
    if (obj instanceof Set) {
        const set = new Set();
        for (const value of obj) {
            set.add(deepClone(value));
        }
        return set;
    }
    if (obj instanceof RegExp) return new RegExp(obj.source, obj.flags);
    if (obj instanceof Array) return obj.map(item => deepClone(item));
    
    const cloned = {};
    for (const key of Object.keys(obj)) {
        const value = obj[key];
        if (value !== undefined) {
            cloned[key] = deepClone(value);
        }
    }
    return cloned;
}

function normalizeModel(model) {
    const normalized = { ...model };
    if (!normalized.id) { normalized.id = generateId(); }
    if (normalized.name) { normalized.name = normalized.name.trim(); }
    if (normalized.provider) { normalized.provider = normalized.provider.toLowerCase().trim(); }
    if (normalized.family) { normalized.family = normalized.family.toLowerCase().trim(); }
    if (normalized.version) { normalized.version = normalized.version.trim(); }
    if (normalized.description) { normalized.description = normalized.description.trim(); }
    if (normalized.endpoint) { normalized.endpoint = normalizeEndpoint(normalized.endpoint); }
    if (normalized.homepage) { normalized.homepage = normalizeEndpoint(normalized.homepage); }
    if (normalized.documentation) { normalized.documentation = normalizeEndpoint(normalized.documentation); }
    
    if (normalized.dependencies && !Array.isArray(normalized.dependencies)) {
        normalized.dependencies = [normalized.dependencies];
    }
    if (normalized.dependencies && Array.isArray(normalized.dependencies)) {
        normalized.dependencies = [...new Set(normalized.dependencies.filter(d => d && typeof d === 'string' && d.trim().length > 0))];
    }
    
    if (normalized.tags && !Array.isArray(normalized.tags)) {
        normalized.tags = [normalized.tags];
    }
    if (normalized.tags && Array.isArray(normalized.tags)) {
        normalized.tags = [...new Set(normalized.tags.filter(t => t && typeof t === 'string' && t.trim().length > 0).map(t => t.trim().toLowerCase()))];
    }
    
    if (!normalized.metadata || typeof normalized.metadata !== 'object') {
        normalized.metadata = {};
    }
    if (!normalized.createdAt) {
        normalized.createdAt = new Date().toISOString();
    }
    normalized.updatedAt = new Date().toISOString();
    return normalized;
}

function modelSupportsCapability(model, capability) {
    const field = CAPABILITY_MAP[capability.toLowerCase()];
    if (!field) return false;
    return !!model[field];
}

function getModelCapabilities(model) {
    const capabilities = [];
    for (const [capability, field] of Object.entries(CAPABILITY_MAP)) {
        if (model[field]) {
            capabilities.push(capability);
        }
    }
    return capabilities;
}

function calculateModelScore(model, weights = {}) {
    const w = {
        health: weights.health || 0.6,
        priority: weights.priority || 0.3,
        weight: weights.weight || 0.1,
        certification: weights.certification || 0.2,
        uptime: weights.uptime || 0.15,
        reliability: weights.reliability || 0.15,
        cost: weights.cost || 0.1,
        contextWindow: weights.contextWindow || 0.05,
        latency: weights.latency || 0.1,
        benchmark: weights.benchmark || 0.1,
        providerTrust: weights.providerTrust || 0.1,
        ...weights
    };
    
    const totalWeight = Object.values(w).reduce((sum, val) => sum + val, 0);
    if (totalWeight === 0) return 0;
    
    let score = 0;
    
    if (model.health && model.health > 0) {
        score += (model.health / 100) * w.health;
    }
    
    if (model.priority && model.priority > 0) {
        score += (model.priority / 100) * w.priority;
    }
    
    if (model.weight && model.weight > 0) {
        score += (model.weight / 100) * w.weight;
    }
    
    if (model.certified) {
        score += w.certification;
    }
    
    if (model.uptime !== undefined && model.uptime > 0) {
        score += (model.uptime / 100) * w.uptime;
    }
    
    if (model.reliability !== undefined && model.reliability > 0) {
        score += (model.reliability / 100) * w.reliability;
    }
    
    if (model.benchmarkScore !== undefined && model.benchmarkScore > 0) {
        score += (model.benchmarkScore / 100) * w.benchmark;
    }
    
    if (model.providerTrust !== undefined && model.providerTrust > 0) {
        score += (model.providerTrust / 100) * w.providerTrust;
    }
    
    if (model.costProfile) {
        const costMap = { free: 1.0, low: 0.8, medium: 0.5, high: 0.3, premium: 0.1 };
        score += (costMap[model.costProfile] || 0.5) * w.cost;
    }
    
    if (model.contextWindow && model.contextWindow > 0) {
        const maxWindow = 10000000;
        score += (Math.min(model.contextWindow / maxWindow, 1)) * w.contextWindow;
    }
    
    if (model.latencyMs !== undefined && model.latencyMs > 0) {
        const latencyScore = Math.max(0, 1 - (model.latencyMs / 5000));
        score += latencyScore * w.latency;
    }
    
    if (model.status === 'active') {
        score += 0.05;
    } else if (model.status === 'deprecated') {
        score -= 0.1;
    }
    
    if (model.runtimeStatus === 'offline') {
        score -= 0.2;
    } else if (model.runtimeStatus === 'degraded') {
        score -= 0.1;
    } else if (model.runtimeStatus === 'maintenance') {
        score -= 0.05;
    } else if (model.runtimeStatus === 'online') {
        score += 0.05;
    }
    
    return Math.max(0, Math.min(100, (score / totalWeight) * 100));
}

function formatTimestamp(timestamp) {
    const date = typeof timestamp === 'string' ? new Date(timestamp) : timestamp;
    return date.toISOString();
}

function detectProviderFromEndpoint(endpoint) {
    if (!endpoint) return null;
    const url = endpoint.toLowerCase();
    if (url.includes('openai')) return 'openai';
    if (url.includes('anthropic')) return 'anthropic';
    if (url.includes('googleapis') || url.includes('generativelanguage')) return 'google';
    if (url.includes('groq')) return 'groq';
    if (url.includes('deepseek')) return 'deepseek';
    if (url.includes('ollama')) return 'ollama';
    if (url.includes('huggingface')) return 'huggingface';
    if (url.includes('together')) return 'together';
    if (url.includes('replicate')) return 'replicate';
    if (url.includes('cohere')) return 'cohere';
    if (url.includes('ai21')) return 'ai21';
    if (url.includes('cerebras')) return 'cerebras';
    if (url.includes('qwen')) return 'qwen';
    if (url.includes('openrouter')) return 'openrouter';
    if (url.includes('azure') && url.includes('openai')) return 'azure_openai';
    if (url.includes('bedrock') || url.includes('aws')) return 'bedrock';
    if (url.includes('vertexai') || url.includes('vertex')) return 'vertex_ai';
    if (url.includes('sambanova')) return 'sambanova';
    if (url.includes('fireworks')) return 'fireworks';
    if (url.includes('nebius')) return 'nebius';
    if (url.includes('xai') || url.includes('x.ai')) return 'xai';
    return null;
}

function compareVersions(v1, v2) {
    const normalize = (version) => {
        const parts = version.split('-');
        const main = parts[0].split('.').map(Number);
        const pre = parts.slice(1).join('-');
        return { main, pre };
    };
    
    const n1 = normalize(v1);
    const n2 = normalize(v2);
    
    for (let i = 0; i < Math.max(n1.main.length, n2.main.length); i++) {
        const num1 = n1.main[i] || 0;
        const num2 = n2.main[i] || 0;
        if (num1 !== num2) return num1 < num2 ? -1 : 1;
    }
    
    const hasPre1 = !!n1.pre;
    const hasPre2 = !!n2.pre;
    
    if (hasPre1 && !hasPre2) return -1;
    if (!hasPre1 && hasPre2) return 1;
    if (hasPre1 && hasPre2) {
        return n1.pre.localeCompare(n2.pre);
    }
    
    return 0;
}

function filterByRuntimeStatus(models, status) {
    if (!status) return models;
    const statuses = Array.isArray(status) ? status : [status];
    return models.filter(m => statuses.includes(m.runtimeStatus));
}

function filterByAvailability(models, availability) {
    if (!availability) return models;
    const availabilities = Array.isArray(availability) ? availability : [availability];
    return models.filter(m => availabilities.includes(m.availability));
}

function filterByCategory(models, category) {
    if (!category) return models;
    const categories = Array.isArray(category) ? category : [category];
    return models.filter(m => categories.includes(m.category));
}

function filterByModality(models, modality) {
    if (!modality) return models;
    const modalities = Array.isArray(modality) ? modality : [modality];
    return models.filter(m => modalities.includes(m.modality));
}

function filterByCertification(models, certified = true) {
    return models.filter(m => m.certified === certified);
}

function filterByHealth(models, minHealth = 70) {
    return models.filter(m => m.health >= minHealth);
}

function filterByCostProfile(models, costProfiles) {
    if (!costProfiles) return models;
    const costs = Array.isArray(costProfiles) ? costProfiles : [costProfiles];
    return models.filter(m => costs.includes(m.costProfile));
}

function filterByProvider(models, providers) {
    if (!providers) return models;
    const providerList = Array.isArray(providers) ? providers : [providers];
    return models.filter(m => providerList.includes(m.provider));
}

function filterByFamily(models, families) {
    if (!families) return models;
    const familyList = Array.isArray(families) ? families : [families];
    return models.filter(m => familyList.includes(m.family));
}

function sortModelsByScore(models, order = 'desc', weights = {}) {
    const sorted = [...models];
    sorted.sort((a, b) => {
        const scoreA = calculateModelScore(a, weights);
        const scoreB = calculateModelScore(b, weights);
        return order === 'desc' ? scoreB - scoreA : scoreA - scoreB;
    });
    return sorted;
}

function groupModelsByProvider(models) {
    const grouped = {};
    for (const model of models) {
        const provider = model.provider || 'unknown';
        if (!grouped[provider]) { grouped[provider] = []; }
        grouped[provider].push(model);
    }
    return grouped;
}

function groupModelsByFamily(models) {
    const grouped = {};
    for (const model of models) {
        const family = model.family || 'unknown';
        if (!grouped[family]) { grouped[family] = []; }
        grouped[family].push(model);
    }
    return grouped;
}

function groupModelsByStatus(models) {
    const grouped = {};
    for (const model of models) {
        const status = model.status || 'unknown';
        if (!grouped[status]) { grouped[status] = []; }
        grouped[status].push(model);
    }
    return grouped;
}

function safeJsonParse(str, fallback = null) {
    try {
        return JSON.parse(str);
    } catch (e) {
        return fallback;
    }
}

function safeJsonStringify(obj, fallback = '{}') {
    try {
        return JSON.stringify(obj);
    } catch (e) {
        return fallback;
    }
}

function isObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isEmptyObject(obj) {
    return isObject(obj) && Object.keys(obj).length === 0;
}

function truncateString(str, maxLength = 100, suffix = '...') {
    if (!str || typeof str !== 'string') return str;
    if (str.length <= maxLength) return str;
    return str.substring(0, maxLength - suffix.length) + suffix;
}

function sanitizeTags(tags) {
    if (!tags || !Array.isArray(tags)) return [];
    return tags
        .filter(t => typeof t === 'string' && t.trim().length > 0)
        .map(t => t.trim().toLowerCase())
        .filter((t, i, arr) => arr.indexOf(t) === i);
}

function normalizeEndpoint(endpoint) {
    if (!endpoint || typeof endpoint !== 'string') return '';
    const trimmed = endpoint.trim();
    if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
        return `https://${trimmed}`;
    }
    return trimmed;
}

function removeDuplicateDependencies(dependencies) {
    if (!dependencies || !Array.isArray(dependencies)) return [];
    return [...new Set(dependencies.filter(d => d && typeof d === 'string' && d.trim().length > 0))];
}

function removeDuplicateTags(tags) {
    if (!tags || !Array.isArray(tags)) return [];
    return [...new Set(tags.filter(t => t && typeof t === 'string' && t.trim().length > 0).map(t => t.trim().toLowerCase()))];
}

module.exports = {
    generateId,
    generateChecksum,
    generateEncryptionKey,
    encryptData,
    decryptData,
    isValidModelId,
    isValidModelName,
    isValidVersion,
    isValidHealth,
    isValidPriority,
    isValidWeight,
    isValidContextWindow,
    isValidMaxOutputTokens,
    isValidUrl,
    deepClone,
    fallbackDeepClone,
    normalizeModel,
    modelSupportsCapability,
    getModelCapabilities,
    calculateModelScore,
    formatTimestamp,
    detectProviderFromEndpoint,
    compareVersions,
    filterByRuntimeStatus,
    filterByAvailability,
    filterByCategory,
    filterByModality,
    filterByCertification,
    filterByHealth,
    filterByCostProfile,
    filterByProvider,
    filterByFamily,
    sortModelsByScore,
    groupModelsByProvider,
    groupModelsByFamily,
    groupModelsByStatus,
    safeJsonParse,
    safeJsonStringify,
    isObject,
    isEmptyObject,
    truncateString,
    sanitizeTags,
    normalizeEndpoint,
    removeDuplicateDependencies,
    removeDuplicateTags
};