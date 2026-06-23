const { Queue } = require('bullmq');
const config = require('./env');

function getRedisConnection() {
  if (config.REDIS_URL) {
    return { url: config.REDIS_URL };
  }
  return {
    host: config.REDIS_HOST || 'localhost',
    port: Number(config.REDIS_PORT || 6379),
    password: config.REDIS_PASSWORD || undefined
  };
}

const connection = getRedisConnection();

let pdfQueue = null;

function getQueue() {
  if (!pdfQueue) {
    pdfQueue = new Queue('pdf-jobs', {
      connection,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: { count: 1000 },
        removeOnFail: { count: 5000 }
      }
    });
  }
  return pdfQueue;
}

module.exports = { getQueue };
