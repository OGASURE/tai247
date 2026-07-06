'use strict';

const { registerFeature } = require('./registry');

const SEED_FEATURES = [
  {
    name: 'AI_ROUTER_V2', slug: 'ai-router-v2', title: 'AI Router V2',
    description: 'Advanced AI routing with multi-provider support',
    category: 'ai', rolloutStrategy: 'percentage',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    defaultState: true, currentState: true, rolloutPercentage: 50,
    priority: 100, killSwitch: false,
    tags: ['ai', 'routing'],
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    requiredCapabilities: ['routing']
  },
  {
    name: 'MULTI_PROVIDER_AI', slug: 'multi-provider-ai', title: 'Multi-Provider AI',
    description: 'Enable multiple AI providers with fallback support',
    category: 'ai', rolloutStrategy: 'country',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    defaultState: false, currentState: true, priority: 90, killSwitch: false,
    countryRules: ['NG', 'US', 'GB'],
    tags: ['ai', 'providers'],
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    requiredAgents: ['operations-agent'],
    requiredCapabilities: ['reasoning']
  },
  {
    name: 'WHATSAPP_BOOKINGS', slug: 'whatsapp-bookings', title: 'WhatsApp Bookings',
    description: 'Enable appointment booking via WhatsApp',
    category: 'business', rolloutStrategy: 'percentage',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    defaultState: false, currentState: false, rolloutPercentage: 25,
    priority: 80, killSwitch: false,
    tags: ['whatsapp', 'bookings'],
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    requiredTools: ['whatsapp-sender'],
    dependencies: ['AI_ROUTER_V2']
  },
  {
    name: 'VOICE_INPUT', slug: 'voice-input', title: 'Voice Input',
    description: 'Enable voice input for all TAI services',
    category: 'ai', rolloutStrategy: 'beta',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'experimental', certified: false,
    defaultState: false, currentState: false, priority: 70, killSwitch: false,
    tags: ['voice', 'input'],
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    requiredCapabilities: ['speech-recognition'],
    requiredModels: ['whisper']
  },
  {
    name: 'LEDGER_V2', slug: 'ledger-v2', title: 'Ledger V2',
    description: 'Enhanced ledger with multi-currency and bulk entry support',
    category: 'business', rolloutStrategy: 'partner',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    defaultState: true, currentState: true, priority: 95, killSwitch: false,
    partnerRules: ['enterprise', 'premium'],
    tags: ['ledger', 'finance'],
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    requiredTools: ['ledger'],
    requiredCapabilities: ['ledger']
  },
  {
    name: 'QR_ANALYTICS_V2', slug: 'qr-analytics-v2', title: 'QR Analytics V2',
    description: 'Advanced QR analytics with location and conversion tracking',
    category: 'analytics', rolloutStrategy: 'global',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    defaultState: true, currentState: true, priority: 85, killSwitch: false,
    tags: ['qr', 'analytics'],
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    requiredTools: ['qr-analytics-reader']
  },
  {
    name: 'CV_FACTORY', slug: 'cv-factory', title: 'CV Factory',
    description: 'Automated CV generation with multiple templates',
    category: 'automation', rolloutStrategy: 'percentage',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    defaultState: true, currentState: true, rolloutPercentage: 100,
    priority: 90, killSwitch: false,
    tags: ['cv', 'automation'],
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    requiredTools: ['cv-builder'],
    requiredCapabilities: ['cv-generation']
  },
  {
    name: 'BUSINESS_FACTORY', slug: 'business-factory', title: 'Business Factory',
    description: 'Automated business generation from ideas',
    category: 'automation', rolloutStrategy: 'beta',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'experimental', certified: false,
    defaultState: false, currentState: false, priority: 60, killSwitch: false,
    tags: ['business', 'automation'],
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    requiredAgents: ['business-factory-agent'],
    requiredCapabilities: ['business-factory']
  },
  {
    name: 'PARTNER_PORTAL', slug: 'partner-portal', title: 'Partner Portal',
    description: 'Enable partner self-service portal and white-label support',
    category: 'partner', rolloutStrategy: 'tenant',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    defaultState: false, currentState: false, priority: 75, killSwitch: false,
    tenantRules: ['partner-001', 'partner-002'],
    tags: ['partner', 'portal'],
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    requiredCapabilities: ['partner-os']
  },
  {
    name: 'WHITE_LABEL', slug: 'white-label', title: 'White Label',
    description: 'Enable white-label branding for all TAI services',
    category: 'partner', rolloutStrategy: 'partner',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    defaultState: false, currentState: false, priority: 80, killSwitch: false,
    partnerRules: ['whitelabel', 'reseller'],
    tags: ['branding', 'white-label'],
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true
  },
  {
    name: 'DISTRIBUTED_EXECUTION', slug: 'distributed-execution', title: 'Distributed Execution',
    description: 'Enable distributed workflow execution across multiple workers',
    category: 'core', rolloutStrategy: 'percentage',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    defaultState: false, currentState: false, rolloutPercentage: 10,
    priority: 95, killSwitch: true,
    tags: ['execution', 'distributed'],
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    requiredCapabilities: ['workflow-orchestration']
  },
  {
    name: 'MODEL_ROUTING', slug: 'model-routing', title: 'Model Routing',
    description: 'Route requests to optimal AI models based on cost and performance',
    category: 'ai', rolloutStrategy: 'global',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    defaultState: true, currentState: true, priority: 85, killSwitch: false,
    tags: ['models', 'routing'],
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    requiredModels: ['deepseek', 'groq', 'gemini']
  },
  {
    name: 'FEATURE_KILL_SWITCH', slug: 'feature-kill-switch', title: 'Feature Kill Switch',
    description: 'Emergency kill switch for all features',
    category: 'core', rolloutStrategy: 'emergency',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'certified', certified: true, certifiedBy: 'tai-os',
    defaultState: false, currentState: false, priority: 100, killSwitch: true,
    tags: ['emergency', 'safety'],
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true
  },
  {
    name: 'BETA_IMAGE_GENERATION', slug: 'beta-image-generation', title: 'Beta Image Generation',
    description: 'Experimental image generation using AI',
    category: 'experimental', rolloutStrategy: 'beta',
    status: 'active', runtimeStatus: 'enabled',
    certificationLevel: 'experimental', certified: false,
    defaultState: false, currentState: false, priority: 40, killSwitch: false,
    tags: ['image', 'experimental'],
    providerNeutral: true, identityFirst: true, eventDriven: true,
    channelAgnostic: true, partnerReady: true, whiteLabelReady: true,
    observable: true, explainable: true, evolvable: true,
    requiredCapabilities: ['image-generation'],
    requiredModels: ['flux']
  }
];

function seedFeatures(actor = 'seed_initializer') {
  const results = [];
  for (const seed of SEED_FEATURES) {
    try { results.push({ seed: seed.name, success: true, result: registerFeature(seed, actor) }); }
    catch (err) { results.push({ seed: seed.name, success: false, error: err.message }); }
  }
  return results;
}

module.exports = { SEED_FEATURES, seedFeatures };
