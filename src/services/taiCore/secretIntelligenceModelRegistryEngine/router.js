/**
 * Secret Intelligence Model Registry Engine - Router
 * W32 - Intelligent model routing and provider selection layer
 * @module secretIntelligenceModelRegistryEngine/router
 */

const { generateChecksum, deepClone } = require('./helpers');
const { ROUTER_QUERY, REGISTRY_CONFIG } = require('./constants');
const model = require('./model');
const certification = require('./certification');
const discovery = require('./discovery');
const health = require('./health');
const audit = require('./audit');

function now() {
  return Date.now();
}

// Router cache
let routerCache = new Map();
let cacheStats = {
  hits: 0,
  misses: 0,
  totalQueries: 0
};
const CACHE_TTL = (REGISTRY_CONFIG && REGISTRY_CONFIG.routerCacheTTL) || 60000;

// Statistics
let routerStats = {
  totalRoutes: 0,
  queryTypeDistribution: {},
  providerDistribution: {},
  averageScore: 0,
  totalScore: 0,
  lastReset: now()
};

/**
 * Get from cache
 * @param {string} key - Cache key
 * @returns {any|null} Cached value or null
 */
function getFromCache(key) {
  const cached = routerCache.get(key);
  if (!cached) {
    cacheStats.misses++;
    return null;
  }

  if (now() - cached.timestamp > CACHE_TTL) {
    routerCache.delete(key);
    cacheStats.misses++;
    return null;
  }

  cacheStats.hits++;
  cacheStats.totalQueries++;
  return deepClone(cached.value);
}

/**
 * Set cache
 * @param {string} key - Cache key
 * @param {any} value - Value to cache
 */
function setCache(key, value) {
  routerCache.set(key, {
    value: deepClone(value),
    timestamp: now()
  });
  cacheStats.totalQueries++;
}

/**
 * Score a candidate model
 * @param {Object} modelObj - Model object
 * @param {Object} criteria - Scoring criteria
 * @param {Object} options - Scoring options
 * @returns {Object} Score result
 */
function scoreCandidateModel(modelObj, criteria = {}, options = {}) {
  let score = 50;
  const reasons = [];
  const penalties = [];

  const getProp = (obj, path, defaultValue) => {
    return path.split('.').reduce((acc, key) => {
      return acc && acc[key] !== undefined ? acc[key] : defaultValue;
    }, obj);
  };

  if (modelObj.certified) {
    score += 20;
    reasons.push('certified (+20)');
  } else if (options.certified !== false) {
    penalties.push('not certified (-10)');
    score -= 10;
  }

  if (modelObj.status === 'available' || modelObj.status === 'online') {
    score += 15;
    reasons.push('online (+15)');
  } else if (modelObj.status === 'maintenance') {
    penalties.push('maintenance (-10)');
    score -= 10;
  } else if (modelObj.status === 'unavailable' && !options.allowOffline) {
    penalties.push('unavailable (-20)');
    score -= 20;
  }

  const healthScore = getProp(modelObj, 'health.lastCheck.score', 0);
  if (healthScore >= 90) {
    score += 10;
    reasons.push('excellent health (+10)');
  } else if (healthScore >= 70) {
    score += 5;
    reasons.push('good health (+5)');
  } else if (healthScore < 50 && healthScore > 0) {
    penalties.push('poor health (-10)');
    score -= 10;
  }

  if (criteria.provider && modelObj.provider === criteria.provider) {
    score += 10;
    reasons.push('matching provider (+10)');
  }

  if (criteria.family && modelObj.family === criteria.family) {
    score += 8;
    reasons.push('matching family (+8)');
  }

  if (criteria.capability && modelObj.capabilities && modelObj.capabilities.includes(criteria.capability)) {
    score += 12;
    reasons.push('matching capability (+12)');
  }

  if (criteria.modality) {
    const modalities = Array.isArray(criteria.modality) ? criteria.modality : [criteria.modality];
    const modelModalities = getProp(modelObj, 'modalities', []);
    const matchCount = modalities.filter(m => modelModalities.includes(m)).length;
    if (matchCount > 0) {
      score += matchCount * 5;
      reasons.push(`modality match (${matchCount}x +5)`);
    } else {
      penalties.push('no modality match (-5)');
      score -= 5;
    }
  }

  if (criteria.multimodal && getProp(modelObj, 'multimodal', false)) {
    score += 15;
    reasons.push('multimodal (+15)');
  }

  if (criteria.reasoning && getProp(modelObj, 'capabilities', []).includes('reasoning')) {
    score += 15;
    reasons.push('reasoning capability (+15)');
  }

  const costTier = getProp(modelObj, 'pricing.costTier', 3);
  if (criteria.costProfile === 'low' || criteria.costProfile === 'free') {
    if (costTier <= 1) {
      score += 10;
      reasons.push('low cost (+10)');
    } else if (costTier >= 4) {
      penalties.push('high cost (-15)');
      score -= 15;
    } else {
      penalties.push('medium cost (-5)');
      score -= 5;
    }
  }

  if (criteria.maxCostTier !== undefined && costTier > criteria.maxCostTier) {
    penalties.push(`cost tier ${costTier} exceeds max ${criteria.maxCostTier} (-20)`);
    score -= 20;
  }

  if (criteria.minHealth !== undefined && healthScore < criteria.minHealth) {
    penalties.push(`health ${healthScore} below min ${criteria.minHealth} (-20)`);
    score -= 20;
  }

  const priority = getProp(modelObj, 'priority', 0);
  if (priority > 0) {
    score += priority * 2;
    reasons.push(`priority ${priority} (+${priority * 2})`);
  }

  const latencyMs = getProp(modelObj, 'performance.latencyMs', Infinity);
  if (criteria.lowLatency && latencyMs < 1000) {
    score += 10;
    reasons.push('low latency (+10)');
  } else if (criteria.lowLatency && latencyMs < 5000) {
    score += 5;
    reasons.push('medium latency (+5)');
  }

  if (options.excludeProviders && options.excludeProviders.includes(modelObj.provider)) {
    penalties.push('provider excluded (-999)');
    score -= 999;
  }

  if (options.excludeModels && options.excludeModels.includes(modelObj.id)) {
    penalties.push('model excluded (-999)');
    score -= 999;
  }

  if (modelObj.state === 'archived') {
    penalties.push('archived (-30)');
    score -= 30;
  } else if (modelObj.state === 'deprecated') {
    penalties.push('deprecated (-20)');
    score -= 20;
  } else if (modelObj.state === 'inactive' && !options.allowInactive) {
    penalties.push('inactive (-25)');
    score -= 25;
  }

  score = Math.max(0, Math.min(100, score));

  return {
    score: Math.round(score),
    reasons: reasons.length > 0 ? reasons : ['no specific bonuses'],
    penalties: penalties.length > 0 ? penalties : ['no penalties']
  };
}

/**
 * Rank route candidates
 * @param {Array} candidates - Candidate models
 * @param {Object} criteria - Ranking criteria
 * @param {Object} options - Ranking options
 * @returns {Array} Ranked candidates with scores
 */
function rankRouteCandidates(candidates, criteria = {}, options = {}) {
  const scored = candidates.map(modelObj => {
    const scoreResult = scoreCandidateModel(modelObj, criteria, options);
    return {
      model: deepClone(modelObj),
      score: scoreResult.score,
      reasons: scoreResult.reasons,
      penalties: scoreResult.penalties
    };
  });

  scored.sort((a, b) => b.score - a.score);

  if (options.limit) {
    return scored.slice(0, options.limit);
  }

  return scored;
}

/**
 * Score a route
 * @param {Object} route - Route object
 * @returns {Object} Score result
 */
