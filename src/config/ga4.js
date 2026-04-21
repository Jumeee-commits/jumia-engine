'use strict';

const { BetaAnalyticsDataClient } = require('@google-analytics/data');
const { getEnv } = require('./env');
const logger = require('../utils/logger');

let analyticsClient = null;

/**
 * Initializes and returns the GA4 Data API client.
 * Relies on GOOGLE_APPLICATION_CREDENTIALS being set in the env.
 */
function getGA4Client() {
  if (analyticsClient) return analyticsClient;

  const env = getEnv();

  // The GA4 SDK automatically picks up GOOGLE_APPLICATION_CREDENTIALS
  if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    logger.warn('GA4_CLIENT: GOOGLE_APPLICATION_CREDENTIALS is not set. GA4 connector will fail.');
  }

  try {
    analyticsClient = new BetaAnalyticsDataClient();
    logger.info('GA4 Data API client initialized');
    return analyticsClient;
  } catch (error) {
    logger.error('Failed to initialize GA4 Client', { error: error.message });
    throw error;
  }
}

module.exports = { getGA4Client };
