/**
 * Secret Intelligence Model Registry Engine - Seeds
 * W32 - Model Registry Engine - PRODUCTION FINAL
 */

const {
    deepClone,
    generateChecksum,
    getModelCapabilities
} = require('./helpers');
const {
    PROVIDERS,
    FAMILIES,
    CATEGORY,
    MODALITY,
    COST_TIER,
    MODEL_STATUS,
    RUNTIME_STATUS,
    AVAILABILITY,
    DEFAULT_MODEL,
    VALIDATION
} = require('./constants');

const SEED_VERSION = '1.0.0';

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

const SEED_MODELS = deepFreeze([
    // ==================== OpenAI GPT Models ====================
    {
        ...DEFAULT_MODEL,
        id: 'gpt-4.1',
        name: 'GPT-4.1',
        provider: PROVIDERS.OPENAI,
        family: FAMILIES.GPT,
        version: '4.1.0',
        description: 'OpenAI\'s latest GPT-4.1 model with advanced reasoning and code generation',
        endpoint: 'https://api.openai.com/v1/chat/completions',
        category: CATEGORY.CHAT,
        modality: MODALITY.TEXT,
        runtimeStatus: RUNTIME_STATUS.ONLINE,
        availability: AVAILABILITY.PUBLIC,
        status: MODEL_STATUS.ACTIVE,
        costProfile: COST_TIER.HIGH,
        contextWindow: 128000,
        maxOutputTokens: 16384,
        supportsStreaming: true,
        supportsToolCalling: true,
        supportsFunctionCalling: true,
        supportsJSON: true,
        supportsReasoning: true,
        supportsCaching: true,
        supportsBatch: true,
        supportsStructuredOutput: true,
        supportsCodeGeneration: true,
        supportsLongContext: true,
        health: 98,
        priority: 95,
        weight: 10,
        dependencies: [],
        tags: ['openai', 'gpt', 'production', 'flagship', 'router'],
        metadata: {
            releasedAt: '2025-01-01',
            category: 'flagship',
            benchmarkScore: 98
        },
        certified: true
    },
    {
        ...DEFAULT_MODEL,
        id: 'gpt-4o',
        name: 'GPT-4o',
        provider: PROVIDERS.OPENAI,
        family: FAMILIES.GPT,
        version: '4.0.0',
        description: 'OpenAI\'s most advanced multimodal GPT-4o model for vision and audio',
        endpoint: 'https://api.openai.com/v1/chat/completions',
        category: CATEGORY.CHAT,
        modality: MODALITY.MULTIMODAL,
        runtimeStatus: RUNTIME_STATUS.ONLINE,
        availability: AVAILABILITY.PUBLIC,
        status: MODEL_STATUS.ACTIVE,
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
        supportsCaching: true,
        supportsBatch: true,
        supportsStructuredOutput: true,
        supportsMultimodal: true,
        supportsLongContext: true,
        health: 97,
        priority: 93,
        weight: 10,
        dependencies: [],
        tags: ['openai', 'gpt', 'multimodal', 'production', 'router'],
        metadata: {
            releasedAt: '2024-05-13',
            category: 'flagship',
            benchmarkScore: 97
        },
        certified: true
    },
    {
        ...DEFAULT_MODEL,
        id: 'gpt-4-turbo',
        name: 'GPT-4 Turbo',
        provider: PROVIDERS.OPENAI,
        family: FAMILIES.GPT,
        version: '4.0.0',
        description: 'OpenAI\'s high-performance GPT-4 Turbo model for production workloads',
        endpoint: 'https://api.openai.com/v1/chat/completions',
        category: CATEGORY.CHAT,
        modality: MODALITY.TEXT,
        runtimeStatus: RUNTIME_STATUS.ONLINE,
        availability: AVAILABILITY.PUBLIC,
        status: MODEL_STATUS.ACTIVE,
        costProfile: COST_TIER.MEDIUM,
        contextWindow: 128000,
        maxOutputTokens: 4096,
        supportsStreaming: true,
        supportsToolCalling: true,
        supportsFunctionCalling: true,
        supportsJSON: true,
        supportsReasoning: true,
        supportsCaching: true,
        supportsBatch: true,
        supportsStructuredOutput: true,
        supportsLongContext: true,
        health: 95,
        priority: 88,
        weight: 9,
        dependencies: [],
        tags: ['openai', 'gpt', 'production', 'router'],
        metadata: {
            releasedAt: '2024-04-09',
            category: 'high-performance',
            benchmarkScore: 95
        },
        certified: true
    },
    {
        ...DEFAULT_MODEL,
        id: 'gpt-3.5-turbo',
        name: 'GPT-3.5 Turbo',
        provider: PROVIDERS.OPENAI,
        family: FAMILIES.GPT,
        version: '3.5.0',
        description: 'OpenAI\'s fast and efficient GPT-3.5 Turbo for low-latency use cases',
        endpoint: 'https://api.openai.com/v1/chat/completions',
        category: CATEGORY.CHAT,
        modality: MODALITY.TEXT,
        runtimeStatus: RUNTIME_STATUS.ONLINE,
        availability: AVAILABILITY.PUBLIC,
        status: MODEL_STATUS.ACTIVE,
        costProfile: COST_TIER.LOW,
        contextWindow: 16385,
        maxOutputTokens: 4096,
        supportsStreaming: true,
        supportsToolCalling: true,
        supportsFunctionCalling: true,
        supportsJSON: true,
        supportsBatch: true,
        health: 90,
        priority: 70,
        weight: 8,
        dependencies: [],
        tags: ['openai', 'gpt', 'fast', 'production', 'router'],
        metadata: {
            releasedAt: '2023-11-06',
            category: 'fast',
            benchmarkScore: 90
        },
        certified: false
    },

    // ==================== Anthropic Claude Models ====================
    {
        ...DEFAULT_MODEL,
        id: 'claude-3-opus',
        name: 'Claude 3 Opus',
        provider: PROVIDERS.ANTHROPIC,
        family: FAMILIES.CLAUDE,
        version: '3.0.0',
        description: 'Anthropic\'s most powerful Claude 3 Opus for complex reasoning tasks',
        endpoint: 'https://api.anthropic.com/v1/messages',
        category: CATEGORY.CHAT,
        modality: MODALITY.TEXT,
        runtimeStatus: RUNTIME_STATUS.ONLINE,
        availability: AVAILABILITY.PUBLIC,
        status: MODEL_STATUS.ACTIVE,
        costProfile: COST_TIER.HIGH,
        contextWindow: 200000,
        maxOutputTokens: 4096,
        supportsStreaming: true,
        supportsToolCalling: true,
        supportsFunctionCalling: true,
        supportsJSON: true,
        supportsReasoning: true,
        supportsCaching: true,
        supportsLongContext: true,
        health: 96,
        priority: 92,
        weight: 10,
        dependencies: [],
        tags: ['anthropic', 'claude', 'production', 'flagship', 'router'],
        metadata: {
            releasedAt: '2024-03-04',
            category: 'flagship',
            benchmarkScore: 96
        },
        certified: true
    },
    {
        ...DEFAULT_MODEL,
        id: 'claude-3-sonnet',
        name: 'Claude 3 Sonnet',
        provider: PROVIDERS.ANTHROPIC,
        family: FAMILIES.CLAUDE,
        version: '3.0.0',
        description: 'Anthropic\'s balanced Claude 3 Sonnet for general production use',
        endpoint: 'https://api.anthropic.com/v1/messages',
        category: CATEGORY.CHAT,
        modality: MODALITY.TEXT,
        runtimeStatus: RUNTIME_STATUS.ONLINE,
        availability: AVAILABILITY.PUBLIC,
        status: MODEL_STATUS.ACTIVE,
        costProfile: COST_TIER.MEDIUM,
        contextWindow: 200000,
        maxOutputTokens: 4096,
        supportsStreaming: true,
        supportsToolCalling: true,
        supportsFunctionCalling: true,
        supportsJSON: true,
        supportsReasoning: true,
        supportsCaching: true,
        supportsLongContext: true,
        health: 93,
        priority: 83,
        weight: 9,
        dependencies: [],
        tags: ['anthropic', 'claude', 'production', 'router'],
        metadata: {
            releasedAt: '2024-03-04',
            category: 'balanced',
            benchmarkScore: 93
        },
        certified: true
    },
    {
        ...DEFAULT_MODEL,
        id: 'claude-3-haiku',
        name: 'Claude 3 Haiku',
        provider: PROVIDERS.ANTHROPIC,
        family: FAMILIES.CLAUDE,
        version: '3.0.0',
        description: 'Anthropic\'s fast and efficient Claude 3 Haiku for low-latency needs',
        endpoint: 'https://api.anthropic.com/v1/messages',
        category: CATEGORY.CHAT,
        modality: MODALITY.TEXT,
        runtimeStatus: RUNTIME_STATUS.ONLINE,
        availability: AVAILABILITY.PUBLIC,
        status: MODEL_STATUS.ACTIVE,
        costProfile: COST_TIER.LOW,
        contextWindow: 200000,
        maxOutputTokens: 4096,
        supportsStreaming: true,
        supportsJSON: true,
        supportsLongContext: true,
        health: 89,
        priority: 65,
        weight: 7,
        dependencies: [],
        tags: ['anthropic', 'claude', 'fast', 'production', 'router'],
        metadata: {
            releasedAt: '2024-03-04',
            category: 'fast',
            benchmarkScore: 89
        },
        certified: false
    },

    // ==================== Google Gemini Models ====================
    {
        ...DEFAULT_MODEL,
        id: 'gemini-2.5-pro',
        name: 'Gemini 2.5 Pro',
        provider: PROVIDERS.GOOGLE,
        family: FAMILIES.GEMINI,
        version: '2.5.0',
        description: 'Google\'s most advanced Gemini 2.5 Pro with massive context window',
        endpoint: 'https://generativelanguage.googleapis.com/v1beta/models',
        category: CATEGORY.CHAT,
        modality: MODALITY.MULTIMODAL,
        runtimeStatus: RUNTIME_STATUS.ONLINE,
        availability: AVAILABILITY.PUBLIC,
        status: MODEL_STATUS.ACTIVE,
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
        supportsCaching: true,
        supportsMultimodal: true,
        supportsLongContext: true,
        health: 97,
        priority: 94,
        weight: 10,
        dependencies: [],
        tags: ['google', 'gemini', 'production', 'flagship', 'router'],
        metadata: {
            releasedAt: '2025-03-25',
            category: 'flagship',
            benchmarkScore: 97
        },
        certified: true
    },
    {
        ...DEFAULT_MODEL,
        id: 'gemini-2.0-flash',
        name: 'Gemini 2.0 Flash',
        provider: PROVIDERS.GOOGLE,
        family: FAMILIES.GEMINI,
        version: '2.0.0',
        description: 'Google\'s fast Gemini 2.0 Flash for rapid responses',
        endpoint: 'https://generativelanguage.googleapis.com/v1beta/models',
        category: CATEGORY.CHAT,
        modality: MODALITY.MULTIMODAL,
        runtimeStatus: RUNTIME_STATUS.ONLINE,
        availability: AVAILABILITY.PUBLIC,
        status: MODEL_STATUS.ACTIVE,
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
        health: 94,
        priority: 84,
        weight: 9,
        dependencies: [],
        tags: ['google', 'gemini', 'fast', 'production', 'router'],
        metadata: {
            releasedAt: '2024-12-11',
            category: 'fast',
            benchmarkScore: 94
        },
        certified: false
    },

    // ==================== Groq Models ====================
    {
        ...DEFAULT_MODEL,
        id: 'groq-llama-3.3-70b',
        name: 'Groq Llama 3.3 70B',
        provider: PROVIDERS.GROQ,
        family: FAMILIES.LLAMA,
        version: '3.3.0',
        description: 'Groq\'s fastest Llama 3.3 70B inference for real-time responses',
        endpoint: 'https://api.groq.com/openai/v1/chat/completions',
        category: CATEGORY.CHAT,
        modality: MODALITY.TEXT,
        runtimeStatus: RUNTIME_STATUS.ONLINE,
        availability: AVAILABILITY.PUBLIC,
        status: MODEL_STATUS.ACTIVE,
        costProfile: COST_TIER.MEDIUM,
        contextWindow: 8192,
        maxOutputTokens: 4096,
        supportsStreaming: true,
        supportsToolCalling: true,
        supportsFunctionCalling: true,
        supportsJSON: true,
        supportsReasoning: true,
        health: 93,
        priority: 82,
        weight: 8,
        dependencies: [],
        tags: ['groq', 'llama', 'fast', 'production', 'router'],
        metadata: {
            releasedAt: '2024-12-01',
            category: 'fast',
            benchmarkScore: 93
        },
        certified: true
    },
    {
        ...DEFAULT_MODEL,
        id: 'groq-mixtral-8x7b',
        name: 'Groq Mixtral 8x7B',
        provider: PROVIDERS.GROQ,
        family: FAMILIES.MISTRAL,
        version: '1.0.0',
        description: 'Groq\'s fast Mixtral 8x7B inference for production workloads',
        endpoint: 'https://api.groq.com/openai/v1/chat/completions',
        category: CATEGORY.CHAT,
        modality: MODALITY.TEXT,
        runtimeStatus: RUNTIME_STATUS.ONLINE,
        availability: AVAILABILITY.PUBLIC,
        status: MODEL_STATUS.ACTIVE,
        costProfile: COST_TIER.MEDIUM,
        contextWindow: 32768,
        maxOutputTokens: 4096,
        supportsStreaming: true,
        supportsToolCalling: true,
        supportsFunctionCalling: true,
        supportsJSON: true,
        supportsReasoning: true,
        health: 90,
        priority: 78,
        weight: 8,
        dependencies: [],
        tags: ['groq', 'mixtral', 'fast', 'production', 'router'],
        metadata: {
            releasedAt: '2024-12-01',
            category: 'fast',
            benchmarkScore: 90
        },
        certified: false
    },

    // ==================== DeepSeek Models ====================
    {
        ...DEFAULT_MODEL,
        id: 'deepseek-chat',
        name: 'DeepSeek Chat',
        provider: PROVIDERS.DEEPSEEK,
        family: FAMILIES.DEEPSEEK,
        version: '3.0.0',
        description: 'DeepSeek\'s advanced chat model with powerful reasoning capabilities',
        endpoint: 'https://api.deepseek.com/v1/chat/completions',
        category: CATEGORY.CHAT,
        modality: MODALITY.TEXT,
        runtimeStatus: RUNTIME_STATUS.ONLINE,
        availability: AVAILABILITY.PUBLIC,
        status: MODEL_STATUS.ACTIVE,
        costProfile: COST_TIER.LOW,
        contextWindow: 128000,
        maxOutputTokens: 4096,
        supportsStreaming: true,
        supportsToolCalling: true,
        supportsFunctionCalling: true,
        supportsJSON: true,
        supportsReasoning: true,
        supportsLongContext: true,
        health: 92,
        priority: 80,
        weight: 8,
        dependencies: [],
        tags: ['deepseek', 'chat', 'reasoning', 'production', 'router'],
        metadata: {
            releasedAt: '2024-12-26',
            category: 'reasoning',
            benchmarkScore: 92
        },
        certified: true
    },
    {
        ...DEFAULT_MODEL,
        id: 'deepseek-reasoner',
        name: 'DeepSeek Reasoner',
        provider: PROVIDERS.DEEPSEEK,
        family: FAMILIES.DEEPSEEK,
        version: '3.0.0',
        description: 'DeepSeek\'s specialized reasoning model for complex logic tasks',
        endpoint: 'https://api.deepseek.com/v1/chat/completions',
        category: CATEGORY.REASONING,
        modality: MODALITY.TEXT,
        runtimeStatus: RUNTIME_STATUS.ONLINE,
        availability: AVAILABILITY.PUBLIC,
        status: MODEL_STATUS.ACTIVE,
        costProfile: COST_TIER.LOW,
        contextWindow: 128000,
        maxOutputTokens: 4096,
        supportsStreaming: true,
        supportsJSON: true,
        supportsReasoning: true,
        supportsLongContext: true,
        health: 90,
        priority: 78,
        weight: 7,
        dependencies: [],
        tags: ['deepseek', 'reasoner', 'reasoning', 'production', 'router'],
        metadata: {
            releasedAt: '2024-12-26',
            category: 'reasoning',
            benchmarkScore: 90
        },
        certified: true
    },
    {
        ...DEFAULT_MODEL,
        id: 'deepseek-coder',
        name: 'DeepSeek Coder',
        provider: PROVIDERS.DEEPSEEK,
        family: FAMILIES.DEEPSEEK,
        version: '1.0.0',
        description: 'DeepSeek\'s code generation model for programming tasks',
        endpoint: 'https://api.deepseek.com/v1/chat/completions',
        category: CATEGORY.CODE,
        modality: MODALITY.TEXT,
        runtimeStatus: RUNTIME_STATUS.ONLINE,
        availability: AVAILABILITY.PUBLIC,
        status: MODEL_STATUS.ACTIVE,
        costProfile: COST_TIER.LOW,
        contextWindow: 32768,
        maxOutputTokens: 4096,
        supportsStreaming: true,
        supportsJSON: true,
        supportsCodeGeneration: true,
        health: 89,
        priority: 72,
        weight: 7,
        dependencies: [],
        tags: ['deepseek', 'code', 'production', 'router'],
        metadata: {
            releasedAt: '2024-11-06',
            category: 'code',
            benchmarkScore: 89
        },
        certified: false
    },

    // ==================== Qwen Models ====================
    {
        ...DEFAULT_MODEL,
        id: 'qwen-2.5-72b',
        name: 'Qwen 2.5 72B',
        provider: PROVIDERS.QWEN,
        family: FAMILIES.QWEN,
        version: '2.5.0',
        description: 'Qwen 2.5 72B - Alibaba\'s large open-source model',
        endpoint: 'https://api.together.xyz/v1/chat/completions',
        category: CATEGORY.CHAT,
        modality: MODALITY.TEXT,
        runtimeStatus: RUNTIME_STATUS.ONLINE,
        availability: AVAILABILITY.PUBLIC,
        status: MODEL_STATUS.ACTIVE,
        costProfile: COST_TIER.MEDIUM,
        contextWindow: 32768,
        maxOutputTokens: 4096,
        supportsStreaming: true,
        supportsToolCalling: true,
        supportsFunctionCalling: true,
        supportsJSON: true,
        health: 89,
        priority: 72,
        weight: 7,
        dependencies: [],
        tags: ['qwen', 'alibaba', 'production', 'router'],
        metadata: {
            releasedAt: '2024-07-01',
            category: 'large',
            benchmarkScore: 89
        },
        certified: false
    },
    {
        ...DEFAULT_MODEL,
        id: 'qwen-2.5-14b',
        name: 'Qwen 2.5 14B',
        provider: PROVIDERS.QWEN,
        family: FAMILIES.QWEN,
        version: '2.5.0',
        description: 'Qwen 2.5 14B - Alibaba\'s efficient open-source model',
        endpoint: 'https://api.together.xyz/v1/chat/completions',
        category: CATEGORY.CHAT,
        modality: MODALITY.TEXT,
        runtimeStatus: RUNTIME_STATUS.ONLINE,
        availability: AVAILABILITY.PUBLIC,
        status: MODEL_STATUS.ACTIVE,
        costProfile: COST_TIER.LOW,
        contextWindow: 32768,
        maxOutputTokens: 4096,
        supportsStreaming: true,
        supportsJSON: true,
        health: 87,
        priority: 60,
        weight: 6,
        dependencies: [],
        tags: ['qwen', 'alibaba', 'efficient', 'production', 'router'],
        metadata: {
            releasedAt: '2024-07-01',
            category: 'efficient',
            benchmarkScore: 87
        },
        certified: false
    },

    // ==================== Meta Llama Models ====================
    {
        ...DEFAULT_MODEL,
        id: 'llama-3.1-405b',
        name: 'Llama 3.1 405B',
        provider: PROVIDERS.META,
        family: FAMILIES.LLAMA,
        version: '3.1.0',
        description: 'Meta\'s largest open-source model for heavy workloads',
        endpoint: 'https://api.together.xyz/v1/chat/completions',
        category: CATEGORY.CHAT,
        modality: MODALITY.TEXT,
        runtimeStatus: RUNTIME_STATUS.ONLINE,
        availability: AVAILABILITY.PUBLIC,
        status: MODEL_STATUS.ACTIVE,
        costProfile: COST_TIER.HIGH,
        contextWindow: 128000,
        maxOutputTokens: 4096,
        supportsStreaming: true,
        supportsToolCalling: true,
        supportsFunctionCalling: true,
        supportsJSON: true,
        supportsReasoning: true,
        supportsLongContext: true,
        health: 93,
        priority: 86,
        weight: 8,
        dependencies: [],
        tags: ['meta', 'llama', 'open-source', 'production', 'router'],
        metadata: {
            releasedAt: '2024-07-23',
            category: 'flagship',
            benchmarkScore: 93
        },
        certified: true
    },
    {
        ...DEFAULT_MODEL,
        id: 'llama-3.1-70b',
        name: 'Llama 3.1 70B',
        provider: PROVIDERS.META,
        family: FAMILIES.LLAMA,
        version: '3.1.0',
        description: 'Meta\'s balanced open-source model for production use',
        endpoint: 'https://api.together.xyz/v1/chat/completions',
        category: CATEGORY.CHAT,
        modality: MODALITY.TEXT,
        runtimeStatus: RUNTIME_STATUS.ONLINE,
        availability: AVAILABILITY.PUBLIC,
        status: MODEL_STATUS.ACTIVE,
        costProfile: COST_TIER.MEDIUM,
        contextWindow: 128000,
        maxOutputTokens: 4096,
        supportsStreaming: true,
        supportsToolCalling: true,
        supportsFunctionCalling: true,
        supportsJSON: true,
        supportsReasoning: true,
        supportsLongContext: true,
        health: 91,
        priority: 80,
        weight: 8,
        dependencies: [],
        tags: ['meta', 'llama', 'open-source', 'production', 'router'],
        metadata: {
            releasedAt: '2024-07-23',
            category: 'balanced',
            benchmarkScore: 91
        },
        certified: true
    },
    {
        ...DEFAULT_MODEL,
        id: 'llama-3.1-8b',
        name: 'Llama 3.1 8B',
        provider: PROVIDERS.META,
        family: FAMILIES.LLAMA,
        version: '3.1.0',
        description: 'Meta\'s small efficient open-source model',
        endpoint: 'https://api.together.xyz/v1/chat/completions',
        category: CATEGORY.CHAT,
        modality: MODALITY.TEXT,
        runtimeStatus: RUNTIME_STATUS.ONLINE,
        availability: AVAILABILITY.PUBLIC,
        status: MODEL_STATUS.ACTIVE,
        costProfile: COST_TIER.LOW,
        contextWindow: 128000,
        maxOutputTokens: 4096,
        supportsStreaming: true,
        supportsJSON: true,
        health: 87,
        priority: 55,
        weight: 6,
        dependencies: [],
        tags: ['meta', 'llama', 'open-source', 'efficient', 'production', 'router'],
        metadata: {
            releasedAt: '2024-07-23',
            category: 'efficient',
            benchmarkScore: 87
        },
        certified: false
    },

    // ==================== Mistral Models ====================
    {
        ...DEFAULT_MODEL,
        id: 'mistral-large-2',
        name: 'Mistral Large 2',
        provider: PROVIDERS.MISTRAL,
        family: FAMILIES.MISTRAL,
        version: '2.0.0',
        description: 'Mistral\'s flagship large model for complex tasks',
        endpoint: 'https://api.mistral.ai/v1/chat/completions',
        category: CATEGORY.CHAT,
        modality: MODALITY.TEXT,
        runtimeStatus: RUNTIME_STATUS.ONLINE,
        availability: AVAILABILITY.PUBLIC,
        status: MODEL_STATUS.ACTIVE,
        costProfile: COST_TIER.MEDIUM,
        contextWindow: 128000,
        maxOutputTokens: 4096,
        supportsStreaming: true,
        supportsToolCalling: true,
        supportsFunctionCalling: true,
        supportsJSON: true,
        supportsReasoning: true,
        supportsLongContext: true,
        health: 92,
        priority: 85,
        weight: 9,
        dependencies: [],
        tags: ['mistral', 'production', 'flagship', 'router'],
        metadata: {
            releasedAt: '2024-11-18',
            category: 'flagship',
            benchmarkScore: 92
        },
        certified: true
    },
    {
        ...DEFAULT_MODEL,
        id: 'mistral-7b-instruct',
        name: 'Mistral 7B Instruct',
        provider: PROVIDERS.MISTRAL,
        family: FAMILIES.MISTRAL,
        version: '1.0.0',
        description: 'Mistral\'s efficient 7B model for cost-effective inference',
        endpoint: 'https://api.mistral.ai/v1/chat/completions',
        category: CATEGORY.CHAT,
        modality: MODALITY.TEXT,
        runtimeStatus: RUNTIME_STATUS.ONLINE,
        availability: AVAILABILITY.PUBLIC,
        status: MODEL_STATUS.ACTIVE,
        costProfile: COST_TIER.LOW,
        contextWindow: 32768,
        maxOutputTokens: 4096,
        supportsStreaming: true,
        supportsJSON: true,
        health: 86,
        priority: 60,
        weight: 6,
        dependencies: [],
        tags: ['mistral', 'efficient', 'production', 'router'],
        metadata: {
            releasedAt: '2024-03-01',
            category: 'efficient',
            benchmarkScore: 86
        },
        certified: false
    },

    // ==================== Phi Models ====================
    {
        ...DEFAULT_MODEL,
        id: 'phi-3-medium',
        name: 'Phi-3 Medium',
        provider: PROVIDERS.PHI,
        family: FAMILIES.PHI,
        version: '3.0.0',
        description: 'Microsoft\'s efficient Phi-3 Medium for edge applications',
        endpoint: 'https://api.together.xyz/v1/chat/completions',
        category: CATEGORY.CHAT,
        modality: MODALITY.TEXT,
        runtimeStatus: RUNTIME_STATUS.ONLINE,
        availability: AVAILABILITY.PUBLIC,
        status: MODEL_STATUS.ACTIVE,
        costProfile: COST_TIER.FREE,
        contextWindow: 4096,
        maxOutputTokens: 2048,
        supportsStreaming: true,
        supportsJSON: true,
        health: 84,
        priority: 45,
        weight: 5,
        dependencies: [],
        tags: ['phi', 'microsoft', 'efficient', 'production', 'router'],
        metadata: {
            releasedAt: '2024-04-23',
            category: 'efficient',
            benchmarkScore: 84
        },
        certified: false
    },
    {
        ...DEFAULT_MODEL,
        id: 'phi-3-mini',
        name: 'Phi-3 Mini',
        provider: PROVIDERS.PHI,
        family: FAMILIES.PHI,
        version: '3.0.0',
        description: 'Microsoft\'s smallest Phi-3 model for minimal compute',
        endpoint: 'https://api.together.xyz/v1/chat/completions',
        category: CATEGORY.CHAT,
        modality: MODALITY.TEXT,
        runtimeStatus: RUNTIME_STATUS.ONLINE,
        availability: AVAILABILITY.PUBLIC,
        status: MODEL_STATUS.ACTIVE,
        costProfile: COST_TIER.FREE,
        contextWindow: 4096,
        maxOutputTokens: 2048,
        supportsStreaming: true,
        supportsJSON: true,
        health: 82,
        priority: 35,
        weight: 4,
        dependencies: [],
        tags: ['phi', 'microsoft', 'tiny', 'production', 'router'],
        metadata: {
            releasedAt: '2024-04-23',
            category: 'tiny',
            benchmarkScore: 82
        },
        certified: false
    },

    // ==================== Local Ollama Models ====================
    {
        ...DEFAULT_MODEL,
        id: 'ollama-llama-3.1-70b',
        name: 'Ollama Llama 3.1 70B',
        provider: PROVIDERS.OLLAMA,
        family: FAMILIES.LLAMA,
        version: '3.1.0',
        description: 'Local Llama 3.1 70B via Ollama for offline inference',
        endpoint: 'http://localhost:11434/api/chat',
        category: CATEGORY.CHAT,
        modality: MODALITY.TEXT,
        runtimeStatus: RUNTIME_STATUS.ONLINE,
        availability: AVAILABILITY.INTERNAL,
        status: MODEL_STATUS.ACTIVE,
        costProfile: COST_TIER.FREE,
        contextWindow: 128000,
        maxOutputTokens: 4096,
        supportsStreaming: true,
        supportsJSON: true,
        supportsOfflineExecution: true,
        health: 78,
        priority: 40,
        weight: 4,
        dependencies: [],
        tags: ['ollama', 'local', 'llama', 'offline', 'router'],
        metadata: {
            releasedAt: '2024-07-23',
            category: 'local',
            benchmarkScore: 78
        },
        certified: false
    },
    {
        ...DEFAULT_MODEL,
        id: 'ollama-mistral-7b',
        name: 'Ollama Mistral 7B',
        provider: PROVIDERS.OLLAMA,
        family: FAMILIES.MISTRAL,
        version: '1.0.0',
        description: 'Local Mistral 7B via Ollama for offline inference',
        endpoint: 'http://localhost:11434/api/chat',
        category: CATEGORY.CHAT,
        modality: MODALITY.TEXT,
        runtimeStatus: RUNTIME_STATUS.ONLINE,
        availability: AVAILABILITY.INTERNAL,
        status: MODEL_STATUS.ACTIVE,
        costProfile: COST_TIER.FREE,
        contextWindow: 32768,
        maxOutputTokens: 4096,
        supportsStreaming: true,
        supportsJSON: true,
        supportsOfflineExecution: true,
        health: 76,
        priority: 35,
        weight: 4,
        dependencies: [],
        tags: ['ollama', 'local', 'mistral', 'offline', 'router'],
        metadata: {
            releasedAt: '2024-03-01',
            category: 'local',
            benchmarkScore: 76
        },
        certified: false
    },
    {
        ...DEFAULT_MODEL,
        id: 'ollama-phi-3-mini',
        name: 'Ollama Phi-3 Mini',
        provider: PROVIDERS.OLLAMA,
        family: FAMILIES.PHI,
        version: '3.0.0',
        description: 'Local Phi-3 Mini via Ollama for lightweight offline inference',
        endpoint: 'http://localhost:11434/api/chat',
        category: CATEGORY.CHAT,
        modality: MODALITY.TEXT,
        runtimeStatus: RUNTIME_STATUS.ONLINE,
        availability: AVAILABILITY.INTERNAL,
        status: MODEL_STATUS.ACTIVE,
        costProfile: COST_TIER.FREE,
        contextWindow: 4096,
        maxOutputTokens: 2048,
        supportsStreaming: true,
        supportsJSON: true,
        supportsOfflineExecution: true,
        health: 74,
        priority: 30,
        weight: 3,
        dependencies: [],
        tags: ['ollama', 'local', 'phi', 'offline', 'router'],
        metadata: {
            releasedAt: '2024-04-23',
            category: 'local',
            benchmarkScore: 74
        },
        certified: false
    }
]);