function scoreRoute(route) {
  if (!route || !route.model) {
    return { score: 0, reasons: ['no model selected'], penalties: ['invalid route'] };
  }

  const criteria = route.criteria || {};
  const options = route.options || {};

  const scoreResult = scoreCandidateModel(route.model, criteria, options);

  if (route.fallbacks && route.fallbacks.length > 0) {
    scoreResult.score = Math.min(100, scoreResult.score + 5);
    scoreResult.reasons.push('fallbacks available (+5)');
  }

  return scoreResult;
}

/**
 * Validate a route
 * @param {Object} route - Route to validate
 * @returns {Object} Validation result
 */
function validateRoute(route) {
  const errors = [];
  const warnings = [];

  if (!route) {
    errors.push('Route is null or undefined');
    return { valid: false, errors, warnings };
  }

  if (!route.model) {
    errors.push('Route has no model');
  } else {
    if (!route.model.id) {
      errors.push('Route model has no id');
    }
    if (route.model.state === 'archived') {
      warnings.push('Route model is archived');
    }
    if (route.model.state === 'deprecated') {
      warnings.push('Route model is deprecated');
    }
  }

  if (route.score === undefined || route.score === null) {
    warnings.push('Route has no score');
  } else if (route.score < 0 || route.score > 100) {
    errors.push(`Route score ${route.score} is out of range (0-100)`);
  }

  if (route.fallbacks) {
    if (!Array.isArray(route.fallbacks)) {
      errors.push('Route fallbacks is not an array');
    } else {
      route.fallbacks.forEach((fb, index) => {
        if (!fb.id) {
          errors.push(`Fallback ${index} has no id`);
        }
      });
    }
  }

  if (route.criteria && typeof route.criteria !== 'object') {
    errors.push('Route criteria is not an object');
  }

  if (route.status && !['pending', 'active', 'completed', 'failed'].includes(route.status)) {
    warnings.push(`Route has unknown status: ${route.status}`);
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings
  };
}

/**
 * Validate an execution plan
 * @param {Object} plan - Execution plan to validate
 * @returns {Object} Validation result
 */
function validateExecutionPlan(plan) {
  const errors = [];
  const warnings = [];

  if (!plan) {
    errors.push('Plan is null or undefined');
    return { valid: false, errors, warnings };
  }

  if (!plan.primary) {
    errors.push('Plan has no primary model');
  } else {
    if (!plan.primary.id) {
      errors.push('Plan primary model has no id');
    }
  }

  if (!plan.fallbacks) {
    warnings.push('Plan has no fallbacks');
  } else if (!Array.isArray(plan.fallbacks)) {
    errors.push('Plan fallbacks is not an array');
  } else {
    const ids = new Set([plan.primary.id]);
    plan.fallbacks.forEach((fb, index) => {
      if (!fb.id) {
        errors.push(`Fallback ${index} has no id`);
      } else if (ids.has(fb.id)) {
        errors.push(`Fallback ${index} has duplicate id: ${fb.id}`);
      } else {
        ids.add(fb.id);
      }
    });
  }

  if (plan.dependencies) {
    if (!Array.isArray(plan.dependencies)) {
      errors.push('Plan dependencies is not an array');
    } else {
      const visited = new Set();
      const recursionStack = new Set();

      function checkCircular(node, path) {
        if (recursionStack.has(node)) {
          errors.push(`Circular dependency detected: ${path.join(' -> ')} -> ${node}`);
          return;
        }
        if (visited.has(node)) return;

        visited.add(node);
        recursionStack.add(node);

        const dep = plan.dependencies.find(d => d.id === node);
        if (dep && dep.dependsOn) {
          dep.dependsOn.forEach(depId => {
            checkCircular(depId, [...path, node]);
          });
        }

        recursionStack.delete(node);
      }

      plan.dependencies.forEach(dep => {
        checkCircular(dep.id, []);
      });
    }
  }

  if (!plan.healthChecks) {
    warnings.push('Plan has no health checks');
  } else if (!Array.isArray(plan.healthChecks)) {
    errors.push('Plan healthChecks is not an array');
  }

  if (plan.routeScore === undefined || plan.routeScore === null) {
    warnings.push('Plan has no route score');
  }

  if (!plan.explanation) {
    warnings.push('Plan has no explanation');
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings
  };
}

/**
 * Get route alternatives
 * @param {Object} route - Route to find alternatives for
 * @param {Object} options - Options
 * @returns {Promise<Array>} Alternative models
 */
async function getRouteAlternatives(route, options = {}) {
  if (!route || !route.model) {
    return [];
  }

  const criteria = route.criteria || {};
  const limit = options.limit || 5;

  let alternatives = [];
  try {
    const discovered = await discovery.discoverSimilar(route.model.id, { limit: limit + 5 });
    alternatives = discovered.map(d => d.model);
  } catch (e) {
    try {
      const capability = route.model.capabilities && route.model.capabilities[0];
      if (capability) {
        const found = await model.findByCapability(capability, { limit: limit + 5 });
        alternatives = found.filter(m => m.id !== route.model.id);
      }
    } catch (e2) {
      alternatives = [];
    }
  }

  alternatives = alternatives.filter(m => m.id !== route.model.id);
  
  if (options.excludeProviders) {
    alternatives = alternatives.filter(m => !options.excludeProviders.includes(m.provider));
  }
  if (options.excludeModels) {
    alternatives = alternatives.filter(m => !options.excludeModels.includes(m.id));
  }

  const ranked = rankRouteCandidates(alternatives, criteria, options);
  return ranked.slice(0, limit).map(r => r.model);
}

/**
 * Get route fallbacks
 * @param {Object} route - Route to find fallbacks for
 * @param {Object} options - Options
 * @returns {Promise<Array>} Fallback models
 */
async function getRouteFallbacks(route, options = {}) {
  if (!route || !route.model) {
    return [];
  }

  const criteria = route.criteria || {};
  const limit = options.limit || 3;

  let fallbacks = await getRouteAlternatives(route, { ...options, limit: limit + 10 });

  const originalProvider = route.model.provider;
  fallbacks = fallbacks.filter(m => m.provider !== originalProvider);

  if (fallbacks.length < limit) {
    const moreFallbacks = await getRouteAlternatives(route, { 
      ...options, 
      limit: limit - fallbacks.length + 10
    });
    const additional = moreFallbacks.filter(m => 
      m.provider === originalProvider && 
      !fallbacks.some(f => f.id === m.id)
    );
    fallbacks = [...fallbacks, ...additional];
  }

  return fallbacks.slice(0, limit);
}

/**
 * Explain route decision
 * @param {Object} route - Route to explain
 * @param {Array} candidates - Candidate models considered
 * @param {Object} criteria - Criteria used
 * @returns {Object} Explanation
 */
function explainRouteDecision(route, candidates, criteria = {}) {
  const explanation = {
    decision: {},
    reasoning: [],
    alternatives: [],
    criteria: deepClone(criteria)
  };

  if (!route || !route.model) {
    explanation.reasoning.push('No route or model provided');
    return explanation;
  }

  explanation.decision = {
    modelId: route.model.id,
    modelName: route.model.name || route.model.id,
    provider: route.model.provider,
    score: route.score || 0
  };

  if (route.scoreReason) {
    explanation.reasoning.push(route.scoreReason);
  } else {
    const reasons = [];
    if (route.model.certified) {
      reasons.push('Model is certified');
    }
    if (route.model.status === 'available' || route.model.status === 'online') {
      reasons.push('Model is online/available');
    }
    if (criteria.capability && route.model.capabilities && route.model.capabilities.includes(criteria.capability)) {
      reasons.push(`Model supports required capability: ${criteria.capability}`);
    }
    if (route.fallbacks && route.fallbacks.length > 0) {
      reasons.push(`Has ${route.fallbacks.length} fallback(s) available`);
    }
    if (reasons.length === 0) {
      reasons.push('No specific decision factors recorded');
    }
    explanation.reasoning = reasons;
  }

  if (candidates && candidates.length > 0) {
    const topAlternatives = candidates
      .filter(c => c.id !== route.model.id)
      .slice(0, 5)
      .map(c => ({
        id: c.id,
        name: c.name || c.id,
        provider: c.provider,
        score: c.score || 0
      }));
    explanation.alternatives = topAlternatives;
  }

  return explanation;
}

