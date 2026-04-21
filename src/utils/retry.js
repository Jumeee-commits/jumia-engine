'use strict';

const axios = require('axios');
const axiosRetry = require('axios-retry').default;

/**
 * Creates an Axios instance with automatic exponential backoff retries.
 * Useful for flaky external APIs (like Jumia's).
 */
function createRetryableClient(config = {}) {
  const client = axios.create(config);

  axiosRetry(client, {
    retries: 3,
    retryDelay: axiosRetry.exponentialDelay,
    // Retry on 5xx, or network errors, or 429 Too Many Requests
    retryCondition: (error) => {
      return (
        axiosRetry.isNetworkOrIdempotentRequestError(error) ||
        error.response?.status === 429
      );
    },
  });

  return client;
}

module.exports = { createRetryableClient };
