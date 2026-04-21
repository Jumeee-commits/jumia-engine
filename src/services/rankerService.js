'use strict';

const logger = require('../utils/logger');

/**
 * Sorts products by score descending and assigns them into Tiers.
 * TIER_1: Top 20%
 * TIER_2: Next 30% (20-50)
 * TIER_3: Next 30% (50-80)
 * TIER_4: Bottom 20%
 * 
 * Products with score === 0 (e.g. out of stock) are forced to TIER_4.
 * 
 * @param {Array<Object>} scoredData 
 * @returns {Array<Object>}
 */
function assignRanksAndTiers(scoredData) {
  logger.info(`Assigning ranks and tiers for ${scoredData.length} items...`);

  if (scoredData.length === 0) return [];

  // Sort descending by score
  const sorted = [...scoredData].sort((a, b) => b.score - a.score);

  // Group to distinct arrays for tier distribution math
  // We exclude 0-score items from the percentile calculation because 
  // they are automatically TIER_4
  const eligibleItems = sorted.filter(item => item.score > 0);
  const zeroItems = sorted.filter(item => item.score <= 0);

  const totalEligible = eligibleItems.length;

  const t1Limit = Math.ceil(totalEligible * 0.20);
  const t2Limit = Math.ceil(totalEligible * 0.50);
  const t3Limit = Math.ceil(totalEligible * 0.80);

  const tieredEligible = eligibleItems.map((item, index) => {
    let tier = 'TIER_4';
    if (index < t1Limit) {
      tier = 'TIER_1';
    } else if (index < t2Limit) {
      tier = 'TIER_2';
    } else if (index < t3Limit) {
      tier = 'TIER_3';
    }

    return { ...item, tier };
  });

  const tieredZero = zeroItems.map(item => ({ ...item, tier: 'TIER_4' }));

  // Apply Manual Overrides
  const finalResults = [...tieredEligible, ...tieredZero].map(item => {
    if (item.db && item.db.manualOverride && item.db.manualOverride.tier) {
      return { ...item, tier: item.db.manualOverride.tier };
    }
    return item;
  });

  return finalResults;
}

module.exports = { assignRanksAndTiers };
