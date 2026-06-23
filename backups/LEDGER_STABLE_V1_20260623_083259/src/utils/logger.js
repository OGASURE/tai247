const pino = require('pino');
const config = require('../config/env');

const logger = pino({
  level: config.LOG_LEVEL || 'info',
  ...(process.env.NODE_ENV !== 'production' && {
    transport: {
      target: 'pino-pretty',
      options: { colorize: true, translateTime: 'SYS:standard' }
    }
  })
});

module.exports = logger;
