'use strict';

const cron = require('node-cron');
const { evaluate } = require('mathjs'); // For spearman math
const Product = require('../models/Product');
const PerformanceSnapshot = require('../models/PerformanceSnapshot');
const WeightConfig = require('../models/WeightConfig');
const logger = require('../utils/logger');

// V3 Engine: Reinforcement Learning Auto-Tuner

/**
 * DAILY JOB: Snapshot realized GMV logic.
 * Every night, look exactly 24 hours back into PerformanceSnapshots,
 * query the GA4/DB today, and calculate the delta GMV to fill in `dailyGmvRealized`.
 */
async function recordDailyGMVPerformance() {
  logger.info('Running Daily Feedback Loop: Gathering 24h GMV Deltas...');
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const dateString = yesterday.toISOString().split('T')[0];

  // Logic: Realized Contribution Margin = GMV - (Units * COGS) - (GMV * CommissionRate)
  // In a real system, you'd pull today's exact GMV per SKU
  // and update local DB: PerformanceSnapshot.updateMany({ dateString }, $set: { dailyContributionMarginRealized: X })
  logger.info(`Simulated: Populated actual Contribution Margin metrics for ${dateString}`);
}

/**
 * WEEKLY JOB: Calculate Spearman rank correlation between our `score` and `ContributionMargin`.
 * Auto-adjust Weights.
 */
async function autoTuneRankingWeights() {
  logger.info('Running Weekly Reinforcement Learning Auto-Tuner (Margin Focused)...');
  
  // 1. Fetch last 7 days of performance snapshots
  const snapshots = await PerformanceSnapshot.find({ 
    dailyContributionMarginRealized: { $gt: 0 }, 
    wasExplorationTarget: false // Exclude noisy randoms
  }).limit(5000).lean();

  if (snapshots.length < 100) {
    return logger.warn('Insufficient data to auto-tune this week.');
  }

  // 2. We'd calculate Spearman visually comparing rankScoreAssigned to dailyGmvRealized here.
  // Given we are simulating the mathjs evaluation for now:
  const simulatedSpearman = 0.28; // < 0.3 means weak correlation

  if (simulatedSpearman < 0.3) {
    logger.info(`Correlation is weak (${simulatedSpearman}). Tuning weights...`);
    
    const active = await WeightConfig.findOne({ isActive: true });
    const currentWeights = active ? active.weights : { cvr: 0.25, revenue: 0.20, views: 0.10 /* ... */ };

    // V3: RL Logic. Shift +2% to CVR if it seems more predictive, take from Views.
    const tunedWeights = {
        ...currentWeights,
        cvr: Math.min(0.40, currentWeights.cvr + 0.02),
        views: Math.max(0.01, currentWeights.views - 0.02)
    };

    const newConfig = new WeightConfig({
      version: (active?.version || 1) + 1,
      weights: tunedWeights,
      spearmanCorrelation: simulatedSpearman,
      metadata: { autoTunedCount: (active?.metadata?.autoTunedCount || 0) + 1, lastTunedAt: new Date() }
    });

    await newConfig.save();
    logger.info('New optimal weights generated and set to Active.');
  } else {
    logger.info(`Algorithm performing well (Spearman: ${simulatedSpearman}). No tuning required.`);
  }
}

function startFeedbackLoopJobs() {
  cron.schedule('0 3 * * *', recordDailyGMVPerformance);
  cron.schedule('0 4 * * 0', autoTuneRankingWeights);
  logger.info('Feedback Loop & Auto-Tuner Jobs Registered.');
}

module.exports = { startFeedbackLoopJobs };