/**
 * Get best cost-performance model
 * @param {Object} options - Query options
 * @returns {Promise<Object>} Route result
 */
async function bestCostPerformance(options = {}) {
  const cacheKey = generateChecksum(JSON.stringify({ fn: 'bestCostPerformance', options }));
  const cached = getFromCache(cacheKey);
  if (cached && !options.forceRefresh) {
    return deepClone(cached);
  }

  const criteria = {
    costProfile: 'balanced',
    certified: options.certified !== false,
    modality: options.modality || ['text'],
    ...options
  };

  let candidates = [];
  try {
    candidates = await discovery.discoverAvailable({ limit: options.limit || 30 });
  } catch (e) {
    candidates = await model.listModels({ limit: options.limit || 30 });
  }

  const ranked = rankRouteCandidates(candidates, criteria, options);
  const primary = ranked.length > 0 ? ranked[0].model : null;

  const result = {
    primary: primary ? deepClone(primary) : null,
    fallbacks: ranked.slice(1, 4).map(r => deepClone(r.model)),
    score: primary ? ranked[0].score : 0,
    scoreReason: primary ? ranked[0].reasons.join(', ') : 'No suitable model found',
    criteria: deepClone(criteria),
    alternatives: ranked.slice(1, 6).map(r => ({
      model: deepClone(r.model),
      score: r.score,
      reasons: r.reasons
    })),
    timestamp: now()
  };

  routerStats.totalRoutes++;
  routerStats.queryTypeDistribution.bestCostPerformance = (routerStats.queryTypeDistribution.bestCostPerformance || 0) + 1;
  if (primary && primary.provider) {
    routerStats.providerDistribution[primary.provider] = (routerStats.providerDistribution[primary.provider] || 0) + 1;
  }
  routerStats.totalScore += result.score || 0;
  routerStats.averageScore = routerStats.totalScore / routerStats.totalRoutes;

  try {
    audit.auditLog({
      action: 'router_decision',
      entity: 'router',
      entityId: primary ? primary.id : 'unknown',
      actor: 'system',
      severity: 'info',
      status: 'success',
      metadata: {
        type: 'bestCostPerformance',
        modelId: primary ? primary.id : null,
        score: result.score,
        candidates: ranked.length,
        options: deepClone(options)
      }
    });
  } catch (e) {}

  setCache(cacheKey, result);
  return deepClone(result);
}

/**
 * Route a task
 * @param {string} task - Task description
 * @param {Object} options - Routing options
 * @returns {Promise<Object>} Route result
 */
async function routeTask(task, options = {}) {
  const cacheKey = generateChecksum(JSON.stringify({ fn: 'routeTask', task, options }));
  const cached = getFromCache(cacheKey);
  if (cached && !options.forceRefresh) {
    return deepClone(cached);
  }

  const criteria = {
    task: task,
    certified: options.certified !== false,
    modality: options.modality || ['text'],
    ...options
  };

  let candidates = [];
  try {
    candidates = await discovery.discoverBestForTask(task, { ...options, limit: options.limit || 30 });
  } catch (e) {
    try {
      candidates = await discovery.discoverAvailable({ limit: options.limit || 30 });
    } catch (e2) {
      candidates = await model.listModels({ limit: options.limit || 30 });
    }
  }

  const ranked = rankRouteCandidates(candidates, criteria, options);
  const primary = ranked.length > 0 ? ranked[0].model : null;

  const result = {
    primary: primary ? deepClone(primary) : null,
    fallbacks: ranked.slice(1, 4).map(r => deepClone(r.model)),
    score: primary ? ranked[0].score : 0,
    scoreReason: primary ? ranked[0].reasons.join(', ') : 'No suitable model found',
    criteria: deepClone(criteria),
    alternatives: ranked.slice(1, 6).map(r => ({
      model: deepClone(r.model),
      score: r.score,
      reasons: r.reasons
    })),
    task: task,
    timestamp: now()
  };

  routerStats.totalRoutes++;
  routerStats.queryTypeDistribution.routeTask = (routerStats.queryTypeDistribution.routeTask || 0) + 1;
  if (primary && primary.provider) {
    routerStats.providerDistribution[primary.provider] = (routerStats.providerDistribution[primary.provider] || 0) + 1;
  }
  routerStats.totalScore += result.score || 0;
  routerStats.averageScore = routerStats.totalScore / routerStats.totalRoutes;

  try {
    audit.auditLog({
      action: 'router_decision',
      entity: 'router',
      entityId: primary ? primary.id : 'unknown',
      actor: 'system',
      severity: 'info',
      status: 'success',
      metadata: {
        type: 'routeTask',
        task: task,
        modelId: primary ? primary.id : null,
        score: result.score,
        candidates: ranked.length,
        options: deepClone(options)
      }
    });
  } catch (e) {}

  setCache(cacheKey, result);
  return deepClone(result);
}

/**
 * Route by capability
 * @param {string} capability - Capability to route by
 * @param {Object} options - Routing options
 * @returns {Promise<Object>} Route result
 */
async function routeByCapability(capability, options = {}) {
  const cacheKey = generateChecksum(JSON.stringify({ fn: 'routeByCapability', capability, options }));
  const cached = getFromCache(cacheKey);
  if (cached && !options.forceRefresh) {
    return deepClone(cached);
  }

  const criteria = {
    capability: capability,
    certified: options.certified !== false,
    modality: options.modality || ['text'],
    ...options
  };

  let candidates = [];
  try {
    candidates = await discovery.discoverByCapability(capability, { ...options, limit: options.limit || 30 });
  } catch (e) {
    try {
      candidates = await model.findByCapability(capability, { limit: options.limit || 30 });
    } catch (e2) {
      candidates = [];
    }
  }

  const ranked = rankRouteCandidates(candidates, criteria, options);
  const primary = ranked.length > 0 ? ranked[0].model : null;

  const result = {
    primary: primary ? deepClone(primary) : null,
    fallbacks: ranked.slice(1, 4).map(r => deepClone(r.model)),
    score: primary ? ranked[0].score : 0,
    scoreReason: primary ? ranked[0].reasons.join(', ') : 'No suitable model found',
    criteria: deepClone(criteria),
    alternatives: ranked.slice(1, 6).map(r => ({
      model: deepClone(r.model),
      score: r.score,
      reasons: r.reasons
    })),
    capability: capability,
    timestamp: now()
  };

  routerStats.totalRoutes++;
  routerStats.queryTypeDistribution.routeByCapability = (routerStats.queryTypeDistribution.routeByCapability || 0) + 1;
  if (primary && primary.provider) {
    routerStats.providerDistribution[primary.provider] = (routerStats.providerDistribution[primary.provider] || 0) + 1;
  }
  routerStats.totalScore += result.score || 0;
  routerStats.averageScore = routerStats.totalScore / routerStats.totalRoutes;

  try {
    audit.auditLog({
      action: 'router_decision',
      entity: 'router',
      entityId: primary ? primary.id : 'unknown',
      actor: 'system',
      severity: 'info',
      status: 'success',
      metadata: {
        type: 'routeByCapability',
        capability: capability,
        modelId: primary ? primary.id : null,
        score: result.score,
        candidates: ranked.length,
        options: deepClone(options)
      }
    });
  } catch (e) {}

  setCache(cacheKey, result);
  return deepClone(result);
}

