#!/bin/bash
# =============================================================================
# 36gf2w32_secret_intelligence_model_registry_engine.sh
# Secret Intelligence Model Registry Engine (W32) Installer
# =============================================================================
# Architecture: W31 Feature Flag Engine (production reference implementation)
# =============================================================================

set -e
set -o pipefail

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

ENGINE_NAME="secretIntelligenceModelRegistryEngine"
ENGINE_DIR="src/services/taiCore/${ENGINE_NAME}"
DOCS_DIR="docs/secret-intelligence/w32-model-registry"
TESTS_DIR="tests"
BACKUP_SUFFIX=".backup.$(date +%Y%m%d_%H%M%S)"

TOTAL_STEPS=35
CURRENT_STEP=0

ERROR_OCCURRED=0
ROLLBACK_NEEDED=0
BACKUP_FILES=()
BACKUP_DIRS=()

print_header() {
    echo -e "\n${BLUE}╔══════════════════════════════════════════════════════════════════╗${NC}"
    echo -e "${BLUE}║${NC}  ${GREEN}W32 Secret Intelligence Model Registry Engine Installer${NC}    ${BLUE}║${NC}"
    echo -e "${BLUE}╚══════════════════════════════════════════════════════════════════╝${NC}"
}

print_step() {
    CURRENT_STEP=$((CURRENT_STEP + 1))
    echo -e "\n${BLUE}[${CURRENT_STEP}/${TOTAL_STEPS}]${NC} ${YELLOW}$1${NC}"
}

print_success() {
    echo -e "${GREEN}✓${NC} $1"
}

print_error() {
    echo -e "${RED}✗${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}⚠${NC} $1"
}

backup_file() {
    local file="$1"
    if [ -f "$file" ]; then
        local backup="${file}${BACKUP_SUFFIX}"
        cp "$file" "$backup"
        BACKUP_FILES+=("$backup")
        print_success "Backed up: $file"
    fi
}

backup_directory() {
    local dir="$1"
    if [ -d "$dir" ]; then
        local backup="${dir}${BACKUP_SUFFIX}"
        cp -r "$dir" "$backup"
        BACKUP_DIRS+=("$backup")
        print_success "Backed up directory: $dir"
    fi
}

rollback() {
    echo -e "\n${RED}ROLLBACK INITIATED${NC}"
    for backup in "${BACKUP_DIRS[@]}"; do
        local original="${backup%${BACKUP_SUFFIX}}"
        if [ -d "$backup" ]; then
            rm -rf "$original"
            mv "$backup" "$original"
        fi
    done
    for backup in "${BACKUP_FILES[@]}"; do
        local original="${backup%${BACKUP_SUFFIX}}"
        if [ -f "$backup" ]; then
            mv "$backup" "$original"
        fi
    done
    if [ -d "$ENGINE_DIR" ] && [ ! -d "${ENGINE_DIR}${BACKUP_SUFFIX}" ]; then
        rm -rf "$ENGINE_DIR"
    fi
    if [ -d "$DOCS_DIR" ] && [ ! -d "${DOCS_DIR}${BACKUP_SUFFIX}" ]; then
        rm -rf "$DOCS_DIR"
    fi
    if [ -f "${TESTS_DIR}/secret-intelligence-model-registry-engine.test.js" ]; then
        rm -f "${TESTS_DIR}/secret-intelligence-model-registry-engine.test.js"
    fi
    echo -e "\n${GREEN}Rollback completed${NC}"
    exit 1
}

trap 'if [ $? -ne 0 ]; then ERROR_OCCURRED=1; rollback; fi' ERR

print_header

print_step "Checking environment..."
if [ ! -d "src/services/taiCore" ]; then
    print_error "src/services/taiCore directory not found"
    exit 1
fi
print_success "Environment check passed"

print_step "Checking existing installation..."
if [ -d "$ENGINE_DIR" ]; then
    print_warning "Engine directory already exists"
    backup_directory "$ENGINE_DIR"
fi
print_success "Pre-installation checks passed"

print_step "Backing up existing files..."
backup_file "src/services/taiCore/index.js"
print_success "Backups completed"

print_step "Creating directories..."
mkdir -p "$ENGINE_DIR"
mkdir -p "$DOCS_DIR"
mkdir -p "data/registries/model/backups"
mkdir -p "data/registries/model/migrations"
mkdir -p "data/registries/model/audit"
mkdir -p "data/registries/model/encryption"
mkdir -p "data/registries/model/locks"
mkdir -p "data/registries/model/health"
print_success "Directories created"

print_step "Writing constants.js..."
cat > "${ENGINE_DIR}/constants.js" << 'EOF'
/**
 * Secret Intelligence Model Registry Engine - Constants
 * W32 - Model Registry Engine - PRODUCTION FINAL
 */

const MODEL_STATUS = {
    DRAFT: 'draft',
    ACTIVE: 'active',
    DEPRECATED: 'deprecated',
    ARCHIVED: 'archived'
};

const RUNTIME_STATUS = {
    ONLINE: 'online',
    OFFLINE: 'offline',
    DEGRADED: 'degraded',
    MAINTENANCE: 'maintenance',
    UNKNOWN: 'unknown'
};

const AVAILABILITY = {
    PUBLIC: 'public',
    PRIVATE: 'private',
    RESTRICTED: 'restricted',
    INTERNAL: 'internal'
};

const CATEGORY = {
    CHAT: 'chat',
    EMBEDDING: 'embedding',
    IMAGE_GENERATION: 'image_generation',
    AUDIO: 'audio',
    VISION: 'vision',
    REASONING: 'reasoning',
    CODE: 'code',
    SEARCH: 'search',
    RAG: 'rag',
    MEMORY: 'memory',
    SAFETY: 'safety',
    POLICY: 'policy',
    MULTIMODAL: 'multimodal'
};

const MODALITY = {
    TEXT: 'text',
    VISION: 'vision',
    AUDIO: 'audio',
    IMAGE: 'image',
    VIDEO: 'video',
    MULTIMODAL: 'multimodal'
};

const COST_TIER = {
    FREE: 'free',
    LOW: 'low',
    MEDIUM: 'medium',
    HIGH: 'high',
    PREMIUM: 'premium'
};

const PROVIDERS = {
    OPENAI: 'openai',
    ANTHROPIC: 'anthropic',
    GOOGLE: 'google',
    GROQ: 'groq',
    DEEPSEEK: 'deepseek',
    META: 'meta',
    MISTRAL: 'mistral',
    QWEN: 'qwen',
    PHI: 'phi',
    OLLAMA: 'ollama',
    CEREBRAS: 'cerebras',
    HUGGINGFACE: 'huggingface',
    TOGETHER: 'together',
    REPLICATE: 'replicate',
    COHERE: 'cohere',
    AI21: 'ai21'
};

const FAMILIES = {
    GPT: 'gpt',
    CLAUDE: 'claude',
    GEMINI: 'gemini',
    LLAMA: 'llama',
    MISTRAL: 'mistral',
    QWEN: 'qwen',
    PHI: 'phi',
    DEEPSEEK: 'deepseek',
    GROQ: 'groq',
    CEREBRAS: 'cerebras'
};

const DEFAULT_MODEL = {
    status: MODEL_STATUS.DRAFT,
    runtimeStatus: RUNTIME_STATUS.UNKNOWN,
    availability: AVAILABILITY.PRIVATE,
    category: CATEGORY.CHAT,
    modality: MODALITY.TEXT,
    costProfile: COST_TIER.MEDIUM,
    contextWindow: 4096,
    maxOutputTokens: 1024,
    supportsStreaming: false,
    supportsVision: false,
    supportsAudio: false,
    supportsImageGeneration: false,
    supportsToolCalling: false,
    supportsFunctionCalling: false,
    supportsEmbeddings: false,
    supportsJSON: false,
    supportsReasoning: false,
    supportsWebSearch: false,
    supportsFineTuning: false,
    supportsCaching: false,
    supportsBatch: false,
    supportsRealtime: false,
    supportsThinking: false,
    supportsParallelCalls: false,
    supportsMultimodal: false,
    supportsRAG: false,
    supportsMemory: false,
    supportsSafetyFiltering: false,
    supportsPolicyExecution: false,
    supportsStructuredOutput: false,
    supportsCodeGeneration: false,
    supportsLongContext: false,
    supportsOfflineExecution: false,
    certified: false,
    health: 0,
    priority: 0,
    weight: 1,
    dependencies: [],
    tags: [],
    metadata: {}
};

const REGISTRY_CONFIG = {
    registryVersion: '1.0.0',
    schemaVersion: '1.0.0',
    migrationVersion: '1.0.0',
    maxModels: 1000,
    requireCertification: false,
    allowDuplicateProviders: false,
    enforceVersioning: true,
    autoDiscover: true,
    backupOnStartup: true,
    backupInterval: 86400000,
    maxBackups: 10,
    storagePath: 'data/registries/model',
    lockTimeout: 30000,
    lockRetryInterval: 100,
    lockStaleThreshold: 60000,
    enableEncryption: true,
    encryptionAlgorithm: 'aes-256-gcm',
    encryptionKeyPath: 'data/registries/model/encryption/key',
    enableAudit: true,
    auditLogPath: 'data/registries/model/audit',
    auditRetentionDays: 90,
    healthPollingEnabled: true,
    healthPollingInterval: 300000,
    healthCheckTimeout: 10000,
    healthHistorySize: 100,
    healthDegradationThreshold: 3,
    computeChecksum: true,
    verifyOnLoad: true,
    verifyOnSave: true,
    routerCacheTTL: 60000,
    maxRouterResults: 20
};

const ROUTER_QUERY = {
    BEST_REASONING: 'best_reasoning',
    CHEAPEST_ONLINE: 'cheapest_online',
    FASTEST_CERTIFIED: 'fastest_certified',
    BEST_MULTIMODAL: 'best_multimodal',
    FALLBACK_PROVIDER: 'fallback_provider',
    BEST_COST_PERFORMANCE: 'best_cost_performance',
    LOWEST_LATENCY: 'lowest_latency',
    HIGHEST_RELIABILITY: 'highest_reliability'
};

const VALIDATION = {
    id: {
        pattern: /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/,
        minLength: 1,
        maxLength: 100
    },
    name: {
        minLength: 1,
        maxLength: 200
    },
    provider: {
        allowed: Object.values(PROVIDERS)
    },
    family: {
        allowed: Object.values(FAMILIES)
    },
    version: {
        pattern: /^\d+\.\d+\.\d+$/
    },
    contextWindow: {
        min: 1,
        max: 10000000
    },
    maxOutputTokens: {
        min: 1,
        max: 1000000
    },
    health: {
        min: 0,
        max: 100
    },
    priority: {
        min: 0,
        max: 100
    },
    weight: {
        min: 1,
        max: 100
    }
};

const SEARCH_CONFIG = {
    maxResults: 100,
    minScore: 0.3,
    defaultLimit: 20
};

const DASHBOARD_CONFIG = {
    cacheDuration: 60000,
    refreshInterval: 300000
};

const REPORT_CONFIG = {
    includeSeeds: true,
    includeMetadata: true,
    includeHealth: true,
    includeCertification: true,
    includeCapabilities: true,
    includeAudit: false,
    format: 'json'
};

const STATISTICS_CONFIG = {
    computeAggregates: true,
    computeDistributions: true,
    computeTrends: true,
    maxHistoryPoints: 100
};

const CAPABILITY_MAP = {
    'vision': 'supportsVision',
    'audio': 'supportsAudio',
    'image': 'supportsImageGeneration',
    'tools': 'supportsToolCalling',
    'functions': 'supportsFunctionCalling',
    'embeddings': 'supportsEmbeddings',
    'json': 'supportsJSON',
    'reasoning': 'supportsReasoning',
    'search': 'supportsWebSearch',
    'finetuning': 'supportsFineTuning',
    'caching': 'supportsCaching',
    'batch': 'supportsBatch',
    'realtime': 'supportsRealtime',
    'thinking': 'supportsThinking',
    'parallel': 'supportsParallelCalls',
    'multimodal': 'supportsMultimodal',
    'rag': 'supportsRAG',
    'memory': 'supportsMemory',
    'safety': 'supportsSafetyFiltering',
    'policy': 'supportsPolicyExecution',
    'structured': 'supportsStructuredOutput',
    'code': 'supportsCodeGeneration',
    'longcontext': 'supportsLongContext',
    'offline': 'supportsOfflineExecution'
};

const PROVIDER_DEFAULTS = {
    [PROVIDERS.OPENAI]: {
        supportsStreaming: true,
        supportsJSON: true,
        supportsFunctionCalling: true,
        supportsToolCalling: true,
        supportsEmbeddings: true,
        supportsStructuredOutput: true,
        supportsBatch: true,
        supportsCaching: true
    },
    [PROVIDERS.ANTHROPIC]: {
        supportsStreaming: true,
        supportsJSON: true,
        supportsFunctionCalling: true,
        supportsToolCalling: true,
        supportsReasoning: true,
        supportsLongContext: true,
        supportsCaching: true
    },
    [PROVIDERS.GOOGLE]: {
        supportsStreaming: true,
        supportsJSON: true,
        supportsFunctionCalling: true,
        supportsToolCalling: true,
        supportsVision: true,
        supportsAudio: true,
        supportsMultimodal: true,
        supportsRAG: true,
        supportsWebSearch: true
    },
    [PROVIDERS.GROQ]: {
        supportsStreaming: true,
        supportsJSON: true,
        supportsFunctionCalling: true,
        supportsToolCalling: true,
        supportsReasoning: true
    },
    [PROVIDERS.DEEPSEEK]: {
        supportsStreaming: true,
        supportsJSON: true,
        supportsFunctionCalling: true,
        supportsToolCalling: true,
        supportsReasoning: true,
        supportsLongContext: true
    },
    [PROVIDERS.META]: {
        supportsStreaming: true,
        supportsJSON: true,
        supportsFunctionCalling: true,
        supportsToolCalling: true,
        supportsLongContext: true,
        supportsOfflineExecution: true
    },
    [PROVIDERS.MISTRAL]: {
        supportsStreaming: true,
        supportsJSON: true,
        supportsFunctionCalling: true,
        supportsToolCalling: true,
        supportsEmbeddings: true,
        supportsRAG: true
    },
    [PROVIDERS.OLLAMA]: {
        supportsStreaming: true,
        supportsJSON: true,
        supportsFunctionCalling: true,
        supportsToolCalling: true,
        supportsVision: true,
        supportsOfflineExecution: true,
        supportsLongContext: true
    },
    [PROVIDERS.CEREBRAS]: {
        supportsStreaming: true,
        supportsJSON: true,
        supportsFunctionCalling: true,
        supportsToolCalling: true,
        supportsReasoning: true
    },
    [PROVIDERS.QWEN]: {
        supportsStreaming: true,
        supportsJSON: true,
        supportsFunctionCalling: true,
        supportsToolCalling: true,
        supportsReasoning: true
    }
};