function getSeedModels() {
    return deepClone(SEED_MODELS);
}

function getCertifiedSeedModels() {
    return deepClone(SEED_MODELS.filter(m => m.certified === true));
}

function getActiveSeedModels() {
    return deepClone(SEED_MODELS.filter(m => m.status === MODEL_STATUS.ACTIVE));
}

function getProviderSeedModels(provider) {
    if (!Object.values(PROVIDERS).includes(provider)) {
        throw new Error(`Invalid provider: ${provider}`);
    }
    return deepClone(SEED_MODELS.filter(m => m.provider === provider));
}

function getFamilySeedModels(family) {
    if (!Object.values(FAMILIES).includes(family)) {
        throw new Error(`Invalid family: ${family}`);
    }
    return deepClone(SEED_MODELS.filter(m => m.family === family));
}

function getCapabilitySeedModels(capability) {
    const result = SEED_MODELS.filter(m => {
        const caps = getModelCapabilities(m);
        return caps.includes(capability);
    });
    return deepClone(result);
}

function getSeedModel(id) {
    const model = SEED_MODELS.find(m => m.id === id);
    return model ? deepClone(model) : null;
}

function hasSeedModel(id) {
    return SEED_MODELS.some(m => m.id === id);
}

function countSeedModels() {
    return SEED_MODELS.length;
}

