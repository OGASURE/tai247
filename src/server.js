const express = require('express');
const adminAgentsRoutes = require('./routes/adminAgents');
const helmet = require('helmet');
const compression = require('compression');
const cors = require('cors');
const pino = require('pino');
const pinoHttp = require('pino-http');
const config = require('./config/env');

const logger = pino({ level: config.LOG_LEVEL || 'info' });

const app = express();

// =====================================================
// SECURITY & PERFORMANCE MIDDLEWARE
// =====================================================

// Trust proxy (for running behind Nginx/Cloudflare)
app.set('trust proxy', 1);

// Helmet - security headers
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: 'cross-origin' }
}));

// Compression - gzip responses
app.use(compression());

// CORS - allow all origins
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
}));

// Request logging with pino-http
app.use(pinoHttp({
  logger,
  autoLogging: {
    ignore: (req) => req.url === '/health'
  },
  serializers: {
    req: (req) => ({
      method: req.method,
      url: req.url,
      ip: req.ip
    }),
    res: (res) => ({
      statusCode: res.statusCode
    })
  }
}));

// =====================================================
// BODY PARSING WITH RAW BODY CAPTURE
// =====================================================
const rawBodyCapture = (req, res, buf) => {
  req.rawBody = buf;
};

app.use(express.json({ 
  limit: '10mb',
  verify: rawBodyCapture 
}));

app.use(express.urlencoded({ 
  extended: true, 
  limit: '10mb',
  verify: rawBodyCapture 
}));

// =====================================================
// ROUTES
// =====================================================
const whatsappRoutes = require('./routes/whatsapp');
const paymentRoutes = require('./routes/payment');
const qrRedirectRoutes = require('./routes/qrRedirect');
const qrApiRoutes = require('./routes/qrApi');

app.use('/api/whatsapp', whatsappRoutes);
app.use('/api/admin', adminAgentsRoutes);
app.use('/api/payment', paymentRoutes);
app.use('/q', qrRedirectRoutes);
app.use('/api/v1/qr', qrApiRoutes);

// =====================================================
// HEALTH & READINESS ENDPOINTS
// =====================================================
app.get('/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    service: 'TAI247', 
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

app.get('/ready', async (req, res) => {
  const checks = {
    redis: false,
    supabase: false
  };
  let allReady = true;
  
  try {
    const { getRedisClient } = require('./config/redis');
    const redisClient = await getRedisClient();
    await redisClient.ping();
    checks.redis = true;
  } catch (error) {
    logger.error({ error: error.message }, 'Redis health check failed');
    allReady = false;
  }
  
  try {
    const { getUsersCount } = require('./config/database');
    await getUsersCount();
    checks.supabase = true;
  } catch (error) {
    logger.error({ error: error.message }, 'Supabase health check failed');
    allReady = false;
  }
  
  if (allReady && checks.redis && checks.supabase) {
    res.json({ ready: true, checks });
  } else {
    res.status(503).json({ ready: false, checks });
  }
});

// =====================================================
// 404 HANDLER
// =====================================================
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// =====================================================
// GLOBAL ERROR HANDLER
// =====================================================
app.use((err, req, res, next) => {
  logger.error({ 
    error: err.message, 
    stack: err.stack,
    url: req.url,
    method: req.method,
    ip: req.ip
  }, 'Unhandled error');
  
  const message = config.NODE_ENV === 'production' 
    ? 'Internal server error' 
    : err.message;
  
  res.status(500).json({ error: message });
});

// =====================================================
// GRACEFUL SHUTDOWN WITH PROPER PROMISE HANDLING
// =====================================================
const server = app.listen(config.PORT || 3500, () => {
  logger.info(`🚀 TAI247 Server running on port ${config.PORT || 3500}`);
  logger.info(`📍 Health: http://localhost:${config.PORT || 3500}/health`);
  logger.info(`📱 WhatsApp webhook: http://localhost:${config.PORT || 3500}/api/whatsapp/webhook`);
  logger.info(`🔧 Environment: ${config.NODE_ENV}`);
});

let isShuttingDown = false;

async function gracefulShutdown(signal) {
  if (isShuttingDown) {
    logger.warn('Shutdown already in progress');
    return;
  }
  isShuttingDown = true;
  
  logger.info({ signal }, 'Received shutdown signal');
  
  // Force shutdown after 10 seconds
  const forceTimeout = setTimeout(() => {
    logger.error('Forced shutdown due to timeout');
    process.exit(1);
  }, 10000);
  
  try {
    // Close HTTP server with Promise
    await new Promise((resolve, reject) => {
      server.close((error) => {
        if (error) {
          logger.error({ error: error.message }, 'Error closing HTTP server');
          return reject(error);
        }
        logger.info('HTTP server closed');
        resolve();
      });
    });
    
    // Close Redis connection
    try {
      const { closeRedis } = require('./config/redis');
      if (typeof closeRedis === 'function') {
        await closeRedis();
        logger.info('Redis connection closed');
      }
    } catch (error) {
      logger.error({ error: error.message }, 'Error closing Redis');
    }
    
    // Flush any pending AI cost buffer
    try {
      const { flushCostBuffer } = require('./config/database');
      if (typeof flushCostBuffer === 'function') {
        await flushCostBuffer();
        logger.info('AI cost buffer flushed');
      }
    } catch (error) {
      logger.error({ error: error.message }, 'Error flushing cost buffer');
    }
    
    clearTimeout(forceTimeout);
    logger.info('Graceful shutdown complete');
    process.exit(0);
  } catch (error) {
    logger.error({ error: error.message }, 'Error during graceful shutdown');
    process.exit(1);
  }
}

// Handle uncaught exceptions - exit fast, don't try graceful recovery
process.on('uncaughtException', (error) => {
  logger.fatal({ error: error.message, stack: error.stack }, 'Uncaught exception');
  process.exit(1);
});

// Handle unhandled promise rejections - exit fast
process.on('unhandledRejection', (reason, promise) => {
  logger.fatal({ reason }, 'Unhandled rejection');
  process.exit(1);
});

// Signal handlers
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

module.exports = { app, server };
