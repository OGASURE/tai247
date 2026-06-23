const { getCircuitBreakerState, updateCircuitBreakerState } = require('../config/database');
const config = require('../config/env');

const breakerConfigs = {
  groq: {
    failureThreshold: config.CB_GROQ_FAILURE_THRESHOLD || 3,
    timeoutMs: config.CB_GROQ_TIMEOUT_MS || 60000,
    halfOpenAttempts: 2,
    openDurationMs: 300000
  },
  gemini: {
    failureThreshold: 3,
    timeoutMs: 60000,
    halfOpenAttempts: 2,
    openDurationMs: 300000
  },
  waba: {
    failureThreshold: config.CB_WABA_FAILURE_THRESHOLD || 5,
    timeoutMs: config.CB_WABA_TIMEOUT_MS || 30000,
    halfOpenAttempts: 1,
    openDurationMs: 600000
  },
  paystack: {
    failureThreshold: config.CB_PAYSTACK_FAILURE_THRESHOLD || 3,
    timeoutMs: config.CB_PAYSTACK_TIMEOUT_MS || 15000,
    halfOpenAttempts: 2,
    openDurationMs: 300000
  }
};

async function checkCircuitBreaker(service) {
  const breaker = await getCircuitBreakerState(service);
  const config = breakerConfigs[service];
  
  if (!breaker || breaker.state === 'closed') {
    return 'closed';
  }
  
  if (breaker.state === 'open') {
    if (breaker.next_attempt_at && new Date(breaker.next_attempt_at) <= new Date()) {
      await updateCircuitBreakerState(service, 'half_open', breaker.failure_count);
      return 'half_open';
    }
    return 'open';
  }
  
  return breaker.state;
}

async function recordSuccess(service) {
  const breaker = await getCircuitBreakerState(service);
  if (breaker.state === 'half_open') {
    await updateCircuitBreakerState(service, 'closed', 0);
  } else {
    await updateCircuitBreakerState(service, 'closed', 0);
  }
}

async function recordFailure(service) {
  const breaker = await getCircuitBreakerState(service);
  const config = breakerConfigs[service];
  
  let newFailureCount = (breaker.failure_count || 0) + 1;
  let newState = breaker.state;
  
  if (breaker.state === 'half_open') {
    newState = 'open';
    newFailureCount = config.failureThreshold + 1;
  } else if (newFailureCount >= config.failureThreshold) {
    newState = 'open';
  }
  
  const nextAttemptAt = newState === 'open' ? new Date(Date.now() + config.openDurationMs) : null;
  
  await updateCircuitBreakerState(service, newState, newFailureCount, new Date(), nextAttemptAt);
}

async function resetCircuitBreaker(service) {
  await updateCircuitBreakerState(service, 'closed', 0);
}

async function getCircuitStatus(service) {
  const breaker = await getCircuitBreakerState(service);
  const config = breakerConfigs[service];
  
  return {
    service,
    state: breaker?.state || 'closed',
    failureCount: breaker?.failure_count || 0,
    failureThreshold: config.failureThreshold,
    lastFailureAt: breaker?.last_failure_at,
    nextAttemptAt: breaker?.next_attempt_at,
    canAttempt: breaker?.state !== 'open' || (breaker?.next_attempt_at && new Date(breaker.next_attempt_at) <= new Date())
  };
}

async function getAllCircuitStatuses() {
  const services = Object.keys(breakerConfigs);
  const statuses = {};
  for (const service of services) {
    statuses[service] = await getCircuitStatus(service);
  }
  return statuses;
}

module.exports = {
  checkCircuitBreaker,
  recordSuccess,
  recordFailure,
  resetCircuitBreaker,
  getCircuitStatus,
  getAllCircuitStatuses
};
