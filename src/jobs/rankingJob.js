'use strict';

const { Queue } = require('bullmq');
const crypto = require('crypto');
const cron = require('node-cron');
const { getEnv } = require('../config/env');
const logger = require('../utils/logger');
const { getRedisQueueClient } = require('../config/redis');

// Connectors & Services
const { fetchCatalogData } = require('../connectors/mongoConnector');
const { fetchGA4ProductMetrics } = require('../connectors/ga4Connector');
const { normalizeMetrics } = require('../services/normalizerService');
const { calculateScores, getActiveWeights } = require('../services/scorerService');
const { assignRanksAndTiers } = require('../services/rankerService');

// Models
const Product = require('../models/Product');
const RankSnapshot = require('../models/RankSnapshot');
const PerformanceSnapshot = require('../models/PerformanceSnapshot');

let isJobRunning = false;
let syncQueue = null;

function getSyncQueue() {
  if (syncQueue) return syncQueue;
  const connection = getRedisQueueClient();
  syncQueue = new Queue('jumia-sync-queue', { connection });
  return syncQueue;
}

/**
 * The core ranking pipeline orchestrator (V2 BulkWrite + Queue Output).
 */
async function runRankingPipeline(manualTrigger = false) {
  if (isJobRunning) {
    logger.warn('Ranking job is already running. Skipping trigger.', { manualTrigger });
    return { success: false, message: 'Job currently in progress' };
  }

  isJobRunning = true;
  const jobId = crypto.randomUUID();
  logger.info(`Starting Ranking Pipeline Execution [Job ID: ${jobId}] (V2)`);

  let snapshot;
  try {
    snapshot = new RankSnapshot({
      jobId,
      status: 'PENDING',
      weightsApplied: getActiveWeights(),
    });
    await snapshot.save();

    const [dbProducts, ga4Map] = await Promise.all([
      fetchCatalogData(),
      fetchGA4ProductMetrics(),
    ]);

    if (dbProducts.length === 0) {
        throw new Error('No products found in DB to rank.');
    }

    const combinedData = dbProducts.map(product => {
      const ga4Data = ga4Map.get(product.sku) || { 
        views: 0, atcRate: 0, purchases: 0, revenue: 0 
      };
      return { sku: product.sku, name: product.name, db: product, ga4: ga4Data };
    });

    const normalized = normalizeMetrics(combinedData);
    const scored = await calculateScores(normalized);
    const ranked = assignRanksAndTiers(scored);

    // V2: MongoDB Bulk Write (Products)
    logger.info(`Building MongoDB bulk write operations for ${ranked.length} SKUs...`);
    const productOps = ranked.map(item => ({
      updateOne: {
        filter: { sku: item.sku },
        update: {
          $set: {
            latestScore: item.score,
            latestTier: item.tier,
            lastRankedAt: new Date()
          }
        }
      }
    }));

    // V3: Performance Snapshots Write
    const dateString = new Date().toISOString().split('T')[0];
    const snapshotOps = ranked.map(item => ({
      updateOne: {
        filter: { dateString, sku: item.sku },
        update: {
          $set: {
            rankScoreAssigned: item.score,
            tierAssigned: item.tier,
            wasExplorationTarget: item.wasExplorationTarget
          }
        },
        upsert: true
      }
    }));

    await Promise.all([
      Product.bulkWrite(productOps),
      PerformanceSnapshot.bulkWrite(snapshotOps)
    ]);
    logger.info(`MongoDB bulk updates (Products + V3 PerfTracker) completed successfully.`);

    // V2: BullMQ Sync Queuing
    const queue = getSyncQueue();
    logger.info(`Enqueuing ${ranked.length} Jumia API sync jobs to BullMQ...`);
    
    let tierDist = { TIER_1: 0, TIER_2: 0, TIER_3: 0, TIER_4: 0 };
    
    // Using bulk Add to queue for speed
    const jobsToQueue = ranked.map(item => {
      tierDist[item.tier] = (tierDist[item.tier] || 0) + 1;
      return {
        name: `sync-${item.sku}`,
        data: { sku: item.sku, tier: item.tier, jobId }
      };
    });
    
    await queue.addBulk(jobsToQueue);

    // Complete Snapshot
    snapshot.status = 'SUCCESS';
    snapshot.totalSkusProcessed = ranked.length;
    snapshot.tierDistribution = tierDist;
    snapshot.topSkusList = ranked.slice(0, 10).map(r => ({ sku: r.sku, score: r.score }));
    await snapshot.save();

    logger.info(`Ranking Pipeline Completed. Sync delegated to workers [Job ID: ${jobId}]`);
    return { success: true, jobId, totalProcessed: ranked.length };

  } catch (error) {
    logger.error(`Ranking Pipeline Failed [Job ID: ${jobId}]`, { error: error.message });
    if (snapshot) {
        snapshot.status = 'FAILED';
        snapshot.errorMessage = error.message;
        await snapshot.save();
    }
    return { success: false, error: error.message };
  } finally {
    isJobRunning = false;
  }
}

function startRankingJob() {
  const env = getEnv();
  const schedule = env.CRON_SCHEDULE;

  if (cron.validate(schedule)) {
    cron.schedule(schedule, () => {
      logger.info('Scheduled Cron Triggered: Ranking Pipeline V2');
      runRankingPipeline(false);
    });
    logger.info(`Ranking CRON Job registered with schedule: ${schedule}`);
  } else {
    logger.error(`Invalid CRON_SCHEDULE provided: ${schedule}`);
  }
}

module.exports = { startRankingJob, runRankingPipeline };
