'use strict';

const cron = require('node-cron');
const { fetchCatalogData } = require('../connectors/mongoConnector');
const { fetchGA4ProductMetrics } = require('../connectors/ga4Connector');
const { evaluateSkuBusinessRules } = require('../services/optimizationService');
const DecisionLog = require('../models/DecisionLog');
const logger = require('../utils/logger');

let isOptimizationRunning = false;

/**
 * BI-WEEKLY JOB: Evaluate entire catalog against Jumia Specific Optimization logic.
 */
async function runOptimizationEngine() {
  if (isOptimizationRunning) return;
  isOptimizationRunning = true;
  logger.info('Starting V3 Decision Engine (Promotions, Ads, Velocity, Friction)...');

  try {
    const [dbProducts, ga4Map] = await Promise.all([
      fetchCatalogData(),
      fetchGA4ProductMetrics(),
    ]);

    let totalDecisions = 0;
    const batchDecisions = [];

    // In a real DB, you'd pull historical 7d/14d sales vectors. 
    // We mock the historical arrays here for the heuristic evaluator.
    for (const product of dbProducts) {
      const ga4Data = ga4Map.get(product.sku) || { views: 0, atcRate: 0, purchases: 0, revenue: 0 };
      
      const assumedAvgDaily = (product.unitsSold30d || 0) / 30;
      const mockHistoricalData = {
        salesLast7Days: Math.floor(assumedAvgDaily * 7 * (0.5 + Math.random())), // random variance
        salesPrev7Days: Math.floor(assumedAvgDaily * 7),
        avgDailySales30d: assumedAvgDaily,
      };

      const decisions = evaluateSkuBusinessRules(product, ga4Data, mockHistoricalData);
      
      if (decisions.length > 0) {
        decisions.forEach(d => {
          batchDecisions.push({
            sku: product.sku,
            decisionType: d.decisionType,
            rationale: d.rationale,
            metricsSnapshot: {
              views: ga4Data.views,
              stock: product.stockLevel,
              avgDaily: assumedAvgDaily.toFixed(2)
            }
          });
        });
      }
    }

    if (batchDecisions.length > 0) {
      await DecisionLog.insertMany(batchDecisions);
      totalDecisions = batchDecisions.length;
      logger.info(`Decision Engine generated ${totalDecisions} actionable business insights.`);
    } else {
      logger.info('Decision Engine complete. No actionable insights triggered today.');
    }
  } catch (err) {
    logger.error('Optimization Engine Failed', { error: err.message });
  } finally {
    isOptimizationRunning = false;
  }
}

function startOptimizationJobs() {
  // Run every Tuesday and Friday at 5:00 AM
  cron.schedule('0 5 * * 2,5', runOptimizationEngine);
  logger.info('Optimization Decision Engine Job Registered (Tue/Fri).');
}

module.exports = { startOptimizationJobs, runOptimizationEngine };
