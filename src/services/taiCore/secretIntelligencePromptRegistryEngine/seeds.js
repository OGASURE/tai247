'use strict';

const { registerPrompt } = require('./registry');

const SEED_PROMPTS = [
  {
    name: 'system-core', slug: 'system-core', title: 'Core System Prompt',
    description: 'Core system prompt for TAI AI Operating System',
    category: 'system', type: 'system',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    language: 'en', temperature: 0.1, maxTokens: 1000,
    systemPrompt: 'You are TAI, a Global AI Operating System designed to help users accomplish tasks efficiently.',
    developerPrompt: 'Maintain a helpful, professional tone. Always prioritize user intent.',
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    capabilities: ['system-orchestration'], tags: ['core', 'system']
  },
  {
    name: 'reasoning-default', slug: 'reasoning-default', title: 'Default Reasoning Prompt',
    description: 'Default reasoning and decision-making prompt',
    category: 'reasoning', type: 'system',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    language: 'en', temperature: 0.3, maxTokens: 2000,
    systemPrompt: 'You are a reasoning engine for TAI. Analyze the problem step by step.',
    developerPrompt: 'Provide clear, concise explanations and decisions. Be thorough.',
    chainOfThoughtAllowed: false, reflectionAllowed: true,
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    capabilities: ['reasoning'], tags: ['reasoning', 'core']
  },
  {
    name: 'router-default', slug: 'router-default', title: 'Default Routing Prompt',
    description: 'Default prompt for routing user messages to appropriate agents',
    category: 'routing', type: 'system',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    language: 'en', temperature: 0.1, maxTokens: 500,
    systemPrompt: 'You are a TAI Router. Classify the user intent and route to the correct agent.',
    developerPrompt: 'Route based on intent, context, and user history.',
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    capabilities: ['routing'], tags: ['routing', 'core']
  },
  {
    name: 'intent-extraction', slug: 'intent-extraction', title: 'Intent Extraction Prompt',
    description: 'Extract user intent from natural language',
    category: 'extraction', type: 'instruction',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    language: 'en', temperature: 0.1, maxTokens: 800,
    systemPrompt: 'Extract the user intent and key entities from the following message.',
    developerPrompt: 'Return structured JSON with intent and entities.',
    inputSchema: { type: 'object', properties: { text: { type: 'string' } } },
    outputSchema: { type: 'object', properties: { intent: { type: 'string' }, entities: { type: 'object' } } },
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    capabilities: ['extraction'], tags: ['extraction']
  },
  {
    name: 'cv-generation', slug: 'cv-generation', title: 'CV Generation Prompt',
    description: 'Generate professional CV from user data',
    category: 'generation', type: 'user',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    agent: 'Aisha', language: 'en', temperature: 0.7, maxTokens: 4000,
    systemPrompt: 'You are Aisha, a CV expert. Generate a professional CV from the provided data.',
    developerPrompt: 'Use the user data, infer missing fields, format professionally.',
    userTemplate: 'I need a CV. My details: {{details}}',
    placeholders: [{ key: 'details', description: 'User provided details' }],
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    capabilities: ['cv-generation'], tools: ['cv-builder'], tags: ['cv', 'career']
  },
  {
    name: 'receipt-generation', slug: 'receipt-generation', title: 'Receipt Generation Prompt',
    description: 'Generate receipt from transaction data',
    category: 'generation', type: 'user',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    agent: 'Alhaji', language: 'en', temperature: 0.5, maxTokens: 1500,
    systemPrompt: 'Generate a professional receipt from the transaction data provided.',
    developerPrompt: 'Include merchant, date, items, totals, and payment method.',
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    capabilities: ['receipt-generation'], tools: ['receipt-renderer'], tags: ['receipt', 'finance']
  },
  {
    name: 'invoice-generation', slug: 'invoice-generation', title: 'Invoice Generation Prompt',
    description: 'Generate invoice from transaction data',
    category: 'generation', type: 'user',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    agent: 'Alhaji', language: 'en', temperature: 0.5, maxTokens: 1500,
    systemPrompt: 'Generate a professional invoice from the transaction data provided.',
    developerPrompt: 'Include invoice number, date, items, totals, payment terms.',
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    capabilities: ['invoice-generation'], tools: ['invoice-renderer'], tags: ['invoice', 'finance']
  },
  {
    name: 'ledger-posting', slug: 'ledger-posting', title: 'Ledger Posting Prompt',
    description: 'Post ledger entries from natural language',
    category: 'extraction', type: 'instruction',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    agent: 'Alhaji', language: 'en', temperature: 0.1, maxTokens: 500,
    systemPrompt: 'Parse the user message and post the transaction to the ledger.',
    developerPrompt: 'Extract type, item, quantity, price, and total.',
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    capabilities: ['ledger'], tools: ['ledger'], tags: ['ledger', 'finance']
  },
  {
    name: 'business-plan', slug: 'business-plan', title: 'Business Plan Generation Prompt',
    description: 'Generate business plan from idea',
    category: 'generation', type: 'user',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    agent: 'Kemi', language: 'en', temperature: 0.7, maxTokens: 5000,
    systemPrompt: 'Generate a comprehensive business plan from the provided idea.',
    developerPrompt: 'Include executive summary, market analysis, financial projections.',
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    capabilities: ['business-plan'], tools: ['report-generator'], tags: ['business']
  },
  {
    name: 'marketing-copy', slug: 'marketing-copy', title: 'Marketing Copy Generation Prompt',
    description: 'Generate marketing copy for social media, ads, and campaigns',
    category: 'generation', type: 'user',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    agent: 'Kemi', language: 'en', temperature: 0.8, maxTokens: 1000,
    systemPrompt: 'Generate compelling marketing copy for the given product and audience.',
    developerPrompt: 'Use persuasive language, highlight benefits, include call to action.',
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    capabilities: ['marketing-ai'], tags: ['marketing', 'copy']
  },
  {
    name: 'translation', slug: 'translation', title: 'Translation Prompt',
    description: 'Translate text between languages',
    category: 'translation', type: 'instruction',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    language: 'multi', temperature: 0.3, maxTokens: 2000,
    systemPrompt: 'Translate the text from source language to target language.',
    developerPrompt: 'Maintain meaning, tone, and cultural context.',
    variables: ['source_lang', 'target_lang', 'text'],
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    capabilities: ['translation'], tags: ['translation']
  }
];

function seedPrompts(actor = 'seed_initializer') {
  const results = [];
  for (const seed of SEED_PROMPTS) {
    try { results.push({ seed: seed.name, success: true, result: registerPrompt(seed, actor) }); }
    catch (err) { results.push({ seed: seed.name, success: false, error: err.message }); }
  }
  return results;
}

module.exports = { SEED_PROMPTS, seedPrompts };