/**
 * Route by provider
 * @param {string} provider - Provider to route by
 * @param {Object} options - Routing options
 * @returns {Promise<Object>} Route result
 */
async function routeByProvider(provider, options = {}) {
  const cacheKey = generateChecksum(JSON.stringify({ fn: 'routeByProvider', provider, options }));
  const cached = getFromCache(cacheKey);
  if (cached && !options.forceRefresh) {
    return deepClone(cached);
  }

  const criteria = {
    provider: provider,
    certified: options.certified !== false,
    modality: options.modality || ['text'],
    ...options
  };

  let candidates = [];
  try {
    candidates = await discovery.discoverByProvider(provider, { ...options, limit: options.limit || 30 });
  } catch (e) {
    try {
      candidates = await model.findByProvider(provider, { limit: options.limit || 30 });
    } catch (e2) {
      candidates = [];
    }
  }

  const ranked = rankRouteCandidates(candidates, criteria, options);
  const primary = ranked.length > 0 ? ranked[0].model : null;

  const result = {
    primary: primary ? deepClone(primary) : null,
    fallbacks: ranked.slice(1, 4).map(r => deepClone(r.model)),
    score: primary ? ranked[0].score : 0,
    scoreReason: primary ? ranked[0].reasons.join(', ') : 'No suitable model found',
    criteria: deepClone(criteria),
    alternatives: ranked.slice(1, 6).map(r => ({
      model: deepClone(r.model),
      score: r.score,
      reasons: r.reasons
    })),
    provider: provider,
    timestamp: now()
  };

  routerStats.totalRoutes++;
  routerStats.queryTypeDistribution.routeByProvider = (routerStats.queryTypeDistribution.routeByProvider || 0) + 1;
  if (primary && primary.provider) {
    routerStats.providerDistribution[primary.provider] = (routerStats.providerDistribution[primary.provider] || 0) + 1;
  }
  routerStats.totalScore += result.score || 0;
  routerStats.averageScore = routerStats.totalScore / routerStats.totalRoutes;

  try {
    audit.auditLog({
      action: 'router_decision',
      entity: 'router',
      entityId: primary ? primary.id : 'unknown',
      actor: 'system',
      severity: 'info',
      status: 'success',
      metadata: {
        type: 'routeByProvider',
        provider: provider,
        modelId: primary ? primary.id : null,
        score: result.score,
        candidates: ranked.length,
        options: deepClone(options)
      }
    });
  } catch (e) {}

  setCache(cacheKey, result);
  return deepClone(result);
}

/**
 * Route by family
 * @param {string} family - Family to route by
 * @param {Object} options - Routing options
 * @returns {Promise<Object>} Route result
 */
async function routeByFamily(family, options = {}) {
  const cacheKey = generateChecksum(JSON.stringify({ fn: 'routeByFamily', family, options }));
  const cached = getFromCache(cacheKey);
  if (cached && !options.forceRefresh) {
    return deepClone(cached);
  }

  const criteria = {
    family: family,
    certified: options.certified !== false,
    modality: options.modality || ['text'],
    ...options
  };

  let candidates = [];
  try {
    candidates = await discovery.discoverByFamily(family, { ...options, limit: options.limit || 30 });
  } catch (e) {
    try {
      candidates = await model.findByFamily(family, { limit: options.limit || 30 });
    } catch (e2) {
      candidates = [];
    }
  }

  const ranked = rankRouteCandidates(candidates, criteria, options);
  const primary = ranked.length > 0 ? ranked[0].model : null;

  const result = {
    primary: primary ? deepClone(primary) : null,
    fallbacks: ranked.slice(1, 4).map(r => deepClone(r.model)),
    score: primary ? ranked[0].score : 0,
    scoreReason: primary ? ranked[0].reasons.join(', ') : 'No suitable model found',
    criteria: deepClone(criteria),
    alternatives: ranked.slice(1, 6).map(r => ({
      model: deepClone(r.model),
      score: r.score,
      reasons: r.reasons
    })),
    family: family,
    timestamp: now()
  };

  routerStats.totalRoutes++;
  routerStats.queryTypeDistribution.routeByFamily = (routerStats.queryTypeDistribution.routeByFamily || 0) + 1;
  if (primary && primary.provider) {
    routerStats.providerDistribution[primary.provider] = (routerStats.providerDistribution[primary.provider] || 0) + 1;
  }
  routerStats.totalScore += result.score || 0;
  routerStats.averageScore = routerStats.totalScore / routerStats.totalRoutes;

  try {
    audit.auditLog({
      action: 'router_decision',
      entity: 'router',
      entityId: primary ? primary.id : 'unknown',
      actor: 'system',
      severity: 'info',
      status: 'success',
      metadata: {
        type: 'routeByFamily',
        family: family,
        modelId: primary ? primary.id : null,
        score: result.score,
        candidates: ranked.length,
        options: deepClone(options)
      }
    });
  } catch (e) {}

  setCache(cacheKey, result);
  return deepClone(result);
}

/**
 * Route by criteria
 * @param {Object} criteria - Routing criteria
 * @param {Object} options - Routing options
 * @returns {Promise<Object>} Route result
 */
async function routeByCriteria(criteria = {}, options = {}) {
  const cacheKey = generateChecksum(JSON.stringify({ fn: 'routeByCriteria', criteria, options }));
  const cached = getFromCache(cacheKey);
  if (cached && !options.forceRefresh) {
    return deepClone(cached);
  }

  const mergedCriteria = {
    certified: options.certified !== false,
    modality: options.modality || ['text'],
    ...criteria,
    ...options
  };

  let candidates = [];
  try {
    candidates = await discovery.discoverAvailable({ limit: options.limit || 50 });
  } catch (e) {
    candidates = await model.listModels({ limit: options.limit || 50 });
  }

  if (criteria.provider) {
    candidates = candidates.filter(m => m.provider === criteria.provider);
  }
  if (criteria.family) {
    candidates = candidates.filter(m => m.family === criteria.family);
  }
  if (criteria.capability) {
    candidates = candidates.filter(m => m.capabilities && m.capabilities.includes(criteria.capability));
  }

  const ranked = rankRouteCandidates(candidates, mergedCriteria, options);
  const primary = ranked.length > 0 ? ranked[0].model : null;

  const result = {
    primary: primary ? deepClone(primary) : null,
    fallbacks: ranked.slice(1, 4).map(r => deepClone(r.model)),
    score: primary ? ranked[0].score : 0,
    scoreReason: primary ? ranked[0].reasons.join(', ') : 'No suitable model found',
    criteria: deepClone(mergedCriteria),
    alternatives: ranked.slice(1, 6).map(r => ({
      model: deepClone(r.model),
      score: r.score,
      reasons: r.reasons
    })),
    timestamp: now()
  };

  routerStats.totalRoutes++;
  routerStats.queryTypeDistribution.routeByCriteria = (routerStats.queryTypeDistribution.routeByCriteria || 0) + 1;
  if (primary && primary.provider) {
    routerStats.providerDistribution[primary.provider] = (routerStats.providerDistribution[primary.provider] || 0) + 1;
  }
  routerStats.totalScore += result.score || 0;
  routerStats.averageScore = routerStats.totalScore / routerStats.totalRoutes;

  try {
    audit.auditLog({
      action: 'router_decision',
      entity: 'router',
      entityId: primary ? primary.id : 'unknown',
      actor: 'system',
      severity: 'info',
      status: 'success',
      metadata: {
        type: 'routeByCriteria',
        criteria: deepClone(criteria),
        modelId: primary ? primary.id : null,
        score: result.score,
        candidates: ranked.length,
        options: deepClone(options)
      }
    });
  } catch (e) {}

  setCache(cacheKey, result);
  return deepClone(result);
}

