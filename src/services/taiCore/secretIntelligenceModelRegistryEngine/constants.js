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