function countCertifiedSeedModels() {
    return SEED_MODELS.filter(m => m.certified === true).length;
}

function countProviders() {
    const providers = new Set(SEED_MODELS.map(m => m.provider));
    return providers.size;
}

function countFamilies() {
    const families = new Set(SEED_MODELS.map(m => m.family));
    return families.size;
}

function listProviders() {
    const providers = [...new Set(SEED_MODELS.map(m => m.provider))];
    return deepClone(providers.sort());
}

function listFamilies() {
    const families = [...new Set(SEED_MODELS.map(m => m.family))];
    return deepClone(families.sort());
}

function listCapabilities() {
    const capabilities = new Set();
    for (const model of SEED_MODELS) {
        const caps = getModelCapabilities(model);
        for (const cap of caps) {
            capabilities.add(cap);
        }
    }
    return deepClone([...capabilities].sort());
}

function searchSeedModels(query, options = {}) {
    if (!query || typeof query !== 'string') {
        return deepClone([]);
    }

    const searchTerm = query.toLowerCase().trim();
    let results = SEED_MODELS.filter(m => {
        const nameMatch = m.name && m.name.toLowerCase().includes(searchTerm);
        const descMatch = m.description && m.description.toLowerCase().includes(searchTerm);
        const providerMatch = m.provider && m.provider.toLowerCase().includes(searchTerm);
        const familyMatch = m.family && m.family.toLowerCase().includes(searchTerm);
        const tagMatch = m.tags && m.tags.some(t => t.toLowerCase().includes(searchTerm));
        return nameMatch || descMatch || providerMatch || familyMatch || tagMatch;
    });

    if (options.limit) {
        results = results.slice(0, options.limit);
    }

    return deepClone(results);
}

