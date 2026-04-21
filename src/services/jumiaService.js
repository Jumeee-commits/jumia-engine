'use strict';

const axios = require('axios');
const axiosRetry = require('axios-retry').default;
const { getEnv } = require('../config/env');
const logger = require('../utils/logger');
const SyncLog = require('../models/SyncLog');

let client = null;

function getJumiaClient() {
  if (client) return client;

  const env = getEnv();

  // Not strictly configuring Jumia creds yet as instructed
  const baseURL = env.JUMIA_API_BASE_URL || 'https://sandbox.sellercenter.jumia.com.ng/api';
  const apiKey = env.JUMIA_API_KEY || 'sandbox_key';
  
  client = axios.create({ baseURL });
  
  // Set up exponential backoff retry for network errors or rate limit (429)
  axiosRetry(client, { 
    retries: 3, 
    retryDelay: axiosRetry.exponentialDelay,
    retryCondition: (error) => {
        return axiosRetry.isNetworkOrIdempotentRequestError(error) || error.response?.status === 429;
    }
  });

  return client;
}

/**
 * Pushes updated tier status/visibility to Jumia API for a single product.
 */
async function syncProductRankToJumia(sku, tier, jobId) {
  const env = getEnv();
  // Skip if intentionally unconfigured
  if (!env.JUMIA_API_KEY) {
    logger.debug(`Skipping Jumia sync for ${sku} - Credentials not configured`);
    return { success: true, status: 'SKIPPED' };
  }

  const apiClient = getJumiaClient();

  // Business Logic: Map Tier to Jumia API payload structure (pseudo-structure)
  let visibilityPayload = {};
  switch(tier) {
    case 'TIER_1':
      visibilityPayload = { featured: true, boosted: true, visibility: 'high' };
      break;
    case 'TIER_2':
      visibilityPayload = { featured: true, boosted: false, visibility: 'normal' };
      break;
    case 'TIER_3':
      visibilityPayload = { featured: false, boosted: false, visibility: 'normal' };
      break;
    case 'TIER_4':
      visibilityPayload = { featured: false, boosted: false, visibility: 'reduced' };
      break;
    default:
      visibilityPayload = { featured: false, boosted: false, visibility: 'normal' };
  }

  // Generate audit log entry
  const logEntry = new SyncLog({
    jobId,
    sku,
    action: 'UPDATE_VISIBILITY',
    payloadSent: visibilityPayload
  });

  try {
    // This is a stubbed request based on standard Seller Center standard endpoints
    // Would need to adapt to standard Jumia XML-RPC if required by specific market
    const response = await apiClient.post('/ProductUpdate', {
      Product: {
        SellerSku: sku,
        ...visibilityPayload
      }
    });

    logEntry.status = 'SUCCESS';
    logEntry.responseCode = response.status;
    logEntry.responseMessage = 'OK';
    await logEntry.save();

    return { success: true, payload: visibilityPayload };

  } catch (error) {
    logEntry.status = 'FAILED';
    logEntry.responseCode = error.response?.status || 500;
    logEntry.responseMessage = error.message;
    await logEntry.save();

    logger.error(`Jumia API Sync Failed for SKU ${sku}`, { error: error.message });
    return { success: false, error: error.message };
  }
}

module.exports = { syncProductRankToJumia };
