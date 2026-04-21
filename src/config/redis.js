'use strict';

const Redis = require('ioredis');
const { getEnv } = require('./env');
const logger = require('../utils/logger');

let cacheClient = null;
let queueClient = null;

/**
 * Creates connection instances for standard caching operations.
 */
function getRedisCacheClient() {
  if (cacheClient) return cacheClient;
  
  const env = getEnv();
  cacheClient = new Redis(env.REDIS_URI, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    retryStrategy(times) {
      const delay = Math.min(times * 50, 2000);
      return delay;
    }
  });

  cacheClient.on('connect', () => logger.info('Redis Cache connected'));
  cacheClient.on('error', (err) => logger.error('Redis Cache error', { err: err.message }));

  return cacheClient;
}

/**
 * BullMQ requires `maxRetriesPerRequest: null` configuration, 
 * so it typically uses its own dedicated connection instance to avoid command blocking.
 */
function getRedisQueueClient() {
  if (queueClient) return queueClient;
  
  const env = getEnv();
  queueClient = new Redis(env.REDIS_URI, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
  });
  
  return queueClient;
}

module.exports = { getRedisCacheClient, getRedisQueueClient };