function filterSeedModels(filters = {}) {
    let results = [...SEED_MODELS];

    if (filters.provider) {
        const providers = Array.isArray(filters.provider) ? filters.provider : [filters.provider];
        results = results.filter(m => providers.includes(m.provider));
    }

    if (filters.family) {
        const families = Array.isArray(filters.family) ? filters.family : [filters.family];
        results = results.filter(m => families.includes(m.family));
    }

    if (filters.status) {
        const statuses = Array.isArray(filters.status) ? filters.status : [filters.status];
        results = results.filter(m => statuses.includes(m.status));
    }

    if (filters.runtimeStatus) {
        const statuses = Array.isArray(filters.runtimeStatus) ? filters.runtimeStatus : [filters.runtimeStatus];
        results = results.filter(m => statuses.includes(m.runtimeStatus));
    }

    if (filters.certified !== undefined) {
        results = results.filter(m => m.certified === filters.certified);
    }

    if (filters.costProfile) {
        const costs = Array.isArray(filters.costProfile) ? filters.costProfile : [filters.costProfile];
        results = results.filter(m => costs.includes(m.costProfile));
    }

    if (filters.category) {
        const categories = Array.isArray(filters.category) ? filters.category : [filters.category];
        results = results.filter(m => categories.includes(m.category));
    }

    if (filters.modality) {
        const modalities = Array.isArray(filters.modality) ? filters.modality : [filters.modality];
        results = results.filter(m => modalities.includes(m.modality));
    }

    if (filters.minHealth) {
        results = results.filter(m => m.health >= filters.minHealth);
    }

    if (filters.maxHealth) {
        results = results.filter(m => m.health <= filters.maxHealth);
    }

    if (filters.tags) {
        const tags = Array.isArray(filters.tags) ? filters.tags : [filters.tags];
        results = results.filter(m => m.tags && tags.some(t => m.tags.includes(t)));
    }

    if (filters.capability) {
        const capabilities = Array.isArray(filters.capability) ? filters.capability : [filters.capability];
        results = results.filter(m => {
            const caps = getModelCapabilities(m);
            return capabilities.every(c => caps.includes(c));
        });
    }

    if (filters.limit) {
        results = results.slice(0, filters.limit);
    }

    return deepClone(results);
}

