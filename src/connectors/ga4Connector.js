'use strict';

const { getGA4Client } = require('../config/ga4');
const { getEnv } = require('../config/env');
const logger = require('../utils/logger');

/**
 * Fetches product performance data from GA4 securely handling API pagination.
 */
async function fetchGA4ProductMetrics() {
  const env = getEnv();
  const propertyId = env.GA4_PROPERTY_ID;
  const lookbackDays = env.GA4_LOOKBACK_DAYS;

  const metricsToFetch = [
    { name: 'itemViews' },
    { name: 'addToCarts' },
    { name: 'ecommercePurchases' },
    { name: 'itemRevenue' }
  ];

  const client = getGA4Client();
  const skuMap = new Map();
  
  let offset = 0;
  const limit = 10000; // GA4 Max Rows per request
  let hasMore = true;

  logger.info(`Fetching GA4 product metrics for the last ${lookbackDays} days with pagination...`);

  try {
    while (hasMore) {
      const [response] = await client.runReport({
        property: `properties/${propertyId}`,
        dateRanges: [{ startDate: `${lookbackDays}daysAgo`, endDate: 'today' }],
        dimensions: [{ name: 'itemId' }],
        metrics: metricsToFetch,
        limit,
        offset,
        dimensionFilter: {
          filter: {
            fieldName: 'itemId',
            stringFilter: {
              matchType: 'FULL_REGEXP',
              value: '.+',
            }
          }
        }
      });

      if (!response.rows || response.rows.length === 0) {
        hasMore = false;
        break;
      }

      response.rows.forEach(row => {
        const sku = row.dimensionValues[0].value;
        const views = parseInt(row.metricValues[0].value, 10) || 0;
        const atc = parseInt(row.metricValues[1].value, 10) || 0;
        const purchases = parseInt(row.metricValues[2].value, 10) || 0;
        const revenue = parseFloat(row.metricValues[3].value) || 0;

        const atcRate = views > 0 ? atc / views : 0;
        
        // Removed CVR tracking here because V2 Laplace smoothing handles
        // CV rate calculation directly in normalizerService
        skuMap.set(sku, { views, atc, atcRate, purchases, revenue });
      });

      // Pagination check
      const totalRows = response.rowCount || 0;
      offset += limit;
      
      if (offset >= totalRows) {
        hasMore = false;
      }
    }

    logger.info(`Successfully fetched GA4 metrics for ${skuMap.size} unique SKUs (V2 paginated).`);
    return skuMap;

  } catch (error) {
    logger.error('GA4 Connector failed fetching metrics', { error: error.message });
    return new Map(); 
  }
}

module.exports = { fetchGA4ProductMetrics };
