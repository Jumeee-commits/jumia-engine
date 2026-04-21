'use strict';

const WeightConfig = require('../models/WeightConfig');
const { getEnv } = require('../config/env');
const logger = require('../utils/logger');

const FALLBACK_WEIGHTS = {
    cvr: 0.25, revenue: 0.20, unitsSold: 0.15, atcRate: 0.10,
    views: 0.10, rating: 0.08, reviewCount: 0.05, returnRate: 0.05, stockLevel: 0.02
};

async function getActiveWeights() {
  try {
    const config = await WeightConfig.findOne({ isActive: true }).lean();
    if (config && config.weights) return config.weights;
  } catch (err) {
    logger.error('Failed to load DB weights, using fallback.', { err: err.message });
  }
  return FALLBACK_WEIGHTS;
}

/**
 * Calculates final weighted score with Epsilon-Greedy Exploration.
 */
async function calculateScores(normalizedData) {
  const env = getEnv();
  const weights = await getActiveWeights();

  const newArrivalBoost = parseFloat(env.NEW_ARRIVAL_BOOST);
  const highReturnThreshold = parseFloat(env.HIGH_RETURN_RATE_THRESHOLD);
  const highReturnPenalty = parseFloat(env.HIGH_RETURN_RATE_PENALTY);

  logger.info(`Calculating scores using weights from DB:`, weights);

  return normalizedData.map(item => {
    // 1. Base rule
    if (item.db.stockLevel <= 0) {
      return { ...item, score: 0, wasExplorationTarget: false };
    }

    // 2. V3 Reinforcement Learning: Epsilon-Greedy Exploration
    // 5% chance to artificially blast a low-view item to the top to gather CVR/GMV data
    let wasExplorationTarget = false;
    const isObscure = item.db.reviewCount < 5 || item.ga4.views < 50;
    
    if (isObscure && Math.random() < 0.05) {
      wasExplorationTarget = true;
      return { ...item, score: 0.95, wasExplorationTarget }; // Force Tier 1
    }

    // 3. Mathematical Dot Product
    const norm = item.normalized;
    let baseScore = 
      (norm.cvr * weights.cvr) +
      (norm.revenue * weights.revenue) +
      (norm.unitsSold * weights.unitsSold) +
      (norm.atcRate * weights.atcRate) +
      (norm.views * weights.views) +
      (norm.rating * weights.rating) +
      (norm.reviewCount * weights.reviewCount) +
      (norm.returnRate * weights.returnRate) + 
      (norm.stockLevel * weights.stockLevel);

    // 4. Manual Boosts
    if (item.db.isNewArrival) baseScore += newArrivalBoost;
    if (item.db.returnRate30d > highReturnThreshold) baseScore -= highReturnPenalty;

    const finalScore = Math.max(0, Math.min(1, baseScore));
    return { ...item, score: finalScore, wasExplorationTarget };
  });
}

module.exports = { calculateScores, getActiveWeights };