/**
 * Route with fallbacks
 * @param {Object} criteria - Routing criteria
 * @param {Object} options - Routing options
 * @returns {Promise<Object>} Route result with fallbacks
 */
async function routeWithFallbacks(criteria = {}, options = {}) {
  const cacheKey = generateChecksum(JSON.stringify({ fn: 'routeWithFallbacks', criteria, options }));
  const cached = getFromCache(cacheKey);
  if (cached && !options.forceRefresh) {
    return deepClone(cached);
  }

  const result = await routeByCriteria(criteria, { ...options, limit: 10 });
  
  const fallbackModels = result.alternatives 
    ? result.alternatives.slice(0, 3).map(a => a.model)
    : [];

  const routeWithFallbacks = {
    primary: result.primary,
    fallbacks: fallbackModels.length > 0 ? fallbackModels : result.fallbacks || [],
    score: result.score,
    scoreReason: result.scoreReason,
    criteria: result.criteria,
    alternatives: result.alternatives,
    timestamp: now()
  };

  routerStats.totalRoutes++;
  routerStats.queryTypeDistribution.routeWithFallbacks = (routerStats.queryTypeDistribution.routeWithFallbacks || 0) + 1;
  if (result.primary && result.primary.provider) {
    routerStats.providerDistribution[result.primary.provider] = (routerStats.providerDistribution[result.primary.provider] || 0) + 1;
  }
  routerStats.totalScore += result.score || 0;
  routerStats.averageScore = routerStats.totalScore / routerStats.totalRoutes;

  try {
    audit.auditLog({
      action: 'router_decision',
      entity: 'router',
      entityId: result.primary ? result.primary.id : 'unknown',
      actor: 'system',
      severity: 'info',
      status: 'success',
      metadata: {
        type: 'routeWithFallbacks',
        criteria: deepClone(criteria),
        modelId: result.primary ? result.primary.id : null,
        fallbackCount: fallbackModels.length,
        score: result.score,
        options: deepClone(options)
      }
    });
  } catch (e) {}

  setCache(cacheKey, routeWithFallbacks);
  return deepClone(routeWithFallbacks);
}

/**
 * Create an execution plan
 * @param {Object} criteria - Planning criteria
 * @param {Object} options - Planning options
 * @returns {Promise<Object>} Execution plan
 */
async function createExecutionPlan(criteria = {}, options = {}) {
  const cacheKey = generateChecksum(JSON.stringify({ fn: 'createExecutionPlan', criteria, options }));
  const cached = getFromCache(cacheKey);
  if (cached && !options.forceRefresh) {
    return deepClone(cached);
  }

  const routeResult = await routeWithFallbacks(criteria, { ...options, limit: 10 });
  
  const plan = {
    primary: routeResult.primary ? deepClone(routeResult.primary) : null,
    fallbacks: routeResult.fallbacks ? routeResult.fallbacks.map(f => deepClone(f)) : [],
    dependencies: [],
    healthChecks: [],
    routeScore: routeResult.score || 0,
    explanation: routeResult.scoreReason || 'No explanation available',
    criteria: deepClone(criteria),
    options: deepClone(options),
    timestamp: now()
  };

  if (routeResult.primary) {
    plan.dependencies.push({
      id: routeResult.primary.id,
      dependsOn: []
    });
  }

  routeResult.fallbacks.forEach((fb, index) => {
    if (fb && fb.id) {
      plan.dependencies.push({
        id: fb.id,
        dependsOn: index > 0 ? [routeResult.fallbacks[index - 1].id] : [routeResult.primary.id]
      });
    }
  });

  if (routeResult.primary) {
    plan.healthChecks.push({
      modelId: routeResult.primary.id,
      status: 'pending',
      lastChecked: null
    });
  }

  const validation = validateExecutionPlan(plan);
  plan.valid = validation.valid;
  plan.validationErrors = validation.errors;
  plan.validationWarnings = validation.warnings;

  routerStats.totalRoutes++;
  routerStats.queryTypeDistribution.createExecutionPlan = (routerStats.queryTypeDistribution.createExecutionPlan || 0) + 1;
  if (routeResult.primary && routeResult.primary.provider) {
    routerStats.providerDistribution[routeResult.primary.provider] = (routerStats.providerDistribution[routeResult.primary.provider] || 0) + 1;
  }
  routerStats.totalScore += plan.routeScore || 0;
  routerStats.averageScore = routerStats.totalScore / routerStats.totalRoutes;

  try {
    audit.auditLog({
      action: 'router_decision',
      entity: 'router',
      entityId: plan.primary ? plan.primary.id : 'unknown',
      actor: 'system',
      severity: 'info',
      status: 'success',
      metadata: {
        type: 'createExecutionPlan',
        criteria: deepClone(criteria),
        modelId: plan.primary ? plan.primary.id : null,
        fallbackCount: plan.fallbacks.length,
        score: plan.routeScore,
        valid: plan.valid,
        options: deepClone(options)
      }
    });
  } catch (e) {}

  setCache(cacheKey, plan);
  return deepClone(plan);
}

/**
 * Get lowest latency model
 * @param {Object} options - Query options
 * @returns {Promise<Object>} Route result
 */
async function lowestLatency(options = {}) {
  const cacheKey = generateChecksum(JSON.stringify({ fn: 'lowestLatency', options }));
  const cached = getFromCache(cacheKey);
  if (cached && !options.forceRefresh) {
    return deepClone(cached);
  }

  const criteria = {
    lowLatency: true,
    certified: options.certified !== false,
    modality: options.modality || ['text'],
    ...options
  };

  let candidates = [];
  try {
    candidates = await discovery.discoverAvailable({ limit: options.limit || 30 });
  } catch (e) {
    candidates = await model.listModels({ limit: options.limit || 30 });
  }

  candidates = candidates.filter(m =>
    m.status === 'active' &&
    (m.runtimeStatus === 'online' || options.allowOffline === true)
  );

  if (options.minHealth) {
    candidates = candidates.filter(m => {
      const healthScore = typeof m.health === 'number'
        ? m.health
        : ((m.health && m.health.lastCheck && m.health.lastCheck.score) || 0);
      return healthScore >= options.minHealth;
    });
  }

  const ranked = rankRouteCandidates(candidates, criteria, options);
  const primary = ranked.length > 0 ? ranked[0].model : null;

  const result = {
    primary: primary ? deepClone(primary) : null,
    fallbacks: ranked.slice(1, 4).map(r => deepClone(r.model)),
    score: primary ? ranked[0].score : 0,
    scoreReason: primary ? ranked[0].reasons.join(', ') : 'No suitable model found',
    criteria: deepClone(criteria),
    alternatives: ranked.slice(1, 6).map(r => ({
      model: deepClone(r.model),
      score: r.score,
      reasons: r.reasons
    })),
    timestamp: now()
  };

  routerStats.totalRoutes++;
  routerStats.queryTypeDistribution.lowestLatency = (routerStats.queryTypeDistribution.lowestLatency || 0) + 1;
  if (primary && primary.provider) {
    routerStats.providerDistribution[primary.provider] = (routerStats.providerDistribution[primary.provider] || 0) + 1;
  }
  routerStats.totalScore += result.score || 0;
  routerStats.averageScore = routerStats.totalScore / routerStats.totalRoutes;

  try {
    audit.auditLog({
      action: 'router_decision',
      entity: 'router',
      entityId: primary ? primary.id : 'unknown',
      actor: 'system',
      severity: 'info',
      status: 'success',
      metadata: {
        type: 'lowestLatency',
        modelId: primary ? primary.id : null,
        score: result.score,
        candidates: ranked.length,
        options: deepClone(options)
      }
    });
  } catch (e) {}

  setCache(cacheKey, result);
  return deepClone(result);
}