function sortSeedModels(results, sortBy = 'health', order = 'desc') {
    const sorted = [...results];
    sorted.sort((a, b) => {
        const aVal = a[sortBy] || 0;
        const bVal = b[sortBy] || 0;
        if (typeof aVal === 'string') {
            return order === 'desc' ? bVal.localeCompare(aVal) : aVal.localeCompare(bVal);
        }
        return order === 'desc' ? bVal - aVal : aVal - bVal;
    });
    return deepClone(sorted);
}

function validateSeedModels() {
    const errors = [];
    const warnings = [];
    const ids = new Set();
    const names = new Set();

    for (const model of SEED_MODELS) {
        if (ids.has(model.id)) {
            errors.push(`Duplicate model ID: ${model.id}`);
        }
        ids.add(model.id);

        if (names.has(model.name)) {
            warnings.push(`Duplicate model name: ${model.name}`);
        }
        names.add(model.name);

        if (!model.name || model.name.length < 1 || model.name.length > 200) {
            errors.push(`Model ${model.id}: invalid name`);
        }

        if (!Object.values(PROVIDERS).includes(model.provider)) {
            errors.push(`Model ${model.id}: invalid provider ${model.provider}`);
        }

        if (!Object.values(FAMILIES).includes(model.family)) {
            errors.push(`Model ${model.id}: invalid family ${model.family}`);
        }

        if (!model.version || !VALIDATION.version.pattern.test(model.version)) {
            errors.push(`Model ${model.id}: invalid version ${model.version}`);
        }

        if (model.certified && model.status !== MODEL_STATUS.ACTIVE) {
            warnings.push(`Model ${model.id}: certified but not active`);
        }

        if (model.health !== undefined && (model.health < 0 || model.health > 100)) {
            errors.push(`Model ${model.id}: invalid health ${model.health}`);
        }

        if (model.priority !== undefined && (model.priority < 0 || model.priority > 100)) {
            errors.push(`Model ${model.id}: invalid priority ${model.priority}`);
        }

        if (model.weight !== undefined && (model.weight < 1 || model.weight > 100)) {
            errors.push(`Model ${model.id}: invalid weight ${model.weight}`);
        }

        if (model.contextWindow !== undefined && (model.contextWindow < 1 || model.contextWindow > 10000000)) {
            errors.push(`Model ${model.id}: invalid contextWindow ${model.contextWindow}`);
        }

        if (model.maxOutputTokens !== undefined && (model.maxOutputTokens < 1 || model.maxOutputTokens > 1000000)) {
            errors.push(`Model ${model.id}: invalid maxOutputTokens ${model.maxOutputTokens}`);
        }
    }

    const totalModels = SEED_MODELS.length;
    const valid = errors.length === 0;

    return {
        valid,
        totalModels,
        errors,
        warnings,
        uniqueIds: ids.size,
        uniqueNames: names.size,
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine'
    };
}