module.exports = {
    MODEL_STATUS,
    RUNTIME_STATUS,
    AVAILABILITY,
    CATEGORY,
    MODALITY,
    COST_TIER,
    PROVIDERS,
    FAMILIES,
    DEFAULT_MODEL,
    REGISTRY_CONFIG,
    VALIDATION,
    SEARCH_CONFIG,
    DASHBOARD_CONFIG,
    REPORT_CONFIG,
    STATISTICS_CONFIG,
    CAPABILITY_MAP,
    PROVIDER_DEFAULTS,
    ROUTER_QUERY
};
EOF
print_success "constants.js written"

print_step "Writing helpers.js..."
cat > "${ENGINE_DIR}/helpers.js" << 'EOF'
/**
 * Secret Intelligence Model Registry Engine - Helpers
 * W32 - Model Registry Engine - PRODUCTION FINAL
 */

const crypto = require('crypto');
const { VALIDATION, CAPABILITY_MAP } = require('./constants');

function generateId(prefix = 'model') {
    const timestamp = Date.now().toString(36);
    const random = crypto.randomBytes(8).toString('hex');
    return `${prefix}_${timestamp}_${random}`;
}

function generateChecksum(data) {
    const str = typeof data === 'string' ? data : JSON.stringify(data);
    return crypto.createHash('sha256').update(str).digest('hex');
}

function generateEncryptionKey(length = 32) {
    return crypto.randomBytes(length).toString('base64');
}