/**
 * Get highest reliability model
 * @param {Object} options - Query options
 * @returns {Promise<Object>} Route result
 */
async function highestReliability(options = {}) {
  const cacheKey = generateChecksum(JSON.stringify({ fn: 'highestReliability', options }));
  const cached = getFromCache(cacheKey);
  if (cached && !options.forceRefresh) {
    return deepClone(cached);
  }

  const criteria = {
    certified: options.certified !== false,
    modality: options.modality || ['text'],
    minHealth: options.minHealth || 80,
    ...options
  };

  let candidates = [];
  try {
    candidates = await discovery.discoverCertified({ limit: options.limit || 30 });
  } catch (e) {
    try {
      const certified = await certification.getCertifiedModels({ limit: options.limit || 30 });
      candidates = certified;
    } catch (e2) {
      candidates = await model.listModels({ limit: options.limit || 30 });
      candidates = candidates.filter(m => m.certified);
    }
  }

  candidates = candidates.filter(m =>
    m.status === 'active' &&
    (m.runtimeStatus === 'online' || options.allowOffline === true)
  );

  if (options.minHealth) {
    candidates = candidates.filter(m => {
      const healthScore = typeof m.health === 'number'
        ? m.health
        : ((m.health && m.health.lastCheck && m.health.lastCheck.score) || 0);
      return healthScore >= options.minHealth;
    });
  }

  const ranked = rankRouteCandidates(candidates, criteria, options);
  const primary = ranked.length > 0 ? ranked[0].model : null;

  const result = {
    primary: primary ? deepClone(primary) : null,
    fallbacks: ranked.slice(1, 4).map(r => deepClone(r.model)),
    score: primary ? ranked[0].score : 0,
    scoreReason: primary ? ranked[0].reasons.join(', ') : 'No suitable model found',
    criteria: deepClone(criteria),
    alternatives: ranked.slice(1, 6).map(r => ({
      model: deepClone(r.model),
      score: r.score,
      reasons: r.reasons
    })),
    timestamp: now()
  };

  routerStats.totalRoutes++;
  routerStats.queryTypeDistribution.highestReliability = (routerStats.queryTypeDistribution.highestReliability || 0) + 1;
  if (primary && primary.provider) {
    routerStats.providerDistribution[primary.provider] = (routerStats.providerDistribution[primary.provider] || 0) + 1;
  }
  routerStats.totalScore += result.score || 0;
  routerStats.averageScore = routerStats.totalScore / routerStats.totalRoutes;

  try {
    audit.auditLog({
      action: 'router_decision',
      entity: 'router',
      entityId: primary ? primary.id : 'unknown',
      actor: 'system',
      severity: 'info',
      status: 'success',
      metadata: {
        type: 'highestReliability',
        modelId: primary ? primary.id : null,
        score: result.score,
        candidates: ranked.length,
        options: deepClone(options)
      }
    });
  } catch (e) {}

  setCache(cacheKey, result);
  return deepClone(result);
}

/**
 * Get router health
 * @returns {Promise<Object>} Router health status
 */
async function getRouterHealth() {
  const components = {};

  try {
    const healthStatus = await health.getOverallHealth();
    components.overall = healthStatus;
  } catch (e) {
    components.overall = { status: 'unknown', error: e.message };
  }

  try {
    const readiness = await health.getReadinessStatus();
    components.readiness = readiness;
  } catch (e) {
    components.readiness = { status: 'unknown', error: e.message };
  }

  components.cache = {
    size: routerCache.size,
    hits: cacheStats.hits,
    misses: cacheStats.misses,
    hitRate: cacheStats.totalQueries > 0 ? (cacheStats.hits / cacheStats.totalQueries * 100).toFixed(1) + '%' : '0%'
  };

  components.statistics = {
    totalRoutes: routerStats.totalRoutes,
    averageScore: routerStats.averageScore,
    queryTypes: Object.keys(routerStats.queryTypeDistribution).length,
    providers: Object.keys(routerStats.providerDistribution).length
  };

  const overallHealth = components.overall && components.overall.status === 'unhealthy' ? 'unhealthy' :
                         components.overall && components.overall.status === 'degraded' ? 'degraded' :
                         components.readiness && components.readiness.status === 'unhealthy' ? 'unhealthy' :
                         components.readiness && components.readiness.status === 'degraded' ? 'degraded' : 'healthy';

  return {
    status: overallHealth,
    components: components,
    timestamp: now()
  };
}

/**
 * Get router statistics
 * @returns {Object} Router statistics
 */
function getRouterStatistics() {
  return {
    totalRoutes: routerStats.totalRoutes,
    averageScore: routerStats.averageScore,
    totalScore: routerStats.totalScore,
    queryTypeDistribution: deepClone(routerStats.queryTypeDistribution),
    providerDistribution: deepClone(routerStats.providerDistribution),
    cacheHits: cacheStats.hits,
    cacheMisses: cacheStats.misses,
    cacheHitRate: cacheStats.totalQueries > 0 ? (cacheStats.hits / cacheStats.totalQueries * 100).toFixed(1) + '%' : '0%',
    cacheSize: routerCache.size,
    lastReset: routerStats.lastReset,
    timestamp: now()
  };
}

/**
 * Get router cache status
 * @returns {Object} Cache status
 */
function getRouterCacheStatus() {
  const keys = Array.from(routerCache.keys());
  const entries = keys.map(key => {
    const entry = routerCache.get(key);
    return {
      key: key.substring(0, 16) + '...',
      age: entry ? ((now() - entry.timestamp) / 1000).toFixed(1) + 's' : 'unknown',
      ttl: CACHE_TTL + 'ms'
    };
  });

  return {
    size: routerCache.size,
    maxSize: 10000,
    ttl: CACHE_TTL,
    hits: cacheStats.hits,
    misses: cacheStats.misses,
    hitRate: cacheStats.totalQueries > 0 ? (cacheStats.hits / cacheStats.totalQueries * 100).toFixed(1) + '%' : '0%',
    entries: entries.slice(0, 20),
    timestamp: now()
  };
}

/**
 * Clear router cache
 * @returns {Object} Clear result
 */
function clearRouterCache() {
  const cleared = routerCache.size;
  routerCache = new Map();
  cacheStats.hits = 0;
  cacheStats.misses = 0;
  cacheStats.totalQueries = 0;

  try {
    audit.auditLog({
      action: 'router_cache_cleared',
      entity: 'router',
      entityId: 'cache',
      actor: 'system',
      severity: 'info',
      status: 'success',
      metadata: {
        cleared: cleared,
        timestamp: now()
      }
    });
  } catch (e) {}

  return {
    cleared: cleared,
    timestamp: now()
  };
}

/**
 * Get router manifest
 * @returns {Promise<Object>} Router manifest
 */
async function getRouterManifest() {
  const healthStatus = await getRouterHealth();
  const statistics = getRouterStatistics();

  return {
    version: '1.0.0',
    name: 'Secret Intelligence Model Registry Router',
    generatedAt: now(),
    cacheStatus: getRouterCacheStatus(),
    statistics: statistics,
    health: healthStatus,
    supportedQueryTypes: Object.values(ROUTER_QUERY),
    supportedFunctions: [
      'routerQuery',
      'bestReasoning',
      'cheapestOnline',
      'fastestCertified',
      'bestMultimodal',
      'fallbackForProvider',
      'bestCostPerformance',
      'lowestLatency',
      'highestReliability',
      'routeTask',
      'routeByCapability',
      'routeByProvider',
      'routeByFamily',
      'routeByCriteria',
      'routeWithFallbacks',
      'createExecutionPlan',
      'validateRoute',
      'validateExecutionPlan',
      'scoreRoute',
      'scoreCandidateModel',
      'rankRouteCandidates',
      'explainRouteDecision',
      'getRouteAlternatives',
      'getRouteFallbacks',
      'getRouterHealth',
      'getRouterStatistics',
      'getRouterCacheStatus',
      'clearRouterCache',
      'getRouterManifest'
    ],
    options: {
      cacheTTL: CACHE_TTL,
      defaultLimit: 10
    }
  };
}

