'use strict';

const { Worker } = require('bullmq');
const { getRedisQueueClient } = require('../config/redis');
const { syncProductRankToJumia } = require('../services/jumiaService');
const Product = require('../models/Product');
const logger = require('../utils/logger');
const { getEnv } = require('../config/env');

let workerInstance = null;

/**
 * Initializes the BullMQ worker to consume the jumia-sync-queue.
 * Uses exact concurrency math to respect Jumia's Rate Limits without `setTimeout` blocks.
 */
function startSyncWorker() {
  if (workerInstance) return workerInstance;

  const env = getEnv();
  // Safe default: 10 requests per second
  const rps = parseInt(env.JUMIA_RATE_LIMIT_RPS, 10) || 10; 

  logger.info(`Starting Jumia Sync Worker (BullMQ) with Concurrency: ${rps}`);

  const connection = getRedisQueueClient();

  workerInstance = new Worker(
    'jumia-sync-queue',
    async (job) => {
      const { sku, tier, jobId } = job.data;
      
      // Execute the adapter network call
      const syncResult = await syncProductRankToJumia(sku, tier, jobId);

      if (!syncResult.success && syncResult.status !== 'SKIPPED') {
        throw new Error(syncResult.error); // Pushes it to BullMQ retry queue
      }

      // Update local JumiaStatus in DB
      await Product.updateOne(
        { sku },
        {
          $set: {
            "jumiaStatus.lastSyncedAt": new Date(),
            "jumiaStatus.visibility": syncResult.payload?.visibility || 'normal',
            "jumiaStatus.featured": syncResult.payload?.featured || false,
            "jumiaStatus.boosted": syncResult.payload?.boosted || false,
          }
        }
      );
      
      return syncResult;
    },
    {
      connection,
      concurrency: rps, // Let BullMQ native pooling handle rate limiting flawlessly
      limiter: {
        max: rps,
        duration: 1000 // Only X jobs per 1000ms
      }
    }
  );

  workerInstance.on('completed', (job) => {
    // Avoid noisy logging if we have 50k SKUs, just log in debug
    logger.debug(`Job ${job.id} (SKU: ${job.data.sku}) successfully synced.`);
  });

  workerInstance.on('failed', (job, err) => {
    // Failed jobs will be auto-retried by BullMQ or moved to DLQ
    logger.error(`Job ${job.id} failed to sync SKU: ${job.data.sku}`, { err: err.message });
  });

  workerInstance.on('error', err => {
    logger.error('Sync Worker Redis Connection Error', { err: err.message });
  });

  return workerInstance;
}

module.exports = { startSyncWorker };