function verifySeedIntegrity() {
    const validation = validateSeedModels();
    const checksum = generateSeedChecksum();

    return {
        valid: validation.valid,
        validation,
        checksum,
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine'
    };
}

function generateSeedChecksum() {
    const data = deepClone(SEED_MODELS);
    return generateChecksum(JSON.stringify(data));
}

function exportSeedManifest() {
    const providers = listProviders();
    const families = listFamilies();
    const capabilities = listCapabilities();

    return {
        version: SEED_VERSION,
        generatedAt: new Date().toISOString(),
        checksum: generateSeedChecksum(),
        totalModels: countSeedModels(),
        certifiedModels: countCertifiedSeedModels(),
        providers,
        families,
        capabilities,
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine'
    };
}

function getSeedStatistics() {
    const total = countSeedModels();
    const certified = countCertifiedSeedModels();
    const providers = listProviders();
    const families = listFamilies();
    const capabilities = listCapabilities();

    const byProvider = {};
    for (const provider of providers) {
        const models = SEED_MODELS.filter(m => m.provider === provider);
        byProvider[provider] = {
            count: models.length,
            certified: models.filter(m => m.certified).length
        };
    }

    const byFamily = {};
    for (const family of families) {
        const models = SEED_MODELS.filter(m => m.family === family);
        byFamily[family] = {
            count: models.length,
            certified: models.filter(m => m.certified).length
        };
    }

    const healthValues = SEED_MODELS.map(m => m.health).filter(v => v !== undefined);
    const avgHealth = healthValues.length > 0 ? healthValues.reduce((s, v) => s + v, 0) / healthValues.length : 0;

    return {
        total,
        certified,
        certifiedRate: total > 0 ? (certified / total * 100) : 0,
        providers: providers.length,
        families: families.length,
        capabilities: capabilities.length,
        avgHealth,
        byProvider,
        byFamily,
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine'
    };
}

function getSeedSummary() {
    const stats = getSeedStatistics();
    const manifest = exportSeedManifest();

    return {
        summary: {
            totalModels: stats.total,
            certifiedModels: stats.certified,
            certifiedRate: stats.certifiedRate,
            providers: stats.providers,
            families: stats.families,
            capabilities: stats.capabilities,
            avgHealth: stats.avgHealth
        },
        manifest,
        timestamp: new Date().toISOString(),
        generatedBy: 'secretIntelligenceModelRegistryEngine'
    };
}

module.exports = {
    getSeedModels,
    getCertifiedSeedModels,
    getActiveSeedModels,
    getProviderSeedModels,
    getFamilySeedModels,
    getCapabilitySeedModels,
    getSeedModel,
    hasSeedModel,
    countSeedModels,
    countCertifiedSeedModels,
    countProviders,
    countFamilies,
    listProviders,
    listFamilies,
    listCapabilities,
    searchSeedModels,
    filterSeedModels,
    sortSeedModels,
    validateSeedModels,
    verifySeedIntegrity,
    generateSeedChecksum,
    exportSeedManifest,
    getSeedStatistics,
    getSeedSummary
};