/**
 * Best reasoning model
 * @param {Object} options - Query options
 * @returns {Promise<Object>} Route result
 */
async function bestReasoning(options = {}) {
  const cacheKey = generateChecksum(JSON.stringify({ fn: 'bestReasoning', options }));
  const cached = getFromCache(cacheKey);
  if (cached && !options.forceRefresh) {
    return deepClone(cached);
  }

  const criteria = {
    reasoning: true,
    capability: 'reasoning',
    certified: options.certified !== false,
    modality: options.modality || ['text'],
    ...options
  };

  let candidates = [];
  try {
    candidates = await discovery.discoverBestForTask('reasoning', { 
      ...options, 
      limit: options.limit || 20 
    });
  } catch (e) {
    candidates = await model.listModels({ limit: options.limit || 20 });
    candidates = candidates.filter(m => 
      m.capabilities && m.capabilities.includes('reasoning')
    );
  }

  const ranked = rankRouteCandidates(candidates, criteria, options);
  const primary = ranked.length > 0 ? ranked[0].model : null;
  
  const result = {
    primary: primary ? deepClone(primary) : null,
    fallbacks: ranked.slice(1, 4).map(r => deepClone(r.model)),
    score: primary ? ranked[0].score : 0,
    scoreReason: primary ? ranked[0].reasons.join(', ') : 'No suitable model found',
    criteria: deepClone(criteria),
    alternatives: ranked.slice(1, 6).map(r => ({
      model: deepClone(r.model),
      score: r.score,
      reasons: r.reasons
    })),
    timestamp: now()
  };

  routerStats.totalRoutes++;
  routerStats.queryTypeDistribution.bestReasoning = (routerStats.queryTypeDistribution.bestReasoning || 0) + 1;
  if (primary && primary.provider) {
    routerStats.providerDistribution[primary.provider] = (routerStats.providerDistribution[primary.provider] || 0) + 1;
  }
  routerStats.totalScore += result.score || 0;
  routerStats.averageScore = routerStats.totalScore / routerStats.totalRoutes;

  try {
    audit.auditLog({
      action: 'router_decision',
      entity: 'router',
      entityId: primary ? primary.id : 'unknown',
      actor: 'system',
      severity: 'info',
      status: 'success',
      metadata: {
        type: 'bestReasoning',
        modelId: primary ? primary.id : null,
        score: result.score,
        candidates: ranked.length,
        options: deepClone(options)
      }
    });
  } catch (e) {}

  setCache(cacheKey, result);
  return deepClone(result);
}

/**
 * Cheapest online model
 * @param {Object} options - Query options
 * @returns {Promise<Object>} Route result
 */
async function cheapestOnline(options = {}) {
  const cacheKey = generateChecksum(JSON.stringify({ fn: 'cheapestOnline', options }));
  const cached = getFromCache(cacheKey);
  if (cached && !options.forceRefresh) {
    return deepClone(cached);
  }

  const criteria = {
    costProfile: 'low',
    maxCostTier: options.maxCostTier || 1,
    certified: options.certified !== false,
    modality: options.modality || ['text'],
    ...options
  };

  let candidates = [];
  try {
    candidates = await discovery.discoverCheapestForTask('generic', { 
      ...options, 
      limit: options.limit || 30 
    });
  } catch (e) {
    const allModels = await model.listModels({ limit: 100 });
    candidates = allModels.filter(m => {
      const costTier = (m.pricing && m.pricing.costTier) || 3;
      return costTier <= (options.maxCostTier || 1) &&
        (m.status === 'available' || m.status === 'online' || m.status === 'stable');
    });
  }

  const ranked = rankRouteCandidates(candidates, criteria, options);
  const primary = ranked.length > 0 ? ranked[0].model : null;

  const result = {
    primary: primary ? deepClone(primary) : null,
    fallbacks: ranked.slice(1, 4).map(r => deepClone(r.model)),
    score: primary ? ranked[0].score : 0,
    scoreReason: primary ? ranked[0].reasons.join(', ') : 'No suitable model found',
    criteria: deepClone(criteria),
    alternatives: ranked.slice(1, 6).map(r => ({
      model: deepClone(r.model),
      score: r.score,
      reasons: r.reasons
    })),
    timestamp: now()
  };

  routerStats.totalRoutes++;
  routerStats.queryTypeDistribution.cheapestOnline = (routerStats.queryTypeDistribution.cheapestOnline || 0) + 1;
  if (primary && primary.provider) {
    routerStats.providerDistribution[primary.provider] = (routerStats.providerDistribution[primary.provider] || 0) + 1;
  }
  routerStats.totalScore += result.score || 0;
  routerStats.averageScore = routerStats.totalScore / routerStats.totalRoutes;

  try {
    audit.auditLog({
      action: 'router_decision',
      entity: 'router',
      entityId: primary ? primary.id : 'unknown',
      actor: 'system',
      severity: 'info',
      status: 'success',
      metadata: {
        type: 'cheapestOnline',
        modelId: primary ? primary.id : null,
        score: result.score,
        candidates: ranked.length,
        options: deepClone(options)
      }
    });
  } catch (e) {}

  setCache(cacheKey, result);
  return deepClone(result);
}

/**
 * Fastest certified model
 * @param {Object} options - Query options
 * @returns {Promise<Object>} Route result
 */
async function fastestCertified(options = {}) {
  const cacheKey = generateChecksum(JSON.stringify({ fn: 'fastestCertified', options }));
  const cached = getFromCache(cacheKey);
  if (cached && !options.forceRefresh) {
    return deepClone(cached);
  }

  const criteria = {
    lowLatency: true,
    certified: true,
    modality: options.modality || ['text'],
    ...options
  };

  let candidates = [];
  try {
    const certifiedModels = await certification.getCertifiedModels({ limit: 100 });
    candidates = certifiedModels.filter(m => 
      m.status === 'available' || m.status === 'online' || m.status === 'stable'
    );
  } catch (e) {
    const allModels = await model.listModels({ limit: 100 });
    candidates = allModels.filter(m => 
      m.certified && (m.status === 'available' || m.status === 'online' || m.status === 'stable')
    );
  }

  const ranked = rankRouteCandidates(candidates, criteria, options);
  const primary = ranked.length > 0 ? ranked[0].model : null;

  const result = {
    primary: primary ? deepClone(primary) : null,
    fallbacks: ranked.slice(1, 4).map(r => deepClone(r.model)),
    score: primary ? ranked[0].score : 0,
    scoreReason: primary ? ranked[0].reasons.join(', ') : 'No suitable model found',
    criteria: deepClone(criteria),
    alternatives: ranked.slice(1, 6).map(r => ({
      model: deepClone(r.model),
      score: r.score,
      reasons: r.reasons
    })),
    timestamp: now()
  };

  routerStats.totalRoutes++;
  routerStats.queryTypeDistribution.fastestCertified = (routerStats.queryTypeDistribution.fastestCertified || 0) + 1;
  if (primary && primary.provider) {
    routerStats.providerDistribution[primary.provider] = (routerStats.providerDistribution[primary.provider] || 0) + 1;
  }
  routerStats.totalScore += result.score || 0;
  routerStats.averageScore = routerStats.totalScore / routerStats.totalRoutes;

  try {
    audit.auditLog({
      action: 'router_decision',
      entity: 'router',
      entityId: primary ? primary.id : 'unknown',
      actor: 'system',
      severity: 'info',
      status: 'success',
      metadata: {
        type: 'fastestCertified',
        modelId: primary ? primary.id : null,
        score: result.score,
        candidates: ranked.length,
        options: deepClone(options)
      }
    });
  } catch (e) {}

  setCache(cacheKey, result);
  return deepClone(result);
}

