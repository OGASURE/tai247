const redis = require('redis');
const config = require('./env');
const pino = require('pino');

const logger = pino({ level: config.LOG_LEVEL || 'info' });

let redisClient = null;
let connectionPromise = null;

function assertKey(key, label = 'key') {
  if (!key || typeof key !== 'string') {
    throw new Error(`Redis ${label} must be a non-empty string`);
  }
}

function safeJsonParse(data, key = 'unknown') {
  if (!data) return null;

  try {
    return JSON.parse(data);
  } catch (error) {
    logger.error({ key, error: error.message }, 'Redis JSON parse failed');
    return null;
  }
}

async function getRedisClient() {
  if (redisClient && redisClient.isOpen && redisClient.isReady) {
    return redisClient;
  }

  if (connectionPromise) return connectionPromise;

  connectionPromise = (async () => {
    const redisConfig = config.REDIS_URL
      ? { url: config.REDIS_URL }
      : {
          socket: {
            host: config.REDIS_HOST,
            port: config.REDIS_PORT,
            connectTimeout: 10000,
            reconnectStrategy: (retries) => {
              if (retries > 10) {
                logger.error({ retries }, 'Redis max reconnect attempts reached');
                return new Error('Redis connection failed');
              }
              return Math.min(retries * 100, 3000);
            }
          },
          password: config.REDIS_PASSWORD || undefined
        };

    if (config.REDIS_TLS) {
      redisConfig.socket = redisConfig.socket || {};
      redisConfig.socket.tls = true;
      redisConfig.socket.rejectUnauthorized = false;
    }

    redisClient = redis.createClient(redisConfig);

    redisClient.on('error', (err) => logger.error({ error: err.message }, 'Redis error'));
    redisClient.on('connect', () => logger.info('Redis connected'));
    redisClient.on('ready', () => {
      logger.info('Redis ready');
      connectionPromise = null;
    });
    redisClient.on('end', () => {
      logger.warn('Redis disconnected');
      redisClient = null;
    });

    await redisClient.connect();
    return redisClient;
  })();

  return connectionPromise;
}

async function setSession(key, value, ttlSeconds = 3600) {
  assertKey(key, 'session key');
  const client = await getRedisClient();
  await client.setEx(`session:${key}`, Math.max(1, ttlSeconds), JSON.stringify(value));
}

async function getSession(key) {
  assertKey(key, 'session key');
  const client = await getRedisClient();
  return safeJsonParse(await client.get(`session:${key}`), `session:${key}`);
}

async function deleteSession(key) {
  assertKey(key, 'session key');
  const client = await getRedisClient();
  await client.del(`session:${key}`);
}

async function setUserState(phone, state, data = {}, ttlSeconds = 3600) {
  assertKey(phone, 'phone');
  if (!state || typeof state !== 'string') {
    throw new Error('User state must be a non-empty string');
  }

  const client = await getRedisClient();
  await client.setEx(
    `user:${phone}:state`,
    Math.max(1, ttlSeconds),
    JSON.stringify({ state, data, updatedAt: Date.now() })
  );
}

async function getUserState(phone) {
  assertKey(phone, 'phone');
  const client = await getRedisClient();
  return safeJsonParse(await client.get(`user:${phone}:state`), `user:${phone}:state`);
}

async function deleteUserState(phone) {
  assertKey(phone, 'phone');
  const client = await getRedisClient();
  await client.del(`user:${phone}:state`);
}

async function setUserLastAction(phone, data = {}, ttlSeconds = 3600) {
  assertKey(phone, 'phone');

  const client = await getRedisClient();

  await client.setEx(
    `user:${phone}:last_action`,
    Math.max(1, ttlSeconds),
    JSON.stringify({
      state: 'ledger_last_action',
      data,
      updatedAt: Date.now()
    })
  );
}

async function getUserLastAction(phone) {
  assertKey(phone, 'phone');

  const client = await getRedisClient();

  return safeJsonParse(
    await client.get(`user:${phone}:last_action`),
    `user:${phone}:last_action`
  );
}

async function deleteUserLastAction(phone) {
  assertKey(phone, 'phone');

  const client = await getRedisClient();

  await client.del(`user:${phone}:last_action`);
}

async function incrementRateLimit(key, windowMs = 60000, maxRequests = 10) {
  assertKey(key, 'rate limit key');

  const client = await getRedisClient();
  const redisKey = `ratelimit:${key}`;
  const ttlSeconds = Math.max(1, Math.ceil(windowMs / 1000));

  const multi = client.multi();
  multi.incr(redisKey);
  multi.expire(redisKey, ttlSeconds);
  const results = await multi.exec();

  const current = Number(results[0] || 0);

  return {
    count: current,
    allowed: current <= maxRequests,
    remaining: Math.max(0, maxRequests - current),
    ttlSeconds
  };
}

async function cacheGet(key) {
  assertKey(key, 'cache key');
  const client = await getRedisClient();
  return safeJsonParse(await client.get(`cache:${key}`), `cache:${key}`);
}

async function cacheSet(key, value, ttlSeconds = 3600) {
  assertKey(key, 'cache key');
  const client = await getRedisClient();
  await client.setEx(`cache:${key}`, Math.max(1, ttlSeconds), JSON.stringify(value));
}

async function cacheDelete(key) {
  assertKey(key, 'cache key');
  const client = await getRedisClient();
  await client.del(`cache:${key}`);
}