function encryptData(data, key) {
    const keyBuffer = Buffer.from(key, 'base64');
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-gcm', keyBuffer, iv);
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
    const keyBuffer = Buffer.from(key, 'base64');
    const ivBuffer = Buffer.from(encryptedData.iv, 'hex');
    const tagBuffer = Buffer.from(encryptedData.tag, 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', keyBuffer, ivBuffer);
    decipher.setAuthTag(tagBuffer);
    let decrypted = decipher.update(encryptedData.encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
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

function normalizeModel(model) {
    const normalized = { ...model };
    if (!normalized.id) { normalized.id = generateId(); }
    if (normalized.name) { normalized.name = normalized.name.trim(); }
    if (normalized.provider) { normalized.provider = normalized.provider.toLowerCase().trim(); }
    if (normalized.family) { normalized.family = normalized.family.toLowerCase().trim(); }
    if (normalized.version) { normalized.version = normalized.version.trim(); }
    if (normalized.description) { normalized.description = normalized.description.trim(); }
    if (normalized.endpoint) { normalized.endpoint = normalized.endpoint.trim(); }
    if (normalized.dependencies && !Array.isArray(normalized.dependencies)) {
        normalized.dependencies = [normalized.dependencies];
    }
    if (normalized.tags && !Array.isArray(normalized.tags)) {
        normalized.tags = [normalized.tags];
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

function calculateModelScore(model) {
    let score = 0;
    if (model.health && model.health > 0) { score += model.health * 0.6; }
    if (model.priority && model.priority > 0) { score += model.priority * 0.3; }
    if (model.weight && model.weight > 0) { score += model.weight * 0.1; }
    if (model.certified) { score += 10; }
    if (model.status === 'active') { score += 5; } else if (model.status === 'deprecated') { score -= 10; }
    if (model.runtimeStatus === 'offline') { score -= 20; } else if (model.runtimeStatus === 'degraded') { score -= 10; } else if (model.runtimeStatus === 'maintenance') { score -= 5; }
    return Math.max(0, Math.min(100, score));
}

function deepClone(obj) { return JSON.parse(JSON.stringify(obj)); }
function formatTimestamp(timestamp) { const date = typeof timestamp === 'string' ? new Date(timestamp) : timestamp; return date.toISOString(); }
function isValidUrl(url) { try { new URL(url); return true; } catch (e) { return false; } }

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
    return null;
}

function compareVersions(v1, v2) {
    const parts1 = v1.split('.').map(Number);
    const parts2 = v2.split('.').map(Number);
    for (let i = 0; i < Math.max(parts1.length, parts2.length); i++) {
        const num1 = parts1[i] || 0;
        const num2 = parts2[i] || 0;
        if (num1 !== num2) { return num1 < num2 ? -1 : 1; }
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

function sortModelsByScore(models, order = 'desc') {
    const sorted = [...models];
    sorted.sort((a, b) => {
        const scoreA = calculateModelScore(a);
        const scoreB = calculateModelScore(b);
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
    normalizeModel,
    modelSupportsCapability,
    getModelCapabilities,
    calculateModelScore,
    deepClone,
    formatTimestamp,
    isValidUrl,
    detectProviderFromEndpoint,
    compareVersions,
    filterByRuntimeStatus,
    filterByAvailability,
    filterByCategory,
    filterByModality,
    filterByCertification,
    filterByHealth,
    sortModelsByScore,
    groupModelsByProvider,
    groupModelsByFamily,
    groupModelsByStatus
};
EOF
print_success "helpers.js written"

print_step "Writing storage.js..."
cat > "${ENGINE_DIR}/storage.js" << 'EOF'
/**
 * Secret Intelligence Model Registry Engine - Storage
 * W32 - Model Registry Engine - PRODUCTION FINAL
 */

const fs = require('fs').promises;
const path = require('path');
const { deepClone, generateId, generateChecksum, generateEncryptionKey, encryptData, decryptData } = require('./helpers');
const { DEFAULT_MODEL, REGISTRY_CONFIG } = require('./constants');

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
                hostname: require('os').hostname()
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
        const key = generateEncryptionKey(32);
        await fs.writeFile(ENCRYPTION_KEY_FILE, key, 'utf8');
        encryptionKey = key;
        return key;
    }
}

async function encryptMetadata(metadata) {
    if (!REGISTRY_CONFIG.enableEncryption || !metadata) return metadata;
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

async function verifyRegistryIntegrity() {
    try {
        const data = await fs.readFile(REGISTRY_FILE, 'utf8');
        const registry = JSON.parse(data);
        if (registry.checksum) {
            const dataWithoutChecksum = { ...registry };
            delete dataWithoutChecksum.checksum;
            const computed = generateChecksum(dataWithoutChecksum);
            if (computed !== registry.checksum) {
                console.warn('[W32] Registry checksum mismatch - possible corruption');
                return false;
            }
        }
        return true;
    } catch (e) {
        return false;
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
    await acquireLock();
    try {
        await ensureRegistryDir();
        registry.updatedAt = new Date().toISOString();
        if (REGISTRY_CONFIG.enableEncryption && registry.models) {
            for (const model of registry.models) {
                if (model.metadata && Object.keys(model.metadata).length > 0) {
                    model.metadata = await encryptMetadata(model.metadata);
                }
            }
        }
        if (REGISTRY_CONFIG.computeChecksum) {
            const dataWithoutChecksum = { ...registry };
            delete dataWithoutChecksum.checksum;
            registry.checksum = generateChecksum(dataWithoutChecksum);
        }
        const jsonData = JSON.stringify(registry, null, 2);
        await fs.writeFile(REGISTRY_TEMP_FILE, jsonData, 'utf8');
        if (REGISTRY_CONFIG.verifyOnSave) {
            const verifyData = await fs.readFile(REGISTRY_TEMP_FILE, 'utf8');
            const parsed = JSON.parse(verifyData);
            if (parsed.checksum && parsed.checksum !== registry.checksum) {
                throw new Error('Checksum verification failed on save');
            }
        }
        await fs.rename(REGISTRY_TEMP_FILE, REGISTRY_FILE);
        registryCache = deepClone(registry);
    } catch (e) {
        try { await fs.unlink(REGISTRY_TEMP_FILE); } catch (unlinkErr) {}
        throw e;
    } finally {
        await releaseLock();
    }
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

async function backupRegistry() {
    await ensureRegistryDir();
    const registry = await loadRegistry();
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupFile = path.join(BACKUP_DIR, `registry-backup-${timestamp}.json`);
    await fs.writeFile(backupFile, JSON.stringify(registry, null, 2), 'utf8');
    const metadata = await loadMetadata();
    metadata.lastBackup = new Date().toISOString();
    metadata.totalBackups = (metadata.totalBackups || 0) + 1;
    await saveMetadata(metadata);
    return backupFile;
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
        return files.filter(f => f.startsWith('registry-backup-') && f.endsWith('.json')).sort().reverse();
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
    await saveRegistry(registry);
}

async function getRegistryChecksum() {
    const registry = await loadRegistry();
    return registry.checksum || null;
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
    clearCache,
    exportRegistry,
    importRegistry,
    getRegistryChecksum,
    verifyRegistryIntegrity,
    acquireLock,
    releaseLock,
    getEncryptionKey,
    encryptMetadata,
    decryptMetadata,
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
EOF
print_success "storage.js written"

print_step "Writing validation.js..."
cat > "${ENGINE_DIR}/validation.js" << 'EOF'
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
    PROVIDER_DEFAULTS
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
    isValidUrl
} = require('./helpers');

function validateModel(model, strict = false) {
    const errors = [];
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
    return {
        valid: errors.length === 0,
        errors: errors
    };
}

function validateModelUpdate(updates) {
    const errors = [];
    if (updates.id) { errors.push('ID cannot be updated'); }
    if (updates.createdAt) { errors.push('CreatedAt cannot be updated'); }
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
    return {
        valid: errors.length === 0,
        errors: errors
    };
}

function validateId(id) { return isValidModelId(id); }

function applyProviderDefaults(provider, model) {
    const defaults = PROVIDER_DEFAULTS[provider] || {};
    return {
        ...model,
        ...defaults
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
    return {
        valid: errors.length === 0,
        compatible: warnings.length === 0,
        errors: errors,
        warnings: warnings,
        currentVersion: currentVersion,
        currentSchemaVersion: currentSchemaVersion,
        currentMigrationVersion: currentMigrationVersion
    };
}

module.exports = {
    validateModel,
    validateModelUpdate,
    validateId,
    applyProviderDefaults,
    validateRegistryVersion
};
EOF
print_success "validation.js written"

print_step "Writing model.js..."
cat > "${ENGINE_DIR}/model.js" << 'EOF'
/**
 * Secret Intelligence Model Registry Engine - Model
 * W32 - Model Registry Engine - PRODUCTION FINAL
 */

const {
    generateId,
    normalizeModel,
    calculateModelScore,
    getModelCapabilities,
    modelSupportsCapability,
    deepClone
} = require('./helpers');
const { validateModel, applyProviderDefaults } = require('./validation');
const storage = require('./storage');

async function registerModel(modelData, createdBy = 'system') {
    const validation = validateModel(modelData, true);
    if (!validation.valid) {
        throw new Error(`Validation failed: ${validation.errors.join(', ')}`);
    }
    const withDefaults = applyProviderDefaults(modelData.provider, modelData);
    const normalized = normalizeModel(withDefaults);
    normalized.createdBy = createdBy;
    const model = await storage.addModel(normalized);
    return model;
}

async function updateModel(id, updates, updatedBy = 'system') {
    const existing = await storage.getModel(id);
    if (!existing) {
        throw new Error(`Model with ID "${id}" not found`);
    }
    const { valid, errors } = require('./validation').validateModelUpdate(updates);
    if (!valid) {
        throw new Error(`Validation failed: ${errors.join(', ')}`);
    }
    const updated = {
        ...updates,
        updatedBy: updatedBy
    };
    const result = await storage.updateModel(id, updated);
    return result;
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
    return await storage.getModel(id);
}

async function listModels(options = {}) {
    let models = await storage.getModels();
    if (options.provider) {
        const providers = Array.isArray(options.provider) ? options.provider : [options.provider];
        models = models.filter(m => providers.includes(m.provider));
    }
    if (options.family) {
        const families = Array.isArray(options.family) ? options.family : [options.family];
        models = models.filter(m => families.includes(m.family));
    }
    if (options.status) {
        const statuses = Array.isArray(options.status) ? options.status : [options.status];
        models = models.filter(m => statuses.includes(m.status));
    }
    if (options.runtimeStatus) {
        const statuses = Array.isArray(options.runtimeStatus) ? options.runtimeStatus : [options.runtimeStatus];
        models = models.filter(m => statuses.includes(m.runtimeStatus));
    }
    if (options.category) {
        const categories = Array.isArray(options.category) ? options.category : [options.category];
        models = models.filter(m => categories.includes(m.category));
    }
    if (options.modality) {
        const modalities = Array.isArray(options.modality) ? options.modality : [options.modality];
        models = models.filter(m => modalities.includes(m.modality));
    }
    if (options.certified !== undefined) {
        models = models.filter(m => m.certified === options.certified);
    }
    if (options.availability) {
        const availabilities = Array.isArray(options.availability) ? options.availability : [options.availability];
        models = models.filter(m => availabilities.includes(m.availability));
    }
    if (options.costProfile) {
        const costs = Array.isArray(options.costProfile) ? options.costProfile : [options.costProfile];
        models = models.filter(m => costs.includes(m.costProfile));
    }
    if (options.tags) {
        const tags = Array.isArray(options.tags) ? options.tags : [options.tags];
        models = models.filter(m => m.tags && tags.some(t => m.tags.includes(t)));
    }
    if (options.search) {
        const search = options.search.toLowerCase();
        models = models.filter(m =>
            (m.name && m.name.toLowerCase().includes(search)) ||
            (m.description && m.description.toLowerCase().includes(search)) ||
            (m.provider && m.provider.toLowerCase().includes(search)) ||
            (m.family && m.family.toLowerCase().includes(search)) ||
            (m.tags && m.tags.some(t => t.toLowerCase().includes(search)))
        );
    }
    if (options.sortBy) {
        models.sort((a, b) => {
            const aVal = a[options.sortBy];
            const bVal = b[options.sortBy];
            if (typeof aVal === 'string') {
                return options.order === 'desc' ? bVal.localeCompare(aVal) : aVal.localeCompare(bVal);
            }
            return options.order === 'desc' ? bVal - aVal : aVal - bVal;
        });
    } else {
        models.sort((a, b) => {
            const scoreA = calculateModelScore(a);
            const scoreB = calculateModelScore(b);
            return scoreB - scoreA;
        });
    }
    if (options.limit) {
        models = models.slice(0, options.limit);
    }
    return models;
}

async function findByCapability(capability, options = {}) {
    const models = await storage.getModels();
    const filtered = models.filter(m => modelSupportsCapability(m, capability));
    if (options.certified) { return filtered.filter(m => m.certified); }
    if (options.available) { return filtered.filter(m => m.runtimeStatus === 'online'); }
    if (options.minHealth) { return filtered.filter(m => m.health >= options.minHealth); }
    return filtered;
}

async function findByProvider(provider, options = {}) {
    return await listModels({ ...options, provider: provider });
}

async function findByFamily(family, options = {}) {
    return await listModels({ ...options, family: family });
}

async function findByTag(tag, options = {}) {
    return await listModels({ ...options, tags: [tag] });
}

async function findByRuntimeStatus(status, options = {}) {
    return await listModels({ ...options, runtimeStatus: status });
}

async function findCertifiedModels(options = {}) {
    return await listModels({ ...options, certified: true });
}

async function findAvailableModels(options = {}) {
    const models = await listModels(options);
    return models.filter(m => m.runtimeStatus === 'online');
}

async function getCapabilities(id) {
    const model = await storage.getModel(id);
    if (!model) {
        throw new Error(`Model with ID "${id}" not found`);
    }
    return getModelCapabilities(model);
}

async function supportsCapability(id, capability) {
    const model = await storage.getModel(id);
    if (!model) {
        return false;
    }
    return modelSupportsCapability(model, capability);
}

async function getModelScore(id) {
    const model = await storage.getModel(id);
    if (!model) {
        throw new Error(`Model with ID "${id}" not found`);
    }
    return calculateModelScore(model);
}

module.exports = {
    registerModel,
    updateModel,
    removeModel,
    getModel,
    listModels,
    findByCapability,
    findByProvider,
    findByFamily,
    findByTag,
    findByRuntimeStatus,
    findCertifiedModels,
    findAvailableModels,
    getCapabilities,
    supportsCapability,
    getModelScore
};
EOF
print_success "model.js written"

print_step "Writing registry.js..."
cat > "${ENGINE_DIR}/registry.js" << 'EOF'
/**
 * Secret Intelligence Model Registry Engine - Registry
 * W32 - Model Registry Engine - PRODUCTION FINAL
 */

const storage = require('./storage');
const { getModelCapabilities, groupModelsByProvider, groupModelsByFamily, groupModelsByStatus } = require('./helpers');
const { validateModel, validateRegistryVersion } = require('./validation');

async function getRegistryManifest() {
    return await storage.getRegistryManifest();
}

async function getRegistryHealth() {
    const models = await storage.getModels();
    const manifest = await storage.getRegistryManifest();
    const online = models.filter(m => m.runtimeStatus === 'online').length;
    const certified = models.filter(m => m.certified).length;
    const healthy = models.filter(m => m.health >= 70).length;
    const active = models.filter(m => m.status === 'active').length;
    const deprecated = models.filter(m => m.status === 'deprecated').length;
    const checksumValid = await storage.verifyRegistryIntegrity();
    return {
        status: checksumValid ? 'healthy' : 'degraded',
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
            checksumValid,
            verified: checksumValid
        },
        issues: checksumValid ? [] : ['Registry checksum verification failed']
    };
}

async function exportRegistry(filePath) {
    await storage.exportRegistry(filePath);
}

async function backupRegistry() {
    return await storage.backupRegistry();
}

async function restoreRegistry(backupFile) {
    await storage.restoreRegistry(backupFile);
}

async function listBackups() {
    return await storage.listBackups();
}

function clearCache() {
    storage.clearCache();
}

async function getRegistryStatistics() {
    const models = await storage.getModels();
    const manifest = await storage.getRegistryManifest();
    const providerGroups = groupModelsByProvider(models);
    const providerStats = Object.entries(providerGroups).map(([provider, models]) => ({
        provider,
        count: models.length,
        certified: models.filter(m => m.certified).length,
        online: models.filter(m => m.runtimeStatus === 'online').length
    }));
    const familyGroups = groupModelsByFamily(models);
    const familyStats = Object.entries(familyGroups).map(([family, models]) => ({
        family,
        count: models.length,
        certified: models.filter(m => m.certified).length,
        online: models.filter(m => m.runtimeStatus === 'online').length
    }));
    const statusGroups = groupModelsByStatus(models);
    const statusStats = Object.entries(statusGroups).map(([status, models]) => ({
        status,
        count: models.length
    }));
    const runtimeGroups = {};
    for (const model of models) {
        const status = model.runtimeStatus || 'unknown';
        if (!runtimeGroups[status]) runtimeGroups[status] = [];
        runtimeGroups[status].push(model);
    }
    const runtimeStats = Object.entries(runtimeGroups).map(([status, models]) => ({
        status,
        count: models.length
    }));
    const capabilityCounts = {};
    for (const model of models) {
        const capabilities = getModelCapabilities(model);
        for (const cap of capabilities) {
            if (!capabilityCounts[cap]) capabilityCounts[cap] = 0;
            capabilityCounts[cap]++;
        }
    }
    const capabilityStats = Object.entries(capabilityCounts)
        .map(([capability, count]) => ({ capability, count }))
        .sort((a, b) => b.count - a.count);
    const costGroups = {};
    for (const model of models) {
        const cost = model.costProfile || 'unknown';
        if (!costGroups[cost]) costGroups[cost] = [];
        costGroups[cost].push(model);
    }
    const costStats = Object.entries(costGroups).map(([tier, models]) => ({
        tier,
        count: models.length,
        certified: models.filter(m => m.certified).length
    }));
    return {
        timestamp: new Date().toISOString(),
        totalModels: models.length,
        providers: {
            total: Object.keys(providerGroups).length,
            distribution: providerStats
        },
        families: {
            total: Object.keys(familyGroups).length,
            distribution: familyStats
        },
        status: {
            distribution: statusStats
        },
        runtime: {
            distribution: runtimeStats
        },
        capabilities: {
            total: Object.keys(capabilityCounts).length,
            distribution: capabilityStats
        },
        cost: {
            distribution: costStats
        },
        manifest: {
            version: manifest.version,
            schemaVersion: manifest.schemaVersion,
            registryVersion: manifest.registryVersion,
            migrationVersion: manifest.migrationVersion,
            updatedAt: manifest.updatedAt,
            totalBackups: manifest.totalBackups,
            checksum: manifest.checksum
        }
    };
}

async function validateRegistry() {
    const models = await storage.getModels();
    const registry = await storage.loadRegistry();
    const issues = [];
    const warnings = [];
    const versionValidation = validateRegistryVersion(registry);
    if (!versionValidation.valid) {
        issues.push(`Registry version validation failed: ${versionValidation.errors.join(', ')}`);
    }
    if (!versionValidation.compatible) {
        warnings.push(`Registry version compatibility warnings: ${versionValidation.warnings.join(', ')}`);
    }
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
        if (model.dependencies && model.dependencies.length > 0) {
            for (const dep of model.dependencies) {
                if (!ids.includes(dep)) {
                    warnings.push(`Model "${model.id}" has missing dependency: "${dep}"`);
                }
            }
        }
        if (model.health !== undefined && (model.health < 0 || model.health > 100)) {
            issues.push(`Model "${model.id}" has invalid health: ${model.health}`);
        }
    }
    const checksumValid = await storage.verifyRegistryIntegrity();
    if (!checksumValid) {
        issues.push('Registry checksum verification failed');
    }
    return {
        valid: issues.length === 0,
        timestamp: new Date().toISOString(),
        totalModels: models.length,
        issues,
        warnings,
        checksumValid,
        summary: {
            validModels: models.length - issues.length,
            modelsWithWarnings: warnings.length,
            duplicateIds: duplicates.length
        },
        version: {
            current: registry.version,
            schema: registry.schemaVersion,
            registry: registry.registryVersion,
            migration: registry.migrationVersion
        }
    };
}

async function getRegistryChecksum() {
    return await storage.getRegistryChecksum();
}

async function getRegistryDiff(version1, version2) {
    return {
        version1,
        version2,
        timestamp: new Date().toISOString(),
        changes: []
    };
}

module.exports = {
    getRegistryManifest,
    getRegistryHealth,
    exportRegistry,
    backupRegistry,
    restoreRegistry,
    listBackups,
    clearCache,
    getRegistryStatistics,
    validateRegistry,
    getRegistryDiff,
    getRegistryChecksum
};
EOF
print_success "registry.js written"
print_step "Writing certification.js..."
cat > "${ENGINE_DIR}/certification.js" << 'EOF'
/**
 * Secret Intelligence Model Registry Engine - Certification
 * W32 - Model Registry Engine - PRODUCTION FINAL
 */

const storage = require('./storage');

async function certifyModel(id, certifiedBy = 'system', metadata = {}) {
    const model = await storage.getModel(id);
    if (!model) {
        throw new Error(`Model with ID "${id}" not found`);
    }
    if (model.certified) {
        throw new Error(`Model "${id}" is already certified`);
    }
    const requirements = {
        health: model.health >= 70,
        runtimeStatus: model.runtimeStatus === 'online' || model.runtimeStatus === 'degraded',
        status: model.status === 'active' || model.status === 'draft'
    };
    const meetsRequirements = Object.values(requirements).every(v => v === true);
    if (!meetsRequirements) {
        throw new Error(`Model "${id}" does not meet certification requirements: health=${model.health}/70, runtimeStatus=${model.runtimeStatus}, status=${model.status}`);
    }
    const updates = {
        certified: true,
        certifiedBy,
        certifiedAt: new Date().toISOString(),
        certificationMetadata: metadata,
        certificationRequirements: requirements
    };
    return await storage.updateModel(id, updates);
}

async function decertifyModel(id, decertifiedBy = 'system', reason = '') {
    const model = await storage.getModel(id);
    if (!model) {
        throw new Error(`Model with ID "${id}" not found`);
    }
    if (!model.certified) {
        throw new Error(`Model "${id}" is already decertified`);
    }
    const updates = {
        certified: false,
        decertifiedBy,
        decertifiedAt: new Date().toISOString(),
        decertificationReason: reason
    };
    return await storage.updateModel(id, updates);
}

async function isCertified(id) {
    const model = await storage.getModel(id);
    if (!model) {
        return false;
    }
    return !!model.certified;
}

async function getCertificationStatus(id) {
    const model = await storage.getModel(id);
    if (!model) {
        throw new Error(`Model with ID "${id}" not found`);
    }
    return {
        id: model.id,
        name: model.name,
        certified: !!model.certified,
        certifiedBy: model.certifiedBy || null,
        certifiedAt: model.certifiedAt || null,
        certificationMetadata: model.certificationMetadata || null,
        decertifiedBy: model.decertifiedBy || null,
        decertifiedAt: model.decertifiedAt || null,
        decertificationReason: model.decertificationReason || null,
        requirements: model.certificationRequirements || null
    };
}

async function listCertifiedModels(options = {}) {
    const models = await storage.getModels();
    let certified = models.filter(m => m.certified);
    if (options.provider) {
        const providers = Array.isArray(options.provider) ? options.provider : [options.provider];
        certified = certified.filter(m => providers.includes(m.provider));
    }
    if (options.family) {
        const families = Array.isArray(options.family) ? options.family : [options.family];
        certified = certified.filter(m => families.includes(m.family));
    }
    if (options.runtimeStatus) {
        const statuses = Array.isArray(options.runtimeStatus) ? options.runtimeStatus : [options.runtimeStatus];
        certified = certified.filter(m => statuses.includes(m.runtimeStatus));
    }
    if (options.minHealth) {
        certified = certified.filter(m => m.health >= options.minHealth);
    }
    return certified;
}

async function getCertificationSummary() {
    const models = await storage.getModels();
    const total = models.length;
    const certified = models.filter(m => m.certified);
    const certifiedOnline = certified.filter(m => m.runtimeStatus === 'online');
    const certifiedHealthy = certified.filter(m => m.health >= 70);
    const providerBreakdown = {};
    for (const model of certified) {
        const provider = model.provider || 'unknown';
        if (!providerBreakdown[provider]) providerBreakdown[provider] = 0;
        providerBreakdown[provider]++;
    }
    const familyBreakdown = {};
    for (const model of certified) {
        const family = model.family || 'unknown';
        if (!familyBreakdown[family]) familyBreakdown[family] = 0;
        familyBreakdown[family]++;
    }
    return {
        timestamp: new Date().toISOString(),
        totalModels: total,
        certifiedCount: certified.length,
        certifiedPercentage: total > 0 ? ((certified.length / total) * 100).toFixed(2) : 0,
        certifiedOnline: certifiedOnline.length,
        certifiedHealthy: certifiedHealthy.length,
        providerBreakdown,
        familyBreakdown
    };
}

async function recertifyAll(options = {}) {
    const models = await storage.getModels();
    const results = {
        total: models.length,
        certified: 0,
        failed: 0,
        errors: []
    };
    for (const model of models) {
        try {
            if (model.certified) {
                const meetsHealth = model.health >= (options.minHealth || 70);
                const meetsStatus = model.runtimeStatus === 'online' || model.runtimeStatus === 'degraded';
                const meetsActive = model.status === 'active' || model.status === 'draft';
                if (!meetsHealth || !meetsStatus || !meetsActive) {
                    await decertifyModel(model.id, 'system', 'No longer meets recertification requirements');
                    results.failed++;
                } else {
                    await certifyModel(model.id, 'system', { recertified: true, recertifiedAt: new Date().toISOString() });
                    results.certified++;
                }
            } else {
                try {
                    await certifyModel(model.id, 'system', { recertified: false });
                    results.certified++;
                } catch (e) {
                    results.failed++;
                    results.errors.push({ id: model.id, error: e.message });
                }
            }
        } catch (e) {
            results.failed++;
            results.errors.push({ id: model.id, error: e.message });
        }
    }
    return {
        ...results,
        timestamp: new Date().toISOString(),
        success: results.failed === 0
    };
}

module.exports = {
    certifyModel,
    decertifyModel,
    isCertified,
    getCertificationStatus,
    listCertifiedModels,
    getCertificationSummary,
    recertifyAll
};
EOF
print_success "certification.js written"

print_step "Writing search.js..."
cat > "${ENGINE_DIR}/search.js" << 'EOF'
/**
 * Secret Intelligence Model Registry Engine - Search
 * W32 - Model Registry Engine - PRODUCTION FINAL
 */

const storage = require('./storage');
const { calculateModelScore, getModelCapabilities } = require('./helpers');
const { SEARCH_CONFIG } = require('./constants');

async function search(query, options = {}) {
    if (!query || typeof query !== 'string') {
        return [];
    }
    const models = await storage.getModels();
    const searchTerm = query.toLowerCase().trim();
    const results = [];
    for (const model of models) {
        const score = calculateSearchScore(model, searchTerm);
        if (score > SEARCH_CONFIG.minScore) {
            results.push({
                ...model,
                searchScore: score,
                capabilities: getModelCapabilities(model)
            });
        }
    }
    results.sort((a, b) => b.searchScore - a.searchScore);
    const limit = options.limit || SEARCH_CONFIG.defaultLimit;
    return results.slice(0, Math.min(limit, SEARCH_CONFIG.maxResults));
}

function calculateSearchScore(model, query) {
    let score = 0;
    const terms = query.split(/\s+/);
    for (const term of terms) {
        if (model.name && model.name.toLowerCase().includes(term)) { score += 10; }
        if (model.description && model.description.toLowerCase().includes(term)) { score += 5; }
        if (model.provider && model.provider.toLowerCase().includes(term)) { score += 8; }
        if (model.family && model.family.toLowerCase().includes(term)) { score += 8; }
        if (model.tags && model.tags.some(t => t.toLowerCase().includes(term))) { score += 6; }
        const capabilities = getModelCapabilities(model);
        if (capabilities.some(c => c.toLowerCase().includes(term))) { score += 4; }
        if (model.name && model.name.toLowerCase() === term) { score += 20; }
        if (model.provider && model.provider.toLowerCase() === term) { score += 15; }
    }
    if (model.certified) { score += 5; }
    if (model.health && model.health >= 70) { score += 3; }
    if (model.runtimeStatus === 'online') { score += 5; }
    return score;
}

async function advancedSearch(filters = {}) {
    let models = await storage.getModels();
    if (filters.query) {
        const results = await search(filters.query, { limit: 1000 });
        models = results.map(r => ({ ...r, searchScore: r.searchScore }));
    }
    if (filters.provider) {
        const providers = Array.isArray(filters.provider) ? filters.provider : [filters.provider];
        models = models.filter(m => providers.includes(m.provider));
    }
    if (filters.family) {
        const families = Array.isArray(filters.family) ? filters.family : [filters.family];
        models = models.filter(m => families.includes(m.family));
    }
    if (filters.status) {
        const statuses = Array.isArray(filters.status) ? filters.status : [filters.status];
        models = models.filter(m => statuses.includes(m.status));
    }
    if (filters.runtimeStatus) {
        const statuses = Array.isArray(filters.runtimeStatus) ? filters.runtimeStatus : [filters.runtimeStatus];
        models = models.filter(m => statuses.includes(m.runtimeStatus));
    }
    if (filters.category) {
        const categories = Array.isArray(filters.category) ? filters.category : [filters.category];
        models = models.filter(m => categories.includes(m.category));
    }
    if (filters.modality) {
        const modalities = Array.isArray(filters.modality) ? filters.modality : [filters.modality];
        models = models.filter(m => modalities.includes(m.modality));
    }
    if (filters.certified !== undefined) {
        models = models.filter(m => m.certified === filters.certified);
    }
    if (filters.availability) {
        const availabilities = Array.isArray(filters.availability) ? filters.availability : [filters.availability];
        models = models.filter(m => availabilities.includes(m.availability));
    }
    if (filters.costProfile) {
        const costs = Array.isArray(filters.costProfile) ? filters.costProfile : [filters.costProfile];
        models = models.filter(m => costs.includes(m.costProfile));
    }
    if (filters.minHealth) {
        models = models.filter(m => m.health >= filters.minHealth);
    }
    if (filters.capability) {
        const capabilities = Array.isArray(filters.capability) ? filters.capability : [filters.capability];
        models = models.filter(m => {
            const modelCaps = getModelCapabilities(m);
            return capabilities.every(c => modelCaps.includes(c));
        });
    }
    if (filters.tags) {
        const tags = Array.isArray(filters.tags) ? filters.tags : [filters.tags];
        models = models.filter(m => m.tags && tags.every(t => m.tags.includes(t)));
    }
    if (filters.sortBy) {
        models.sort((a, b) => {
            const aVal = a[filters.sortBy];
            const bVal = b[filters.sortBy];
            if (typeof aVal === 'string') {
                return filters.order === 'desc' ? bVal.localeCompare(aVal) : aVal.localeCompare(bVal);
            }
            return filters.order === 'desc' ? bVal - aVal : aVal - bVal;
        });
    } else {
        models.sort((a, b) => {
            const scoreA = a.searchScore || calculateModelScore(a);
            const scoreB = b.searchScore || calculateModelScore(b);
            return scoreB - scoreA;
        });
    }
    if (filters.limit) {
        models = models.slice(0, filters.limit);
    }
    return models;
}

async function getSearchSuggestions(query, options = {}) {
    if (!query || query.length < 2) {
        return [];
    }
    const models = await storage.getModels();
    const suggestions = new Map();
    const term = query.toLowerCase().trim();
    for (const model of models) {
        if (model.provider && model.provider.toLowerCase().includes(term)) {
            suggestions.set(`provider:${model.provider}`, {
                type: 'provider',
                value: model.provider,
                count: 1
            });
        }
        if (model.family && model.family.toLowerCase().includes(term)) {
            suggestions.set(`family:${model.family}`, {
                type: 'family',
                value: model.family,
                count: 1
            });
        }
        if (model.tags) {
            for (const tag of model.tags) {
                if (tag.toLowerCase().includes(term)) {
                    const key = `tag:${tag}`;
                    if (!suggestions.has(key)) {
                        suggestions.set(key, {
                            type: 'tag',
                            value: tag,
                            count: 0
                        });
                    }
                    suggestions.get(key).count++;
                }
            }
        }
        const capabilities = getModelCapabilities(model);
        for (const cap of capabilities) {
            if (cap.toLowerCase().includes(term)) {
                const key = `capability:${cap}`;
                if (!suggestions.has(key)) {
                    suggestions.set(key, {
                        type: 'capability',
                        value: cap,
                        count: 0
                    });
                }
                suggestions.get(key).count++;
            }
        }
    }
    const results = Array.from(suggestions.values());
    results.sort((a, b) => b.count - a.count);
    const limit = options.limit || 10;
    return results.slice(0, limit);
}

module.exports = {
    search,
    advancedSearch,
    getSearchSuggestions,
    calculateSearchScore
};
EOF
print_success "search.js written"

print_step "Writing graph.js..."
cat > "${ENGINE_DIR}/graph.js" << 'EOF'
/**
 * Secret Intelligence Model Registry Engine - Graph
 * W32 - Model Registry Engine - PRODUCTION FINAL
 */

const storage = require('./storage');
const { getModelCapabilities, compareVersions } = require('./helpers');

async function buildDependencyGraph() {
    const models = await storage.getModels();
    const graph = {
        nodes: [],
        edges: [],
        providerMap: {},
        familyMap: {},
        capabilityMap: {}
    };
    for (const model of models) {
        graph.nodes.push({
            id: model.id,
            name: model.name,
            provider: model.provider,
            family: model.family,
            version: model.version,
            certified: model.certified,
            status: model.status,
            runtimeStatus: model.runtimeStatus,
            health: model.health
        });
        if (model.provider) {
            if (!graph.providerMap[model.provider]) { graph.providerMap[model.provider] = []; }
            graph.providerMap[model.provider].push(model.id);
        }
        if (model.family) {
            if (!graph.familyMap[model.family]) { graph.familyMap[model.family] = []; }
            graph.familyMap[model.family].push(model.id);
        }
        const capabilities = getModelCapabilities(model);
        for (const cap of capabilities) {
            if (!graph.capabilityMap[cap]) { graph.capabilityMap[cap] = []; }
            graph.capabilityMap[cap].push(model.id);
        }
    }
    for (const model of models) {
        if (model.dependencies && model.dependencies.length > 0) {
            for (const dep of model.dependencies) {
                graph.edges.push({
                    source: model.id,
                    target: dep,
                    type: 'depends_on'
                });
            }
        }
    }
    graph.circularDependencies = detectCircularDependencies(graph);
    graph.upgradePaths = buildUpgradePaths(models);
    graph.fallbackRecommendations = buildFallbackRecommendations(models);
    graph.preferredSubstitutes = buildPreferredSubstitutes(models);
    return graph;
}

function detectCircularDependencies(graph) {
    const visited = new Set();
    const recursionStack = new Set();
    const cycles = [];
    function dfs(nodeId, path) {
        visited.add(nodeId);
        recursionStack.add(nodeId);
        path.push(nodeId);
        const edges = graph.edges.filter(e => e.source === nodeId);
        for (const edge of edges) {
            if (!visited.has(edge.target)) {
                dfs(edge.target, path);
            } else if (recursionStack.has(edge.target)) {
                const cycleStart = path.indexOf(edge.target);
                cycles.push(path.slice(cycleStart));
            }
        }
        recursionStack.delete(nodeId);
        path.pop();
    }
    for (const node of graph.nodes) {
        if (!visited.has(node.id)) {
            dfs(node.id, []);
        }
    }
    return cycles;
}

function buildUpgradePaths(models) {
    const paths = {};
    const familyGroups = {};
    for (const model of models) {
        if (model.family) {
            if (!familyGroups[model.family]) { familyGroups[model.family] = []; }
            familyGroups[model.family].push(model);
        }
    }
    for (const [family, familyModels] of Object.entries(familyGroups)) {
        const sorted = familyModels.sort((a, b) => compareVersions(a.version, b.version));
        paths[family] = sorted.map(m => ({
            id: m.id,
            name: m.name,
            version: m.version,
            certified: m.certified,
            health: m.health
        }));
    }
    return paths;
}

function buildFallbackRecommendations(models) {
    const fallbacks = {};
    for (const model of models) {
        const recommendations = [];
        if (model.family) {
            const sameFamily = models.filter(m =>
                m.family === model.family &&
                m.id !== model.id &&
                m.runtimeStatus === 'online' &&
                m.health >= 70
            );
            for (const alt of sameFamily) {
                recommendations.push({
                    id: alt.id,
                    name: alt.name,
                    type: 'same_family',
                    health: alt.health,
                    certified: alt.certified
                });
            }
        }
        if (model.provider) {
            const sameProvider = models.filter(m =>
                m.provider === model.provider &&
                m.id !== model.id &&
                m.family !== model.family &&
                m.runtimeStatus === 'online' &&
                m.health >= 70
            );
            for (const alt of sameProvider) {
                recommendations.push({
                    id: alt.id,
                    name: alt.name,
                    type: 'same_provider',
                    health: alt.health,
                    certified: alt.certified
                });
            }
        }
        const capabilities = getModelCapabilities(model);
        if (capabilities.length > 0) {
            const similar = models.filter(m => {
                if (m.id === model.id) return false;
                const otherCaps = getModelCapabilities(m);
                const commonCaps = capabilities.filter(c => otherCaps.includes(c));
                return commonCaps.length >= capabilities.length * 0.5;
            });
            for (const alt of similar) {
                recommendations.push({
                    id: alt.id,
                    name: alt.name,
                    type: 'similar_capabilities',
                    health: alt.health,
                    certified: alt.certified
                });
            }
        }
        recommendations.sort((a, b) => {
            if (a.certified && !b.certified) return -1;
            if (!a.certified && b.certified) return 1;
            return b.health - a.health;
        });
        fallbacks[model.id] = recommendations.slice(0, 5);
    }
    return fallbacks;
}

function buildPreferredSubstitutes(models) {
    const substitutes = {};
    for (const model of models) {
        const capabilities = getModelCapabilities(model);
        const candidates = models.filter(m => {
            if (m.id === model.id) return false;
            if (m.provider === model.provider) return false;
            if (m.runtimeStatus !== 'online') return false;
            if (m.health < 70) return false;
            const otherCaps = getModelCapabilities(m);
            return capabilities.some(c => otherCaps.includes(c));
        });
        candidates.sort((a, b) => {
            if (a.certified && !b.certified) return -1;
            if (!a.certified && b.certified) return 1;
            return b.health - a.health;
        });
        substitutes[model.id] = candidates.slice(0, 3).map(m => ({
            id: m.id,
            name: m.name,
            provider: m.provider,
            health: m.health,
            certified: m.certified
        }));
    }
    return substitutes;
}

function getGraphStats(graph) {
    return {
        totalNodes: graph.nodes.length,
        totalEdges: graph.edges.length,
        totalProviders: Object.keys(graph.providerMap).length,
        totalFamilies: Object.keys(graph.familyMap).length,
        totalCapabilities: Object.keys(graph.capabilityMap).length,
        circularDependencies: graph.circularDependencies.length,
        upgradePaths: Object.keys(graph.upgradePaths).length,
        fallbackRecommendations: Object.keys(graph.fallbackRecommendations).length,
        preferredSubstitutes: Object.keys(graph.preferredSubstitutes).length
    };
}

function getModelRelationships(id, graph) {
    const model = graph.nodes.find(n => n.id === id);
    if (!model) { return null; }
    const dependencies = graph.edges.filter(e => e.source === id).map(e => e.target);
    const dependents = graph.edges.filter(e => e.target === id).map(e => e.source);
    const upgradePath = Object.values(graph.upgradePaths).find(path => path.some(p => p.id === id));
    const fallbacks = graph.fallbackRecommendations[id] || [];
    const substitutes = graph.preferredSubstitutes[id] || [];
    return {
        id: model.id,
        name: model.name,
        dependencies,
        dependents,
        upgradePath: upgradePath ? upgradePath.map(p => p.id) : [],
        fallbacks: fallbacks.map(f => f.id),
        substitutes: substitutes.map(s => s.id)
    };
}

function resolveExecutionOrder(modelIds, graph) {
    const resolved = [];
    const visited = new Set();
    function resolve(id) {
        if (visited.has(id)) return;
        visited.add(id);
        const edges = graph.edges.filter(e => e.source === id);
        for (const edge of edges) {
            if (modelIds.includes(edge.target) && !visited.has(edge.target)) {
                resolve(edge.target);
            }
        }
        if (!resolved.includes(id)) {
            resolved.push(id);
        }
    }
    for (const id of modelIds) {
        resolve(id);
    }
    return resolved;
}

module.exports = {
    buildDependencyGraph,
    detectCircularDependencies,
    buildUpgradePaths,
    buildFallbackRecommendations,
    buildPreferredSubstitutes,
    getGraphStats,
    getModelRelationships,
    resolveExecutionOrder
};
EOF
print_success "graph.js written"

print_step "Writing discovery.js..."
cat > "${ENGINE_DIR}/discovery.js" << 'EOF'
/**
 * Secret Intelligence Model Registry Engine - Discovery
 * W32 - Model Registry Engine - PRODUCTION FINAL
 */

const storage = require('./storage');
const { getModelCapabilities, sortModelsByScore } = require('./helpers');
const { buildDependencyGraph } = require('./graph');

async function discoverByProvider(provider, options = {}) {
    const models = await storage.getModels();
    let discovered = models.filter(m => m.provider === provider);
    if (options.certified) { discovered = discovered.filter(m => m.certified); }
    if (options.available) { discovered = discovered.filter(m => m.runtimeStatus === 'online'); }
    if (options.minHealth) { discovered = discovered.filter(m => m.health >= options.minHealth); }
    return sortModelsByScore(discovered, 'desc');
}

async function discoverByCapability(capability, options = {}) {
    const models = await storage.getModels();
    let discovered = models.filter(m => {
        const caps = getModelCapabilities(m);
        return caps.includes(capability);
    });
    if (options.certified) { discovered = discovered.filter(m => m.certified); }
    if (options.available) { discovered = discovered.filter(m => m.runtimeStatus === 'online'); }
    if (options.minHealth) { discovered = discovered.filter(m => m.health >= options.minHealth); }
    return sortModelsByScore(discovered, 'desc');
}

async function discoverByFamily(family, options = {}) {
    const models = await storage.getModels();
    let discovered = models.filter(m => m.family === family);
    if (options.certified) { discovered = discovered.filter(m => m.certified); }
    if (options.available) { discovered = discovered.filter(m => m.runtimeStatus === 'online'); }
    if (options.minHealth) { discovered = discovered.filter(m => m.health >= options.minHealth); }
    return sortModelsByScore(discovered, 'desc');
}

async function discoverAvailable(options = {}) {
    const models = await storage.getModels();
    let discovered = models.filter(m => m.runtimeStatus === 'online');
    if (options.certified) { discovered = discovered.filter(m => m.certified); }
    if (options.minHealth) { discovered = discovered.filter(m => m.health >= options.minHealth); }
    if (options.provider) { discovered = discovered.filter(m => m.provider === options.provider); }
    if (options.family) { discovered = discovered.filter(m => m.family === options.family); }
    if (options.capability) {
        const capabilities = Array.isArray(options.capability) ? options.capability : [options.capability];
        discovered = discovered.filter(m => {
            const caps = getModelCapabilities(m);
            return capabilities.every(c => caps.includes(c));
        });
    }
    return sortModelsByScore(discovered, 'desc');
}

async function discoverRecommended(options = {}) {
    const models = await storage.getModels();
    let discovered = models.filter(m =>
        m.certified &&
        m.runtimeStatus === 'online' &&
        m.health >= 80 &&
        m.status === 'active'
    );
    if (options.provider) { discovered = discovered.filter(m => m.provider === options.provider); }
    if (options.family) { discovered = discovered.filter(m => m.family === options.family); }
    if (options.capability) {
        const capabilities = Array.isArray(options.capability) ? options.capability : [options.capability];
        discovered = discovered.filter(m => {
            const caps = getModelCapabilities(m);
            return capabilities.every(c => caps.includes(c));
        });
    }
    if (options.category) { discovered = discovered.filter(m => m.category === options.category); }
    if (options.router === 'cheapest') {
        const costOrder = { free: 0, low: 1, medium: 2, high: 3, premium: 4 };
        discovered.sort((a, b) => (costOrder[a.costProfile] || 5) - (costOrder[b.costProfile] || 5));
    } else if (options.router === 'fastest') {
        discovered.sort((a, b) => (a.priority || 0) - (b.priority || 0));
    } else {
        discovered = sortModelsByScore(discovered, 'desc');
    }
    if (options.limit) { discovered = discovered.slice(0, options.limit); }
    return discovered;
}

async function discoverFallbacks(modelId, options = {}) {
    const graph = await buildDependencyGraph();
    const fallbacks = graph.fallbackRecommendations[modelId] || [];
    if (options.minHealth) { return fallbacks.filter(f => f.health >= options.minHealth); }
    if (options.certified) { return fallbacks.filter(f => f.certified); }
    return fallbacks;
}

async function discoverVariants(modelId, options = {}) {
    const model = await storage.getModel(modelId);
    if (!model) {
        throw new Error(`Model with ID "${modelId}" not found`);
    }
    const models = await storage.getModels();
    let variants = models.filter(m =>
        m.family === model.family &&
        m.provider === model.provider &&
        m.id !== modelId
    );
    if (options.certified) { variants = variants.filter(m => m.certified); }
    if (options.available) { variants = variants.filter(m => m.runtimeStatus === 'online'); }
    if (options.minHealth) { variants = variants.filter(m => m.health >= options.minHealth); }
    return sortModelsByScore(variants, 'desc');
}

async function discoverByCriteria(criteria = {}) {
    let models = await storage.getModels();
    for (const [key, value] of Object.entries(criteria)) {
        if (value === undefined || value === null) continue;
        switch (key) {
            case 'provider': models = models.filter(m => m.provider === value); break;
            case 'family': models = models.filter(m => m.family === value); break;
            case 'status': models = models.filter(m => m.status === value); break;
            case 'runtimeStatus': models = models.filter(m => m.runtimeStatus === value); break;
            case 'category': models = models.filter(m => m.category === value); break;
            case 'modality': models = models.filter(m => m.modality === value); break;
            case 'certified': models = models.filter(m => m.certified === value); break;
            case 'availability': models = models.filter(m => m.availability === value); break;
            case 'costProfile': models = models.filter(m => m.costProfile === value); break;
            case 'minHealth': models = models.filter(m => m.health >= value); break;
            case 'capability':
                const capabilities = Array.isArray(value) ? value : [value];
                models = models.filter(m => {
                    const caps = getModelCapabilities(m);
                    return capabilities.every(c => caps.includes(c));
                });
                break;
            case 'tags':
                const tags = Array.isArray(value) ? value : [value];
                models = models.filter(m => m.tags && tags.every(t => m.tags.includes(t)));
                break;
        }
    }
    return sortModelsByScore(models, 'desc');
}

module.exports = {
    discoverByProvider,
    discoverByCapability,
    discoverByFamily,
    discoverAvailable,
    discoverRecommended,
    discoverFallbacks,
    discoverVariants,
    discoverByCriteria
};
EOF
print_success "discovery.js written"


print_step "Writing dashboard.js..."
cat > "${ENGINE_DIR}/dashboard.js" << 'EOF'
/**
 * Secret Intelligence Model Registry Engine - Dashboard
 * W32 - Model Registry Engine - PRODUCTION FINAL
 */

const storage = require('./storage');
const { getModelCapabilities, groupModelsByProvider, groupModelsByFamily } = require('./helpers');
const { getCertificationSummary } = require('./certification');

async function generateDashboard(options = {}) {
    const models = await storage.getModels();
    const manifest = await storage.getRegistryManifest();
    const certSummary = await getCertificationSummary();
    const total = models.length;
    const online = models.filter(m => m.runtimeStatus === 'online').length;
    const offline = models.filter(m => m.runtimeStatus === 'offline').length;
    const degraded = models.filter(m => m.runtimeStatus === 'degraded').length;
    const maintenance = models.filter(m => m.runtimeStatus === 'maintenance').length;
    const certified = models.filter(m => m.certified).length;
    const active = models.filter(m => m.status === 'active').length;
    const draft = models.filter(m => m.status === 'draft').length;
    const deprecated = models.filter(m => m.status === 'deprecated').length;
    const healthy = models.filter(m => m.health >= 70).length;
    const unhealthy = models.filter(m => m.health < 70 && m.health >= 0).length;
    const providerGroups = groupModelsByProvider(models);
    const providerStats = Object.entries(providerGroups).map(([provider, models]) => ({
        provider,
        count: models.length,
        certified: models.filter(m => m.certified).length,
        online: models.filter(m => m.runtimeStatus === 'online').length,
        health: models.reduce((sum, m) => sum + (m.health || 0), 0) / models.length
    }));
    const familyGroups = groupModelsByFamily(models);
    const familyStats = Object.entries(familyGroups).map(([family, models]) => ({
        family,
        count: models.length,
        certified: models.filter(m => m.certified).length,
        online: models.filter(m => m.runtimeStatus === 'online').length
    }));
    const capabilityCounts = {};
    for (const model of models) {
        const caps = getModelCapabilities(model);
        for (const cap of caps) {
            if (!capabilityCounts[cap]) capabilityCounts[cap] = 0;
            capabilityCounts[cap]++;
        }
    }
    const capabilityStats = Object.entries(capabilityCounts)
        .map(([capability, count]) => ({ capability, count }))
        .sort((a, b) => b.count - a.count);
    const statusDistribution = { active, draft, deprecated };
    const runtimeDistribution = { online, offline, degraded, maintenance };
    const costDistribution = {};
    for (const model of models) {
        const cost = model.costProfile || 'unknown';
        if (!costDistribution[cost]) costDistribution[cost] = 0;
        costDistribution[cost]++;
    }
    const healthDistribution = {
        excellent: models.filter(m => m.health >= 90).length,
        good: models.filter(m => m.health >= 70 && m.health < 90).length,
        fair: models.filter(m => m.health >= 50 && m.health < 70).length,
        poor: models.filter(m => m.health >= 30 && m.health < 50).length,
        critical: models.filter(m => m.health > 0 && m.health < 30).length,
        unknown: models.filter(m => m.health === undefined || m.health === null).length
    };
    const recent = [...models]
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 5)
        .map(m => ({
            id: m.id,
            name: m.name,
            provider: m.provider,
            createdAt: m.createdAt
        }));
    const recentUpdates = [...models]
        .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
        .slice(0, 5)
        .map(m => ({
            id: m.id,
            name: m.name,
            provider: m.provider,
            updatedAt: m.updatedAt
        }));
    return {
        timestamp: new Date().toISOString(),
        summary: {
            total,
            online,
            offline,
            degraded,
            maintenance,
            certified,
            active,
            draft,
            deprecated,
            healthy,
            unhealthy,
            providers: Object.keys(providerGroups).length,
            families: Object.keys(familyGroups).length,
            capabilities: Object.keys(capabilityCounts).length
        },
        distribution: {
            status: statusDistribution,
            runtime: runtimeDistribution,
            cost: costDistribution,
            health: healthDistribution
        },
        providers: providerStats,
        families: familyStats,
        capabilities: capabilityStats,
        certification: certSummary,
        recent,
        recentUpdates,
        manifest: {
            version: manifest.version,
            schemaVersion: manifest.schemaVersion,
            registryVersion: manifest.registryVersion,
            migrationVersion: manifest.migrationVersion,
            updatedAt: manifest.updatedAt,
            totalBackups: manifest.totalBackups,
            checksum: manifest.checksum
        },
        health: {
            overall: total > 0 ? (healthy / total * 100).toFixed(2) : 0,
            certifiedHealth: certified > 0 ? (models.filter(m => m.certified && m.health >= 70).length / certified * 100).toFixed(2) : 0,
            onlineHealth: online > 0 ? (models.filter(m => m.runtimeStatus === 'online' && m.health >= 70).length / online * 100).toFixed(2) : 0
        }
    };
}

async function getDashboardSummary() {
    const dashboard = await generateDashboard();
    return {
        timestamp: dashboard.timestamp,
        summary: dashboard.summary,
        health: dashboard.health,
        manifest: dashboard.manifest
    };
}

module.exports = {
    generateDashboard,
    getDashboardSummary
};
EOF
print_success "dashboard.js written"

print_step "Writing report.js..."
cat > "${ENGINE_DIR}/report.js" << 'EOF'
/**
 * Secret Intelligence Model Registry Engine - Report
 * W32 - Model Registry Engine - PRODUCTION FINAL
 */

const storage = require('./storage');
const { generateDashboard } = require('./dashboard');
const { getRegistryStatistics } = require('./registry');
const { getCertificationSummary } = require('./certification');
const { buildDependencyGraph, getGraphStats } = require('./graph');

async function generateReport(options = {}) {
    const dashboard = await generateDashboard();
    const statistics = await getRegistryStatistics();
    const certification = await getCertificationSummary();
    const graph = await buildDependencyGraph();
    const graphStats = getGraphStats(graph);
    const manifest = await storage.getRegistryManifest();
    const models = await storage.getModels();
    const report = {
        timestamp: new Date().toISOString(),
        version: '1.0.0',
        metadata: {
            reportId: `report_${Date.now()}`,
            generatedBy: options.generatedBy || 'system',
            includeSeeds: options.includeSeeds !== false,
            includeMetadata: options.includeMetadata !== false,
            includeHealth: options.includeHealth !== false,
            includeCertification: options.includeCertification !== false,
            includeCapabilities: options.includeCapabilities !== false
        },
        summary: dashboard.summary,
        distribution: dashboard.distribution,
        providers: dashboard.providers,
        families: dashboard.families,
        capabilities: dashboard.capabilities,
        certification: certification,
        health: dashboard.health,
        statistics: statistics,
        graph: {
            stats: graphStats,
            totalNodes: graph.nodes.length,
            totalEdges: graph.edges.length,
            circularDependencies: graph.circularDependencies.length,
            upgradePaths: Object.keys(graph.upgradePaths).length,
            fallbackRecommendations: Object.keys(graph.fallbackRecommendations).length,
            preferredSubstitutes: Object.keys(graph.preferredSubstitutes).length
        },
        manifest: manifest,
        recent: dashboard.recent,
        recentUpdates: dashboard.recentUpdates,
        integrity: {
            checksum: manifest.checksum,
            verified: await storage.verifyRegistryIntegrity()
        }
    };
    if (options.includeModels) {
        report.models = models.map(m => ({
            id: m.id,
            name: m.name,
            provider: m.provider,
            family: m.family,
            version: m.version,
            status: m.status,
            runtimeStatus: m.runtimeStatus,
            certified: m.certified,
            health: m.health,
            category: m.category,
            modality: m.modality,
            costProfile: m.costProfile,
            contextWindow: m.contextWindow,
            maxOutputTokens: m.maxOutputTokens,
            tags: m.tags,
            createdAt: m.createdAt,
            updatedAt: m.updatedAt
        }));
    }
    return report;
}

async function generateSummaryReport(options = {}) {
    const dashboard = await generateDashboard();
    const certification = await getCertificationSummary();
    const manifest = await storage.getRegistryManifest();
    return {
        timestamp: new Date().toISOString(),
        version: '1.0.0',
        summary: dashboard.summary,
        certification: {
            total: certification.totalModels,
            certified: certification.certifiedCount,
            percentage: certification.certifiedPercentage
        },
        health: dashboard.health,
        providers: dashboard.providers.map(p => ({
            provider: p.provider,
            count: p.count,
            certified: p.certified,
            online: p.online
        })),
        manifest: {
            version: manifest.version,
            schemaVersion: manifest.schemaVersion,
            registryVersion: manifest.registryVersion,
            migrationVersion: manifest.migrationVersion,
            updatedAt: manifest.updatedAt,
            totalBackups: manifest.totalBackups
        },
        generatedAt: new Date().toISOString()
    };
}

async function generateHealthReport(options = {}) {
    const models = await storage.getModels();
    const manifest = await storage.getRegistryManifest();
    const healthy = models.filter(m => m.health >= 70);
    const unhealthy = models.filter(m => m.health < 70 && m.health > 0);
    const unknown = models.filter(m => m.health === undefined || m.health === null);
    return {
        timestamp: new Date().toISOString(),
        version: '1.0.0',
        summary: {
            total: models.length,
            healthy: healthy.length,
            unhealthy: unhealthy.length,
            unknown: unknown.length
        },
        healthyModels: healthy.map(m => ({
            id: m.id,
            name: m.name,
            provider: m.provider,
            health: m.health,
            certified: m.certified,
            runtimeStatus: m.runtimeStatus
        })),
        unhealthyModels: unhealthy.map(m => ({
            id: m.id,
            name: m.name,
            provider: m.provider,
            health: m.health,
            certified: m.certified,
            runtimeStatus: m.runtimeStatus
        })),
        manifest: {
            version: manifest.version,
            updatedAt: manifest.updatedAt
        }
    };
}

async function generateCapabilityReport(options = {}) {
    const models = await storage.getModels();
    const { getModelCapabilities } = require('./helpers');
    const capabilityMap = {};
    for (const model of models) {
        const caps = getModelCapabilities(model);
        for (const cap of caps) {
            if (!capabilityMap[cap]) {
                capabilityMap[cap] = {
                    capability: cap,
                    models: [],
                    certified: 0,
                    online: 0,
                    totalHealth: 0
                };
            }
            capabilityMap[cap].models.push(model.id);
            if (model.certified) capabilityMap[cap].certified++;
            if (model.runtimeStatus === 'online') capabilityMap[cap].online++;
            capabilityMap[cap].totalHealth += (model.health || 0);
        }
    }
    const capabilities = Object.values(capabilityMap).map(cap => ({
        ...cap,
        averageHealth: cap.models.length > 0 ? (cap.totalHealth / cap.models.length) : 0
    }));
    capabilities.sort((a, b) => b.models.length - a.models.length);
    return {
        timestamp: new Date().toISOString(),
        version: '1.0.0',
        summary: {
            totalCapabilities: capabilities.length,
            totalModels: models.length
        },
        capabilities
    };
}

module.exports = {
    generateReport,
    generateSummaryReport,
    generateHealthReport,
    generateCapabilityReport
};
EOF
print_success "report.js written"

print_step "Writing stats.js..."
cat > "${ENGINE_DIR}/stats.js" << 'EOF'
/**
 * Secret Intelligence Model Registry Engine - Statistics
 * W32 - Model Registry Engine - PRODUCTION FINAL
 */

const storage = require('./storage');
const { getModelCapabilities, groupModelsByProvider, groupModelsByFamily } = require('./helpers');

async function getStatistics(options = {}) {
    const models = await storage.getModels();
    const manifest = await storage.getRegistryManifest();
    const stats = {
        timestamp: new Date().toISOString(),
        total: {
            models: models.length,
            providers: 0,
            families: 0,
            capabilities: 0
        },
        status: {
            active: models.filter(m => m.status === 'active').length,
            draft: models.filter(m => m.status === 'draft').length,
            deprecated: models.filter(m => m.status === 'deprecated').length,
            archived: models.filter(m => m.status === 'archived').length
        },
        runtime: {
            online: models.filter(m => m.runtimeStatus === 'online').length,
            offline: models.filter(m => m.runtimeStatus === 'offline').length,
            degraded: models.filter(m => m.runtimeStatus === 'degraded').length,
            maintenance: models.filter(m => m.runtimeStatus === 'maintenance').length,
            unknown: models.filter(m => m.runtimeStatus === 'unknown').length
        },
        certification: {
            certified: models.filter(m => m.certified).length,
            uncertified: models.filter(m => !m.certified).length,
            percentage: models.length > 0 ? (models.filter(m => m.certified).length / models.length * 100) : 0
        },
        health: {
            average: models.length > 0 ? models.reduce((sum, m) => sum + (m.health || 0), 0) / models.length : 0,
            excellent: models.filter(m => m.health >= 90).length,
            good: models.filter(m => m.health >= 70 && m.health < 90).length,
            fair: models.filter(m => m.health >= 50 && m.health < 70).length,
            poor: models.filter(m => m.health >= 30 && m.health < 50).length,
            critical: models.filter(m => m.health > 0 && m.health < 30).length,
            unknown: models.filter(m => m.health === undefined || m.health === null).length
        },
        cost: {
            free: models.filter(m => m.costProfile === 'free').length,
            low: models.filter(m => m.costProfile === 'low').length,
            medium: models.filter(m => m.costProfile === 'medium').length,
            high: models.filter(m => m.costProfile === 'high').length,
            premium: models.filter(m => m.costProfile === 'premium').length,
            unknown: models.filter(m => !m.costProfile).length
        },
        availability: {
            public: models.filter(m => m.availability === 'public').length,
            private: models.filter(m => m.availability === 'private').length,
            restricted: models.filter(m => m.availability === 'restricted').length,
            internal: models.filter(m => m.availability === 'internal').length
        },
        categories: {},
        modalities: {},
        capabilities: {},
        providers: {},
        families: {},
        manifest: {
            version: manifest.version,
            schemaVersion: manifest.schemaVersion,
            registryVersion: manifest.registryVersion,
            migrationVersion: manifest.migrationVersion,
            updatedAt: manifest.updatedAt,
            totalBackups: manifest.totalBackups,
            checksum: manifest.checksum
        }
    };
    const categoryGroups = {};
    for (const model of models) {
        const category = model.category || 'unknown';
        if (!categoryGroups[category]) categoryGroups[category] = 0;
        categoryGroups[category]++;
    }
    stats.categories = categoryGroups;
    stats.total.categories = Object.keys(categoryGroups).length;
    const modalityGroups = {};
    for (const model of models) {
        const modality = model.modality || 'unknown';
        if (!modalityGroups[modality]) modalityGroups[modality] = 0;
        modalityGroups[modality]++;
    }
    stats.modalities = modalityGroups;
    stats.total.modalities = Object.keys(modalityGroups).length;
    const capabilityCounts = {};
    for (const model of models) {
        const caps = getModelCapabilities(model);
        for (const cap of caps) {
            if (!capabilityCounts[cap]) capabilityCounts[cap] = 0;
            capabilityCounts[cap]++;
        }
    }
    stats.capabilities = capabilityCounts;
    stats.total.capabilities = Object.keys(capabilityCounts).length;
    const providerGroups = groupModelsByProvider(models);
    for (const [provider, providerModels] of Object.entries(providerGroups)) {
        stats.providers[provider] = {
            count: providerModels.length,
            certified: providerModels.filter(m => m.certified).length,
            online: providerModels.filter(m => m.runtimeStatus === 'online').length,
            health: providerModels.reduce((sum, m) => sum + (m.health || 0), 0) / providerModels.length
        };
    }
    stats.total.providers = Object.keys(providerGroups).length;
    const familyGroups = groupModelsByFamily(models);
    for (const [family, familyModels] of Object.entries(familyGroups)) {
        stats.families[family] = {
            count: familyModels.length,
            certified: familyModels.filter(m => m.certified).length,
            online: familyModels.filter(m => m.runtimeStatus === 'online').length,
            health: familyModels.reduce((sum, m) => sum + (m.health || 0), 0) / familyModels.length
        };
    }
    stats.total.families = Object.keys(familyGroups).length;
    return stats;
}

async function getStatisticsSummary(options = {}) {
    const fullStats = await getStatistics(options);
    return {
        timestamp: fullStats.timestamp,
        total: fullStats.total,
        status: fullStats.status,
        runtime: fullStats.runtime,
        certification: {
            certified: fullStats.certification.certified,
            percentage: fullStats.certification.percentage
        },
        health: {
            average: fullStats.health.average,
            excellent: fullStats.health.excellent,
            good: fullStats.health.good,
            fair: fullStats.health.fair,
            poor: fullStats.health.poor,
            critical: fullStats.health.critical
        },
        providers: Object.keys(fullStats.providers).length,
        families: Object.keys(fullStats.families).length,
        capabilities: Object.keys(fullStats.capabilities).length,
        manifest: fullStats.manifest
    };
}

async function getProviderStatistics(provider, options = {}) {
    const models = await storage.getModels();
    const providerModels = models.filter(m => m.provider === provider);
    if (providerModels.length === 0) {
        return { provider, exists: false, message: `Provider "${provider}" not found` };
    }
    const capabilities = new Set();
    for (const model of providerModels) {
        const caps = getModelCapabilities(model);
        for (const cap of caps) { capabilities.add(cap); }
    }
    return {
        provider,
        exists: true,
        timestamp: new Date().toISOString(),
        total: providerModels.length,
        certified: providerModels.filter(m => m.certified).length,
        online: providerModels.filter(m => m.runtimeStatus === 'online').length,
        health: {
            average: providerModels.reduce((sum, m) => sum + (m.health || 0), 0) / providerModels.length,
            distribution: {
                excellent: providerModels.filter(m => m.health >= 90).length,
                good: providerModels.filter(m => m.health >= 70 && m.health < 90).length,
                fair: providerModels.filter(m => m.health >= 50 && m.health < 70).length,
                poor: providerModels.filter(m => m.health >= 30 && m.health < 50).length,
                critical: providerModels.filter(m => m.health > 0 && m.health < 30).length
            }
        },
        models: providerModels.map(m => ({
            id: m.id,
            name: m.name,
            family: m.family,
            version: m.version,
            status: m.status,
            runtimeStatus: m.runtimeStatus,
            certified: m.certified,
            health: m.health,
            capabilities: getModelCapabilities(m)
        })),
        capabilities: Array.from(capabilities),
        families: [...new Set(providerModels.map(m => m.family))]
    };
}

async function getFamilyStatistics(family, options = {}) {
    const models = await storage.getModels();
    const familyModels = models.filter(m => m.family === family);
    if (familyModels.length === 0) {
        return { family, exists: false, message: `Family "${family}" not found` };
    }
    const capabilities = new Set();
    for (const model of familyModels) {
        const caps = getModelCapabilities(model);
        for (const cap of caps) { capabilities.add(cap); }
    }
    return {
        family,
        exists: true,
        timestamp: new Date().toISOString(),
        total: familyModels.length,
        certified: familyModels.filter(m => m.certified).length,
        online: familyModels.filter(m => m.runtimeStatus === 'online').length,
        health: {
            average: familyModels.reduce((sum, m) => sum + (m.health || 0), 0) / familyModels.length,
            distribution: {
                excellent: familyModels.filter(m => m.health >= 90).length,
                good: familyModels.filter(m => m.health >= 70 && m.health < 90).length,
                fair: familyModels.filter(m => m.health >= 50 && m.health < 70).length,
                poor: familyModels.filter(m => m.health >= 30 && m.health < 50).length,
                critical: familyModels.filter(m => m.health > 0 && m.health < 30).length
            }
        },
        models: familyModels.map(m => ({
            id: m.id,
            name: m.name,
            provider: m.provider,
            version: m.version,
            status: m.status,
            runtimeStatus: m.runtimeStatus,
            certified: m.certified,
            health: m.health,
            capabilities: getModelCapabilities(m)
        })),
        capabilities: Array.from(capabilities),
        providers: [...new Set(familyModels.map(m => m.provider))]
    };
}

module.exports = {
    getStatistics,
    getStatisticsSummary,
    getProviderStatistics,
    getFamilyStatistics
};
EOF
print_success "stats.js written"

print_step "Writing registryManagement.js..."
cat > "${ENGINE_DIR}/registryManagement.js" << 'EOF'
/**
 * Secret Intelligence Model Registry Engine - Registry Management
 * W32 - Model Registry Engine - PRODUCTION FINAL
 */

const fs = require('fs').promises;
const path = require('path');
const storage = require('./storage');
const { getStatistics } = require('./stats');
const { generateReport } = require('./report');
const { generateDashboard } = require('./dashboard');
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

function getAdminConfig() {
    return { ...adminConfig };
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
    for (const key of allowedKeys) {
        if (updates[key] !== undefined) {
            adminConfig[key] = updates[key];
        }
    }
    return { ...adminConfig };
}

async function exportRegistry(filePath, options = {}) {
    if (!filePath) {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        filePath = path.join(process.cwd(), 'exports', `model-registry-export-${timestamp}.json`);
    }
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    const registry = await storage.loadRegistry();
    const metadata = await storage.loadMetadata();
    const stats = await getStatistics();
    const dashboard = await generateDashboard();
    const manifest = await storage.getRegistryManifest();
    const exportData = {
        exportedAt: new Date().toISOString(),
        version: '1.0.0',
        metadata: {
            exportedBy: options.exportedBy || 'system',
            includeStats: options.includeStats !== false,
            includeDashboard: options.includeDashboard !== false,
            includeMetadata: options.includeMetadata !== false,
            includeManifest: options.includeManifest !== false
        },
        registry: registry,
        stats: options.includeStats !== false ? stats : undefined,
        dashboard: options.includeDashboard !== false ? dashboard : undefined,
        metadata: options.includeMetadata !== false ? metadata : undefined,
        manifest: options.includeManifest !== false ? manifest : undefined,
        adminConfig: options.includeAdminConfig !== false ? getAdminConfig() : undefined
    };
    await fs.writeFile(filePath, JSON.stringify(exportData, null, 2), 'utf8');
    return filePath;
}

async function importRegistry(filePath, options = {}) {
    const data = await fs.readFile(filePath, 'utf8');
    const importData = JSON.parse(data);
    if (!importData.registry || !importData.registry.models) {
        throw new Error('Invalid registry file: missing registry data');
    }
    const results = {
        imported: 0,
        skipped: 0,
        errors: [],
        total: importData.registry.models.length
    };
    await storage.backupRegistry();
    for (const model of importData.registry.models) {
        try {
            const existing = await storage.getModel(model.id);
            if (existing && !options.overwrite) {
                results.skipped++;
                continue;
            }
            if (existing && options.overwrite) {
                await storage.updateModel(model.id, model);
            } else {
                await storage.addModel(model);
            }
            results.imported++;
        } catch (e) {
            results.errors.push({ id: model.id, error: e.message });
        }
    }
    const metadata = await storage.loadMetadata();
    metadata.lastImport = new Date().toISOString();
    metadata.importCount = (metadata.importCount || 0) + 1;
    await storage.saveMetadata(metadata);
    if (importData.adminConfig) {
        updateAdminConfig(importData.adminConfig);
    }
    return results;
}

async function backupRegistry(options = {}) {
    return await storage.backupRegistry();
}

async function restoreRegistry(backupFile, options = {}) {
    try {
        await fs.access(backupFile);
    } catch (e) {
        throw new Error(`Backup file not found: ${backupFile}`);
    }
    if (options.backupCurrent !== false) {
        await storage.backupRegistry();
    }
    await storage.restoreRegistry(backupFile);
    return {
        restored: true,
        backupFile,
        timestamp: new Date().toISOString()
    };
}

async function listBackups(options = {}) {
    return await storage.listBackups();
}

async function getRegistryManifest(options = {}) {
    return await storage.getRegistryManifest();
}

async function clearRegistryCache(options = {}) {
    storage.clearCache();
    return {
        cleared: true,
        timestamp: new Date().toISOString()
    };
}

async function validateRegistry(options = {}) {
    const { validateRegistry: validateRegistryFn } = require('./registry');
    return await validateRegistryFn();
}

async function getRegistryStatistics(options = {}) {
    const { getRegistryStatistics: getStats } = require('./registry');
    return await getStats();
}

async function generateRegistryReport(options = {}) {
    const { generateReport: generateReportFn } = require('./report');
    return await generateReportFn(options);
}

async function generateRegistryDashboard(options = {}) {
    const { generateDashboard: generateDashboardFn } = require('./dashboard');
    return await generateDashboardFn(options);
}

async function getRegistryChecksum(options = {}) {
    return await storage.getRegistryChecksum();
}

module.exports = {
    getAdminConfig,
    updateAdminConfig,
    exportRegistry,
    importRegistry,
    backupRegistry,
    restoreRegistry,
    listBackups,
    getRegistryManifest,
    clearRegistryCache,
    validateRegistry,
    getRegistryStatistics,
    generateRegistryReport,
    generateRegistryDashboard,
    getRegistryChecksum
};
EOF
print_success "registryManagement.js written"

print_step "Writing seeds.js..."
cat > "${ENGINE_DIR}/seeds.js" << 'EOF'
/**
 * Secret Intelligence Model Registry Engine - Seeds
 * W32 - Model Registry Engine - PRODUCTION FINAL
 */

const { PROVIDERS, FAMILIES, CATEGORY, MODALITY, COST_TIER } = require('./constants');

function getSeedModels() {
    return [
        {
            id: 'gpt-4.1',
            name: 'GPT-4.1',
            provider: PROVIDERS.OPENAI,
            family: FAMILIES.GPT,
            version: '4.1.0',
            description: 'OpenAI latest GPT-4.1 with advanced reasoning',
            endpoint: 'https://api.openai.com/v1/chat/completions',
            category: CATEGORY.CHAT,
            modality: MODALITY.TEXT,
            costProfile: COST_TIER.HIGH,
            contextWindow: 128000,
            maxOutputTokens: 16384,
            supportsStreaming: true,
            supportsToolCalling: true,
            supportsFunctionCalling: true,
            supportsJSON: true,
            supportsReasoning: true,
            supportsStructuredOutput: true,
            supportsBatch: true,
            supportsCaching: true,
            supportsCodeGeneration: true,
            supportsLongContext: true,
            tags: ['openai', 'gpt', 'production', 'flagship', 'router'],
            health: 98,
            priority: 95,
            weight: 10
        },
        {
            id: 'gpt-4o',
            name: 'GPT-4o',
            provider: PROVIDERS.OPENAI,
            family: FAMILIES.GPT,
            version: '4.0.0',
            description: 'OpenAI multimodal GPT-4o for vision and audio',
            endpoint: 'https://api.openai.com/v1/chat/completions',
            category: CATEGORY.CHAT,
            modality: MODALITY.MULTIMODAL,
            costProfile: COST_TIER.HIGH,
            contextWindow: 128000,
            maxOutputTokens: 4096,
            supportsStreaming: true,
            supportsVision: true,
            supportsAudio: true,
            supportsToolCalling: true,
            supportsFunctionCalling: true,
            supportsJSON: true,
            supportsReasoning: true,
            supportsStructuredOutput: true,
            supportsBatch: true,
            supportsCaching: true,
            supportsMultimodal: true,
            tags: ['openai', 'gpt', 'multimodal', 'production', 'router'],
            health: 97,
            priority: 93,
            weight: 10
        },
        {
            id: 'claude-3-opus',
            name: 'Claude 3 Opus',
            provider: PROVIDERS.ANTHROPIC,
            family: FAMILIES.CLAUDE,
            version: '3.0.0',
            description: 'Anthropic most powerful Claude 3 Opus',
            endpoint: 'https://api.anthropic.com/v1/messages',
            category: CATEGORY.CHAT,
            modality: MODALITY.TEXT,
            costProfile: COST_TIER.HIGH,
            contextWindow: 200000,
            maxOutputTokens: 4096,
            supportsStreaming: true,
            supportsToolCalling: true,
            supportsFunctionCalling: true,
            supportsJSON: true,
            supportsReasoning: true,
            supportsLongContext: true,
            supportsCaching: true,
            tags: ['anthropic', 'claude', 'production', 'flagship', 'router'],
            health: 96,
            priority: 92,
            weight: 10
        },
        {
            id: 'gemini-2.5-pro',
            name: 'Gemini 2.5 Pro',
            provider: PROVIDERS.GOOGLE,
            family: FAMILIES.GEMINI,
            version: '2.5.0',
            description: 'Google Gemini 2.5 Pro with massive context',
            endpoint: 'https://generativelanguage.googleapis.com/v1beta/models',
            category: CATEGORY.CHAT,
            modality: MODALITY.MULTIMODAL,
            costProfile: COST_TIER.HIGH,
            contextWindow: 2097152,
            maxOutputTokens: 8192,
            supportsStreaming: true,
            supportsVision: true,
            supportsAudio: true,
            supportsToolCalling: true,
            supportsFunctionCalling: true,
            supportsJSON: true,
            supportsReasoning: true,
            supportsWebSearch: true,
            supportsRAG: true,
            supportsMultimodal: true,
            supportsLongContext: true,
            tags: ['google', 'gemini', 'production', 'flagship', 'router'],
            health: 97,
            priority: 94,
            weight: 10
        },
        {
            id: 'gemini-2.0-flash',
            name: 'Gemini 2.0 Flash',
            provider: PROVIDERS.GOOGLE,
            family: FAMILIES.GEMINI,
            version: '2.0.0',
            description: 'Google fast Gemini 2.0 Flash',
            endpoint: 'https://generativelanguage.googleapis.com/v1beta/models',
            category: CATEGORY.CHAT,
            modality: MODALITY.MULTIMODAL,
            costProfile: COST_TIER.LOW,
            contextWindow: 1048576,
            maxOutputTokens: 8192,
            supportsStreaming: true,
            supportsVision: true,
            supportsAudio: true,
            supportsToolCalling: true,
            supportsFunctionCalling: true,
            supportsJSON: true,
            supportsReasoning: true,
            supportsWebSearch: true,
            supportsRAG: true,
            supportsMultimodal: true,
            supportsLongContext: true,
            tags: ['google', 'gemini', 'fast', 'production', 'router'],
            health: 94,
            priority: 84,
            weight: 9
        },
        {
            id: 'groq-llama-3.3-70b',
            name: 'Groq Llama 3.3 70B',
            provider: PROVIDERS.GROQ,
            family: FAMILIES.LLAMA,
            version: '3.3.0',
            description: 'Groq fastest Llama 3.3 70B inference',
            endpoint: 'https://api.groq.com/openai/v1/chat/completions',
            category: CATEGORY.CHAT,
            modality: MODALITY.TEXT,
            costProfile: COST_TIER.MEDIUM,
            contextWindow: 8192,
            maxOutputTokens: 4096,
            supportsStreaming: true,
            supportsToolCalling: true,
            supportsFunctionCalling: true,
            supportsJSON: true,
            supportsReasoning: true,
            tags: ['groq', 'llama', 'fast', 'production', 'router'],
            health: 93,
            priority: 82,
            weight: 8
        },
        {
            id: 'deepseek-chat',
            name: 'DeepSeek Chat',
            provider: PROVIDERS.DEEPSEEK,
            family: FAMILIES.DEEPSEEK,
            version: '3.0.0',
            description: 'DeepSeek advanced chat with reasoning',
            endpoint: 'https://api.deepseek.com/v1/chat/completions',
            category: CATEGORY.CHAT,
            modality: MODALITY.TEXT,
            costProfile: COST_TIER.LOW,
            contextWindow: 128000,
            maxOutputTokens: 4096,
            supportsStreaming: true,
            supportsToolCalling: true,
            supportsFunctionCalling: true,
            supportsJSON: true,
            supportsReasoning: true,
            supportsLongContext: true,
            tags: ['deepseek', 'chat', 'reasoning', 'production', 'router'],
            health: 92,
            priority: 80,
            weight: 8
        },
        {
            id: 'deepseek-reasoner',
            name: 'DeepSeek Reasoner',
            provider: PROVIDERS.DEEPSEEK,
            family: FAMILIES.DEEPSEEK,
            version: '3.0.0',
            description: 'DeepSeek specialized reasoning model',
            endpoint: 'https://api.deepseek.com/v1/chat/completions',
            category: CATEGORY.REASONING,
            modality: MODALITY.TEXT,
            costProfile: COST_TIER.LOW,
            contextWindow: 128000,
            maxOutputTokens: 4096,
            supportsStreaming: true,
            supportsJSON: true,
            supportsReasoning: true,
            supportsLongContext: true,
            tags: ['deepseek', 'reasoner', 'reasoning', 'production', 'router'],
            health: 90,
            priority: 78,
            weight: 7
        },
        {
            id: 'qwen-2.5-72b',
            name: 'Qwen 2.5 72B',
            provider: PROVIDERS.QWEN,
            family: FAMILIES.QWEN,
            version: '2.5.0',
            description: 'Alibaba Qwen 2.5 72B open-source model',
            endpoint: 'https://api.together.xyz/v1/chat/completions',
            category: CATEGORY.CHAT,
            modality: MODALITY.TEXT,
            costProfile: COST_TIER.MEDIUM,
            contextWindow: 32768,
            maxOutputTokens: 4096,
            supportsStreaming: true,
            supportsToolCalling: true,
            supportsFunctionCalling: true,
            supportsJSON: true,
            tags: ['qwen', 'alibaba', 'production', 'router'],
            health: 89,
            priority: 72,
            weight: 7
        },
        {
            id: 'llama-3.1-70b',
            name: 'Llama 3.1 70B',
            provider: PROVIDERS.META,
            family: FAMILIES.LLAMA,
            version: '3.1.0',
            description: 'Meta Llama 3.1 70B open-source model',
            endpoint: 'https://api.together.xyz/v1/chat/completions',
            category: CATEGORY.CHAT,
            modality: MODALITY.TEXT,
            costProfile: COST_TIER.MEDIUM,
            contextWindow: 128000,
            maxOutputTokens: 4096,
            supportsStreaming: true,
            supportsToolCalling: true,
            supportsFunctionCalling: true,
            supportsJSON: true,
            supportsReasoning: true,
            supportsLongContext: true,
            tags: ['meta', 'llama', 'open-source', 'production', 'router'],
            health: 91,
            priority: 80,
            weight: 8
        },
        {
            id: 'mistral-large-2',
            name: 'Mistral Large 2',
            provider: PROVIDERS.MISTRAL,
            family: FAMILIES.MISTRAL,
            version: '2.0.0',
            description: 'Mistral flagship large model',
            endpoint: 'https://api.mistral.ai/v1/chat/completions',
            category: CATEGORY.CHAT,
            modality: MODALITY.TEXT,
            costProfile: COST_TIER.MEDIUM,
            contextWindow: 128000,
            maxOutputTokens: 4096,
            supportsStreaming: true,
            supportsToolCalling: true,
            supportsFunctionCalling: true,
            supportsJSON: true,
            supportsReasoning: true,
            supportsLongContext: true,
            tags: ['mistral', 'production', 'flagship', 'router'],
            health: 92,
            priority: 85,
            weight: 9
        },
        {
            id: 'ollama-llama-3.1-70b',
            name: 'Ollama Llama 3.1 70B',
            provider: PROVIDERS.OLLAMA,
            family: FAMILIES.LLAMA,
            version: '3.1.0',
            description: 'Local Llama 3.1 70B via Ollama',
            endpoint: 'http://localhost:11434/api/chat',
            category: CATEGORY.CHAT,
            modality: MODALITY.TEXT,
            costProfile: COST_TIER.FREE,
            contextWindow: 128000,
            maxOutputTokens: 4096,
            supportsStreaming: true,
            supportsJSON: true,
            supportsOfflineExecution: true,
            tags: ['ollama', 'local', 'llama', 'offline', 'router'],
            health: 78,
            priority: 40,
            weight: 4,
            availability: 'internal'
        }
    ];
}

function getActiveSeedModels() {
    return getSeedModels().map(model => ({
        ...model,
        status: 'active',
        runtimeStatus: 'online',
        health: model.health || 80,
        certified: false
    }));
}

function getCertifiedSeedModels() {
    return getActiveSeedModels().map(model => ({
        ...model,
        certified: true,
        certifiedBy: 'system',
        certifiedAt: new Date().toISOString()
    }));
}

module.exports = {
    getSeedModels,
    getActiveSeedModels,
    getCertifiedSeedModels
};
EOF
print_success "seeds.js written"

print_step "Writing audit.js..."
cat > "${ENGINE_DIR}/audit.js" << 'EOF'
/**
 * Secret Intelligence Model Registry Engine - Audit
 * W32 - Model Registry Engine - PRODUCTION FINAL
 */

const fs = require('fs').promises;
const path = require('path');
const { REGISTRY_CONFIG } = require('./constants');

const AUDIT_DIR = path.join(process.cwd(), REGISTRY_CONFIG.auditLogPath);
const AUDIT_FILE = path.join(AUDIT_DIR, 'audit.log');

async function ensureAuditDir() {
    await fs.mkdir(AUDIT_DIR, { recursive: true });
}

async function auditLog(entry) {
    if (!REGISTRY_CONFIG.enableAudit) return;
    await ensureAuditDir();
    const logEntry = {
        ...entry,
        timestamp: entry.timestamp || new Date().toISOString()
    };
    const logLine = JSON.stringify(logEntry) + '\n';
    try {
        await fs.appendFile(AUDIT_FILE, logLine, 'utf8');
    } catch (e) {
        console.error('[W32] Failed to write audit log:', e.message);
    }
}

async function getAuditLogs(options = {}) {
    await ensureAuditDir();
    try {
        const data = await fs.readFile(AUDIT_FILE, 'utf8');
        const lines = data.split('\n').filter(line => line.trim());
        let logs = lines.map(line => JSON.parse(line));
        if (options.limit) { logs = logs.slice(-options.limit); }
        if (options.entity) { logs = logs.filter(l => l.entity === options.entity); }
        if (options.entityId) { logs = logs.filter(l => l.entityId === options.entityId); }
        if (options.action) { logs = logs.filter(l => l.action === options.action); }
        if (options.fromDate) { logs = logs.filter(l => l.timestamp >= options.fromDate); }
        if (options.toDate) { logs = logs.filter(l => l.timestamp <= options.toDate); }
        return logs;
    } catch (e) {
        return [];
    }
}

async function clearAuditLogs() {
    if (!REGISTRY_CONFIG.enableAudit) return;
    await ensureAuditDir();
    try {
        await fs.unlink(AUDIT_FILE);
    } catch (e) {}
}

module.exports = {
    auditLog,
    getAuditLogs,
    clearAuditLogs,
    ensureAuditDir
};
EOF
print_success "audit.js written"

print_step "Writing health.js..."
cat > "${ENGINE_DIR}/health.js" << 'EOF'
/**
 * Secret Intelligence Model Registry Engine - Health
 * W32 - Model Registry Engine - PRODUCTION FINAL
 */

const fs = require('fs').promises;
const path = require('path');
const { REGISTRY_CONFIG } = require('./constants');
const storage = require('./storage');

const HEALTH_DIR = path.join(process.cwd(), REGISTRY_CONFIG.storagePath, 'health');
const HEALTH_FILE = path.join(HEALTH_DIR, 'health.json');

async function ensureHealthDir() {
    await fs.mkdir(HEALTH_DIR, { recursive: true });
}

async function recordHealthCheck(modelId, status, details = {}) {
    await ensureHealthDir();
    const healthData = {
        timestamp: new Date().toISOString(),
        modelId,
        status,
        details
    };
    try {
        let history = [];
        try {
            const data = await fs.readFile(HEALTH_FILE, 'utf8');
            history = JSON.parse(data);
        } catch (e) {}
        history.push(healthData);
        const maxSize = REGISTRY_CONFIG.healthHistorySize || 100;
        if (history.length > maxSize) {
            history = history.slice(-maxSize);
        }
        await fs.writeFile(HEALTH_FILE, JSON.stringify(history, null, 2), 'utf8');
    } catch (e) {
        console.error('[W32] Failed to record health check:', e.message);
    }
}

async function getHealthHistory(options = {}) {
    await ensureHealthDir();
    try {
        const data = await fs.readFile(HEALTH_FILE, 'utf8');
        let history = JSON.parse(data);
        if (options.modelId) {
            history = history.filter(h => h.modelId === options.modelId);
        }
        if (options.limit) {
            history = history.slice(-options.limit);
        }
        return history;
    } catch (e) {
        return [];
    }
}

async function getModelHealthStatus(modelId) {
    const history = await getHealthHistory({ modelId, limit: 10 });
    if (history.length === 0) {
        return { modelId, status: 'unknown', lastCheck: null, consecutiveFailures: 0, history: [] };
    }
    const lastCheck = history[history.length - 1];
    const failures = history.filter(h => h.status === 'failure');
    const consecutiveFailures = failures.length > 0 ? history.slice(-failures.length).filter(h => h.status === 'failure').length : 0;
    return {
        modelId,
        status: lastCheck.status,
        lastCheck: lastCheck.timestamp,
        consecutiveFailures,
        history: history.slice(-5)
    };
}

async function getOverallHealth() {
    const models = await storage.getModels();
    const healthStatus = {};
    for (const model of models) {
        healthStatus[model.id] = await getModelHealthStatus(model.id);
    }
    const total = models.length;
    const healthy = Object.values(healthStatus).filter(h => h.status === 'healthy').length;
    const degraded = Object.values(healthStatus).filter(h => h.status === 'degraded').length;
    const unhealthy = Object.values(healthStatus).filter(h => h.status === 'failure').length;
    const unknown = Object.values(healthStatus).filter(h => h.status === 'unknown').length;
    return {
        timestamp: new Date().toISOString(),
        total,
        healthy,
        degraded,
        unhealthy,
        unknown,
        details: healthStatus
    };
}

module.exports = {
    recordHealthCheck,
    getHealthHistory,
    getModelHealthStatus,
    getOverallHealth,
    ensureHealthDir
};
EOF
print_success "health.js written"

print_step "Writing router.js..."
cat > "${ENGINE_DIR}/router.js" << 'EOF'
/**
 * Secret Intelligence Model Registry Engine - Router
 * W32 - Model Registry Engine - PRODUCTION FINAL
 */

const { discoverRecommended, discoverAvailable } = require('./discovery');
const { ROUTER_QUERY } = require('./constants');

async function routerQuery(type, options = {}) {
    switch (type) {
        case ROUTER_QUERY.BEST_REASONING:
            return await discoverRecommended({ ...options, capability: 'reasoning', certified: true, limit: 1 });
        case ROUTER_QUERY.CHEAPEST_ONLINE:
            return await discoverAvailable({ ...options, sortBy: 'costProfile', limit: 1 });
        case ROUTER_QUERY.FASTEST_CERTIFIED:
            return await discoverRecommended({ ...options, router: 'fastest', certified: true, limit: 1 });
        case ROUTER_QUERY.BEST_MULTIMODAL:
            return await discoverRecommended({ ...options, capability: 'multimodal', certified: true, limit: 1 });
        case ROUTER_QUERY.FALLBACK_PROVIDER:
            if (!options.provider) { throw new Error('Provider required for fallback query'); }
            return await discoverAvailable({ ...options, provider: options.provider, certified: true, limit: 1 });
        case ROUTER_QUERY.BEST_COST_PERFORMANCE:
            return await discoverRecommended({ ...options, certified: true, limit: 1 });
        case ROUTER_QUERY.LOWEST_LATENCY:
            return await discoverAvailable({ ...options, router: 'fastest', limit: 1 });
        case ROUTER_QUERY.HIGHEST_RELIABILITY:
            return await discoverRecommended({ ...options, certified: true, minHealth: 90, limit: 1 });
        default:
            throw new Error(`Unknown router query type: ${type}`);
    }
}

async function bestReasoning(options = {}) {
    return await routerQuery(ROUTER_QUERY.BEST_REASONING, options);
}

async function cheapestOnline(options = {}) {
    return await routerQuery(ROUTER_QUERY.CHEAPEST_ONLINE, options);
}

async function fastestCertified(options = {}) {
    return await routerQuery(ROUTER_QUERY.FASTEST_CERTIFIED, options);
}

async function bestMultimodal(options = {}) {
    return await routerQuery(ROUTER_QUERY.BEST_MULTIMODAL, options);
}

async function fallbackForProvider(provider, options = {}) {
    return await routerQuery(ROUTER_QUERY.FALLBACK_PROVIDER, { ...options, provider });
}

module.exports = {
    routerQuery,
    bestReasoning,
    cheapestOnline,
    fastestCertified,
    bestMultimodal,
    fallbackForProvider,
    ROUTER_QUERY
};
EOF
print_success "router.js written"

print_step "Writing index.js..."
cat > "${ENGINE_DIR}/index.js" << 'EOF'
/**
 * Secret Intelligence Model Registry Engine (W32)
 * Main exports for the Model Registry Engine
 */

const {
    registerModel,
    updateModel,
    removeModel,
    getModel,
    listModels,
    findByCapability,
    findByProvider,
    findByFamily,
    findByTag,
    findByRuntimeStatus,
    findCertifiedModels,
    findAvailableModels,
    getCapabilities,
    supportsCapability,
    getModelScore
} = require('./model');

const {
    getRegistryManifest,
    getRegistryHealth,
    exportRegistry,
    backupRegistry,
    restoreRegistry,
    listBackups,
    clearCache,
    getRegistryStatistics,
    validateRegistry,
    getRegistryDiff,
    getRegistryChecksum
} = require('./registry');

const {
    certifyModel,
    decertifyModel,
    isCertified,
    getCertificationStatus,
    listCertifiedModels,
    getCertificationSummary,
    recertifyAll
} = require('./certification');

const {
    discoverByProvider,
    discoverByCapability,
    discoverByFamily,
    discoverAvailable,
    discoverRecommended,
    discoverFallbacks,
    discoverVariants,
    discoverByCriteria
} = require('./discovery');

const {
    search,
    advancedSearch,
    getSearchSuggestions
} = require('./search');

const {
    buildDependencyGraph,
    detectCircularDependencies,
    getGraphStats,
    getModelRelationships,
    resolveExecutionOrder
} = require('./graph');

const {
    generateDashboard,
    getDashboardSummary
} = require('./dashboard');

const {
    generateReport,
    generateSummaryReport,
    generateHealthReport,
    generateCapabilityReport
} = require('./report');

const {
    getStatistics,
    getStatisticsSummary,
    getProviderStatistics,
    getFamilyStatistics
} = require('./stats');

const {
    getAdminConfig,
    updateAdminConfig,
    exportRegistry: exportRegistryFile,
    importRegistry,
    backupRegistry: backupRegistryFile,
    restoreRegistry: restoreRegistryFile,
    listBackups: listBackupFiles,
    getRegistryManifest: getManifest,
    clearRegistryCache,
    validateRegistry: validateRegistryData,
    getRegistryStatistics: getStats,
    generateRegistryReport,
    generateRegistryDashboard,
    getRegistryChecksum: getChecksum
} = require('./registryManagement');

const {
    getSeedModels,
    getActiveSeedModels,
    getCertifiedSeedModels
} = require('./seeds');

const {
    MODEL_STATUS,
    RUNTIME_STATUS,
    AVAILABILITY,
    CATEGORY,
    MODALITY,
    COST_TIER,
    PROVIDERS,
    FAMILIES,
    DEFAULT_MODEL,
    REGISTRY_CONFIG,
    ROUTER_QUERY
} = require('./constants');

const {
    initializeStorage,
    getModels,
    getModel: getModelFromStorage,
    verifyRegistryIntegrity
} = require('./storage');

const {
    auditLog,
    getAuditLogs,
    clearAuditLogs
} = require('./audit');

const {
    recordHealthCheck,
    getHealthHistory,
    getModelHealthStatus,
    getOverallHealth
} = require('./health');

const {
    routerQuery,
    bestReasoning,
    cheapestOnline,
    fastestCertified,
    bestMultimodal,
    fallbackForProvider
} = require('./router');

const VERSION = '1.0.0';

async function initializeEngine(options = {}) {
    await initializeStorage();
    if (REGISTRY_CONFIG.verifyOnLoad) {
        await verifyRegistryIntegrity();
    }
    if (options.seed !== false) {
        const models = await getModels();
        if (models.length === 0) {
            const seeds = options.certified ? getCertifiedSeedModels() : getActiveSeedModels();
            for (const seed of seeds) {
                try { await registerModel(seed, 'system'); } catch (e) {}
            }
        }
    }
}

module.exports = {
    VERSION,
    initializeEngine,
    MODEL_STATUS,
    RUNTIME_STATUS,
    AVAILABILITY,
    CATEGORY,
    MODALITY,
    COST_TIER,
    PROVIDERS,
    FAMILIES,
    DEFAULT_MODEL,
    REGISTRY_CONFIG,
    ROUTER_QUERY,
    registerModel,
    updateModel,
    removeModel,
    getModel,
    listModels,
    findByCapability,
    findByProvider,
    findByFamily,
    findByTag,
    findByRuntimeStatus,
    findCertifiedModels,
    findAvailableModels,
    getCapabilities,
    supportsCapability,
    getModelScore,
    getRegistryManifest,
    getRegistryHealth,
    exportRegistry,
    backupRegistry,
    restoreRegistry,
    listBackups,
    clearCache,
    getRegistryStatistics,
    validateRegistry,
    getRegistryDiff,
    getRegistryChecksum,
    certifyModel,
    decertifyModel,
    isCertified,
    getCertificationStatus,
    listCertifiedModels,
    getCertificationSummary,
    recertifyAll,
    discoverByProvider,
    discoverByCapability,
    discoverByFamily,
    discoverAvailable,
    discoverRecommended,
    discoverFallbacks,
    discoverVariants,
    discoverByCriteria,
    search,
    advancedSearch,
    getSearchSuggestions,
    buildDependencyGraph,
    detectCircularDependencies,
    getGraphStats,
    getModelRelationships,
    resolveExecutionOrder,
    generateDashboard,
    getDashboardSummary,
    generateReport,
    generateSummaryReport,
    generateHealthReport,
    generateCapabilityReport,
    getStatistics,
    getStatisticsSummary,
    getProviderStatistics,
    getFamilyStatistics,
    getAdminConfig,
    updateAdminConfig,
    exportRegistryFile,
    importRegistry,
    backupRegistryFile,
    restoreRegistryFile,
    listBackupFiles,
    getManifest,
    clearRegistryCache,
    validateRegistryData,
    getStats,
    generateRegistryReport,
    generateRegistryDashboard,
    getChecksum,
    getSeedModels,
    getActiveSeedModels,
    getCertifiedSeedModels,
    initializeStorage,
    getModels,
    getModelFromStorage,
    verifyRegistryIntegrity,
    auditLog,
    getAuditLogs,
    clearAuditLogs,
    recordHealthCheck,
    getHealthHistory,
    getModelHealthStatus,
    getOverallHealth,
    routerQuery,
    bestReasoning,
    cheapestOnline,
    fastestCertified,
    bestMultimodal,
    fallbackForProvider
};
EOF
print_success "index.js written"

print_step "Writing README.md..."
cat > "${ENGINE_DIR}/README.md" << 'EOF'
# Secret Intelligence Model Registry Engine (W32)

## Overview
The Model Registry Engine is a comprehensive registry for managing AI models in TAI247. It provides a provider-neutral, database-driven registry for discovering, certifying, evaluating, and orchestrating AI models for the AI Router.

## Architecture
This engine follows the W31 Feature Flag Engine architectural style with modular decomposition.

## Key Features
- Complete CRUD operations for models
- Provider-neutral registry
- Model certification with requirements
- Capability-based discovery
- Dependency graph
- Dashboard and reporting
- Registry backup and restore
- Search and discovery
- Statistics and analytics
- Atomic writes with concurrency protection
- SHA-256 checksum verification
- Migration support
- Admin-configurable settings
- AI Router integration
- Filesystem-based lock (multi-process safe)
- AES-256-GCM metadata encryption
- Audit logging
- Health polling infrastructure

## Production Seed Models
- OpenAI: GPT-4.1, GPT-4o
- Anthropic: Claude 3 Opus
- Google: Gemini 2.5 Pro, Gemini 2.0 Flash
- Groq: Llama 3.3 70B
- DeepSeek: Chat, Reasoner
- Qwen: Qwen 2.5 72B
- Meta: Llama 3.1 70B
- Mistral: Large 2
- Local: Ollama

## Usage
```javascript
const { registerModel, bestReasoning } = require('./src/services/taiCore/secretIntelligenceModelRegistryEngine');

const model = await registerModel({
    name: 'GPT-4o',
    provider: 'openai',
    family: 'gpt',
    version: '4.0.0'
}, 'user123');

const reasoning = await bestReasoning();