/**
 * Best multimodal model
 * @param {Object} options - Query options
 * @returns {Promise<Object>} Route result
 */
async function bestMultimodal(options = {}) {
  const cacheKey = generateChecksum(JSON.stringify({ fn: 'bestMultimodal', options }));
  const cached = getFromCache(cacheKey);
  if (cached && !options.forceRefresh) {
    return deepClone(cached);
  }

  const criteria = {
    multimodal: true,
    certified: options.certified !== false,
    modality: options.modality || ['image', 'audio', 'video'],
    ...options
  };

  let candidates = [];
  try {
    candidates = await discovery.discoverAvailable({ limit: 50 });
    candidates = candidates.filter(m => 
      m.multimodal || 
      (m.modalities && m.modalities.length > 1) ||
      (m.capabilities && m.capabilities.some(c => ['image_generation', 'audio_generation', 'video_generation'].includes(c)))
    );
  } catch (e) {
    const allModels = await model.listModels({ limit: 100 });
    candidates = allModels.filter(m => 
      m.multimodal || 
      (m.modalities && m.modalities.length > 1)
    );
  }

  const ranked = rankRouteCandidates(candidates, criteria, options);
  const primary = ranked.length > 0 ? ranked[0].model : null;

  const result = {
    primary: primary ? deepClone(primary) : null,
    fallbacks: ranked.slice(1, 4).map(r => deepClone(r.model)),
    score: primary ? ranked[0].score : 0,
    scoreReason: primary ? ranked[0].reasons.join(', ') : 'No suitable model found',
    criteria: deepClone(criteria),
    alternatives: ranked.slice(1, 6).map(r => ({
      model: deepClone(r.model),
      score: r.score,
      reasons: r.reasons
    })),
    timestamp: now()
  };

  routerStats.totalRoutes++;
  routerStats.queryTypeDistribution.bestMultimodal = (routerStats.queryTypeDistribution.bestMultimodal || 0) + 1;
  if (primary && primary.provider) {
    routerStats.providerDistribution[primary.provider] = (routerStats.providerDistribution[primary.provider] || 0) + 1;
  }
  routerStats.totalScore += result.score || 0;
  routerStats.averageScore = routerStats.totalScore / routerStats.totalRoutes;

  try {
    audit.auditLog({
      action: 'router_decision',
      entity: 'router',
      entityId: primary ? primary.id : 'unknown',
      actor: 'system',
      severity: 'info',
      status: 'success',
      metadata: {
        type: 'bestMultimodal',
        modelId: primary ? primary.id : null,
        score: result.score,
        candidates: ranked.length,
        options: deepClone(options)
      }
    });
  } catch (e) {}

  setCache(cacheKey, result);
  return deepClone(result);
}

/**
 * Fallback for provider
 * @param {string} provider - Provider to find fallback for
 * @param {Object} options - Query options
 * @returns {Promise<Object>} Route result
 */
async function fallbackForProvider(provider, options = {}) {
  const cacheKey = generateChecksum(JSON.stringify({ fn: 'fallbackForProvider', provider, options }));
  const cached = getFromCache(cacheKey);
  if (cached && !options.forceRefresh) {
    return deepClone(cached);
  }

  const criteria = {
    provider: provider,
    certified: options.certified !== false,
    modality: options.modality || ['text'],
    ...options
  };

  let candidates = [];
  try {
    const allModels = await model.listModels({ limit: 100 });
    candidates = allModels.filter(m => 
      m.provider !== provider && 
      (m.status === 'available' || m.status === 'online' || m.status === 'stable')
    );
  } catch (e) {
    candidates = [];
  }

  if (candidates.length === 0) {
    try {
      const sameProvider = await model.findByProvider(provider, { limit: 20 });
      candidates = sameProvider.filter(m => 
        m.status === 'available' || m.status === 'online' || m.status === 'stable'
      );
    } catch (e) {
      candidates = [];
    }
  }

  const ranked = rankRouteCandidates(candidates, criteria, options);
  const primary = ranked.length > 0 ? ranked[0].model : null;

  const result = {
    primary: primary ? deepClone(primary) : null,
    fallbacks: ranked.slice(1, 4).map(r => deepClone(r.model)),
    score: primary ? ranked[0].score : 0,
    scoreReason: primary ? ranked[0].reasons.join(', ') : 'No suitable fallback found',
    criteria: deepClone(criteria),
    alternatives: ranked.slice(1, 6).map(r => ({
      model: deepClone(r.model),
      score: r.score,
      reasons: r.reasons
    })),
    originalProvider: provider,
    timestamp: now()
  };

  routerStats.totalRoutes++;
  routerStats.queryTypeDistribution.fallbackForProvider = (routerStats.queryTypeDistribution.fallbackForProvider || 0) + 1;
  if (primary && primary.provider) {
    routerStats.providerDistribution[primary.provider] = (routerStats.providerDistribution[primary.provider] || 0) + 1;
  }
  routerStats.totalScore += result.score || 0;
  routerStats.averageScore = routerStats.totalScore / routerStats.totalRoutes;

  try {
    audit.auditLog({
      action: 'router_decision',
      entity: 'router',
      entityId: primary ? primary.id : 'unknown',
      actor: 'system',
      severity: 'info',
      status: 'success',
      metadata: {
        type: 'fallbackForProvider',
        provider: provider,
        modelId: primary ? primary.id : null,
        score: result.score,
        candidates: ranked.length,
        options: deepClone(options)
      }
    });
  } catch (e) {}

  setCache(cacheKey, result);
  return deepClone(result);
}

// Main router query function (for ROUTER_QUERY compatibility)
async function routerQuery(type, options = {}) {
  switch (type) {
    case ROUTER_QUERY.BEST_REASONING:
      return await bestReasoning(options);
    case ROUTER_QUERY.CHEAPEST_ONLINE:
      return await cheapestOnline(options);
    case ROUTER_QUERY.FASTEST_CERTIFIED:
      return await fastestCertified(options);
    case ROUTER_QUERY.BEST_MULTIMODAL:
      return await bestMultimodal(options);
    case ROUTER_QUERY.FALLBACK_PROVIDER:
      return await fallbackForProvider(options.provider, options);
    default:
      return {
        primary: null,
        fallbacks: [],
        score: 0,
        scoreReason: `Unknown query type: ${type}`,
        criteria: {},
        alternatives: [],
        timestamp: now(),
        error: true
      };
  }
}

// Export all required functions
module.exports = {
  routerQuery,
  bestReasoning,
  cheapestOnline,
  fastestCertified,
  bestMultimodal,
  fallbackForProvider,
  bestCostPerformance,
  lowestLatency,
  highestReliability,
  routeTask,
  routeByCapability,
  routeByProvider,
  routeByFamily,
  routeByCriteria,
  routeWithFallbacks,
  createExecutionPlan,
  validateRoute,
  validateExecutionPlan,
  scoreRoute,
  scoreCandidateModel,
  rankRouteCandidates,
  explainRouteDecision,
  getRouteAlternatives,
  getRouteFallbacks,
  getRouterHealth,
  getRouterStatistics,
  getRouterCacheStatus,
  clearRouterCache,
  getRouterManifest
};