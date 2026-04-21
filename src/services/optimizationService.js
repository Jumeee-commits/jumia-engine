'use strict';

const getEnv = require('../config/env').getEnv;
const logger = require('../utils/logger');

/**
 * Validates a SKU against Business Optimization Rules.
 * Returns an array of decision commands if actions are required.
 *
 * @param {Object} dbProduct Pure Mongoose Product object
 * @param {Object} ga4Data { views, atcRate, purchases, revenue }
 * @param {Object} historicalData { salesLast7Days, salesPrev7Days, avgDailySales30d }
 * @returns {Array<Object>} Array of Decision objects
 */
function evaluateSkuBusinessRules(dbProduct, ga4Data, historicalData) {
  const decisions = [];
  const { salesLast7Days, salesPrev7Days, avgDailySales30d } = historicalData;

  // RULE 1: Declining Velocity (Sales dropped by >30% WoW)
  if (salesPrev7Days > 5 && salesLast7Days < (salesPrev7Days * 0.7)) {
    decisions.push({
      decisionType: 'FLAG_VELOCITY_DROP',
      rationale: `Sales crushed WoW: ${salesPrev7Days} -> ${salesLast7Days} (-30%+)`,
    });
  }

  // RULE 2: Price Friction (High traffic, extremely low CVR/ATC)
  // Assumption: People view it but bounce due to price vs competitor.
  const cvr = ga4Data.views > 0 ? ga4Data.purchases / ga4Data.views : 0;
  if (ga4Data.views > 500 && cvr < 0.005) { // < 0.5% cvr with high traffic
    decisions.push({
      decisionType: 'ACTION_DISCOUNT_REQUIRED',
      rationale: `Price Friction: SKU has massive traffic (${ga4Data.views} views) but catastrophic CVR (${(cvr*100).toFixed(2)}%). Needs 5-10% flash discount.`,
    });
  }

  // RULE 3: Stock Depth Risk (Stock Cover < 14 Days)
  let stockCoverDays = 999;
  if (avgDailySales30d > 0) {
    stockCoverDays = dbProduct.stockLevel / avgDailySales30d;
  }

  if (stockCoverDays < 14 && dbProduct.stockLevel < 50) {
    // If it's about to stock out, STOP SPENDING MONEY ON IT.
    decisions.push({
      decisionType: 'ACTION_PAUSE_SPONSORED_ADS',
      rationale: `Stock Depth Risk: Only ${Math.floor(stockCoverDays)} days of cover left (${dbProduct.stockLevel} units). Pausing ad spend to prevent out-of-stock lockout.`,
    });
  }

  // RULE 4: Advertising Candidates (Obscurity + High Organic Conversion)
  if (cvr > 0.05 && ga4Data.views < 50 && stockCoverDays > 45) {
    // Great organic product, plenty of stock, nobody knows it exists.
    decisions.push({
      decisionType: 'ACTION_PITCH_SPONSORED_ADS',
      rationale: `Underdog Alert: Incredible CVR (${(cvr*100).toFixed(2)}%) and deep stock (${stockCoverDays} days cover) but starved for traffic (${ga4Data.views} views). Ignite Funnel with Ads.`,
    });
  }

  return decisions;
}

module.exports = { evaluateSkuBusinessRules };
