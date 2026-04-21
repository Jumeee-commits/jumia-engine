'use strict';

const logger = require('../utils/logger');

/**
 * Min-Max normalization for an array of numbers.
 * Scales values to [0, 1].
 */
function normalizeValues(values) {
  if (values.length === 0) return [];
  const max = Math.max(...values);
  const min = Math.min(...values);

  if (max === min) {
    return values.map(() => 0.5);
  }

  return values.map(v => (v - min) / (max - min));
}

/**
 * Applies Laplace smoothing to Conversion Rate (simplistic Wilson approximation)
 * CVR = (purchases + pseudoPurchases) / (views + pseudoViews)
 * Penalizes 1/1 100% CVR errors.
 */
function laplaceSmoothedCvr(purchases, views, pseudoPurchases = 2, pseudoViews = 10) {
  return (purchases + pseudoPurchases) / (views + pseudoViews);
}

/**
 * Absolute thresholding for negative metrics to prevent Min-Max bias.
 * e.g., if max historical return rate expected is 15%, map everything above to 0.
 */
function clipNegativeMetric(value, maxThreshold = 0.15) {
  if (value >= maxThreshold) return 0;
  // Invert it: 0% return -> 1.0 score, 15% return -> 0.0 score
  return 1 - (value / maxThreshold);
}

/**
 * Takes merged GA4+Mongo data and normalises each metric dimension 
 * across the entire dataset to a [0, 1] scale using Log Smoothing.
 */
function normalizeMetrics(combinedData) {
  logger.info(`Starting normalisation for ${combinedData.length} items (V2 Algorithm)...`);

  if (combinedData.length === 0) return [];

  // V2: Add Math.log1p for Whale reduction on unbounded absolute metrics
  const vectors = {
    views: combinedData.map(d => Math.log1p(d.ga4.views)),
    cvr: combinedData.map(d => laplaceSmoothedCvr(d.ga4.purchases, d.ga4.views)),
    revenue: combinedData.map(d => Math.log1p(Math.max(d.ga4.revenue, d.db.revenue30d))),
    unitsSold: combinedData.map(d => Math.log1p(Math.max(d.ga4.purchases, d.db.unitsSold30d))),
    // ATC is inherently bounded [0, 1], so log is unnecessary
    atcRate: combinedData.map(d => d.ga4.atcRate),
    rating: combinedData.map(d => d.db.rating),
    reviewCount: combinedData.map(d => Math.log1p(d.db.reviewCount)),
    stockLevel: combinedData.map(d => Math.log1p(d.db.stockLevel)),
  };

  const normViews = normalizeValues(vectors.views);
  const normAtcRate = normalizeValues(vectors.atcRate);
  const normCvr = normalizeValues(vectors.cvr);
  const normRevenue = normalizeValues(vectors.revenue);
  const normUnitsSold = normalizeValues(vectors.unitsSold);
  const normRating = normalizeValues(vectors.rating);
  const normReviewCount = normalizeValues(vectors.reviewCount);
  const normStockLevel = normalizeValues(vectors.stockLevel);

  return combinedData.map((item, index) => {
    // V2: Absolute threshold for return rate instead of min-max array mapping
    const normReturnRate = clipNegativeMetric(item.db.returnRate30d, 0.15);

    return {
      ...item,
      normalized: {
        views: normViews[index],
        atcRate: normAtcRate[index],
        cvr: normCvr[index],
        revenue: normRevenue[index],
        unitsSold: normUnitsSold[index],
        rating: normRating[index],
        reviewCount: normReviewCount[index],
        returnRate: normReturnRate,
        stockLevel: normStockLevel[index],
      }
    };
  });
}

module.exports = { normalizeMetrics };