async function checkAndSetIdempotency(key, ttlSeconds = 86400) {
  assertKey(key, 'idempotency key');

  const client = await getRedisClient();
  const redisKey = `idempotency:${key}`;

  const result = await client.set(redisKey, 'processed', {
    NX: true,
    EX: Math.max(1, ttlSeconds)
  });

  if (result !== 'OK') {
    throw new Error('Request already processed');
  }

  return true;
}

async function clearIdempotency(key) {
  assertKey(key, 'idempotency key');
  const client = await getRedisClient();
  await client.del(`idempotency:${key}`);
}

async function healthCheck() {
  try {
    const client = await getRedisClient();
    const start = Date.now();
    await client.ping();

    return {
      ok: true,
      latencyMs: Date.now() - start
    };
  } catch (error) {
    logger.error({ error: error.message }, 'Redis health check failed');

    return {
      ok: false,
      error: error.message
    };
  }
}

async function closeRedis() {
  if (redisClient && (redisClient.isOpen || redisClient.isReady)) {
    await redisClient.quit();
    redisClient = null;
  }

  connectionPromise = null;
}

module.exports = {
  getRedisClient,
  setSession,
  getSession,
  deleteSession,
  setUserState,
  getUserState,
  deleteUserState,
  setUserLastAction,
  getUserLastAction,
  deleteUserLastAction,
  incrementRateLimit,
  cacheGet,
  cacheSet,
  cacheDelete,
  checkAndSetIdempotency,
  clearIdempotency,
  healthCheck,
  closeRedis
};

// =====================================================
// IDEMPOTENCY (Prevents duplicate webhook processing)
// =====================================================
async function checkAndSetIdempotency(key, ttlSeconds = 86400) {
  const client = await getRedisClient();
  const redisKey = `idempotency:${key}`;
  
  const wasSet = await client.set(redisKey, '1', {
    EX: ttlSeconds,
    NX: true
  });
  
  if (!wasSet) {
    throw new Error('Request already processed');
  }
  
  return true;
}

// =====================================================
// SIMPLE KEY OPERATIONS (for cooldowns, etc.)
// =====================================================
async function setKey(key, value, ttlSeconds = 3600) {
  const client = await getRedisClient();
  await client.setEx(key, ttlSeconds, String(value));
}

async function getKey(key) {
  const client = await getRedisClient();
  return await client.get(key);
}

async function deleteKey(key) {
  const client = await getRedisClient();
  await client.del(key);
}

async function getKeyTTL(key) {
  const client = await getRedisClient();
  return await client.ttl(key);
}

// Add to exports at bottom of file
module.exports.checkAndSetIdempotency = checkAndSetIdempotency;
module.exports.setKey = setKey;
module.exports.getKey = getKey;
module.exports.deleteKey = deleteKey;
module.exports.getKeyTTL = getKeyTTL;

// =====================================================
// TTL OPERATIONS (for cooldowns, etc.)
// =====================================================
async function getKeyTTL(key) {
  const client = await getRedisClient();
  const fullKey = `cache:${key}`;
  return await client.ttl(fullKey);
}

async function checkAndSetCooldown(key, cooldownSeconds) {
  const client = await getRedisClient();
  const fullKey = `cache:${key}`;
  
  const exists = await client.exists(fullKey);
  if (exists) {
    const ttl = await client.ttl(fullKey);
    return { onCooldown: true, remainingSeconds: ttl };
  }
  
  await client.setEx(fullKey, cooldownSeconds, '1');
  return { onCooldown: false, remainingSeconds: 0 };
}

// Add to exports
module.exports.getKeyTTL = getKeyTTL;
module.exports.checkAndSetCooldown = checkAndSetCooldown;

// =====================================================
// COOLDOWN (for rate limiting user actions like agent requests)
// =====================================================
async function checkAndSetCooldown(key, ttlSeconds) {
  const client = await getRedisClient();
  const redisKey = `cooldown:${key}`;
  
  const existing = await client.get(redisKey);
  if (existing) {
    const remaining = await client.ttl(redisKey);
    return { onCooldown: true, remainingSeconds: remaining };
  }
  
  await client.setEx(redisKey, ttlSeconds, '1');
  return { onCooldown: false, remainingSeconds: 0 };
}

// Also ensure getKeyTTL exists
async function getKeyTTL(key) {
  const client = await getRedisClient();
  return await client.ttl(key);
}

// Add to exports
module.exports.checkAndSetCooldown = checkAndSetCooldown;
module.exports.getKeyTTL = getKeyTTL;

// =====================================================
// IDEMPOTENCY with error code (no magic string)
// =====================================================
class IdempotencyError extends Error {
  constructor(message) {
    super(message);
    this.name = 'IdempotencyError';
    this.code = 'DUPLICATE_REQUEST';
  }
}

async function checkAndSetIdempotency(key, ttlSeconds = 86400) {
  const client = await getRedisClient();
  const redisKey = `idempotency:${key}`;
  
  const wasSet = await client.set(redisKey, '1', {
    EX: ttlSeconds,
    NX: true
  });
  
  if (!wasSet) {
    throw new IdempotencyError('Request already processed');
  }
  
  return true;
}

module.exports.IdempotencyError = IdempotencyError;

// Export closeRedis for graceful shutdown
module.exports.closeRedis = closeRedis;
