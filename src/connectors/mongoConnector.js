'use strict';

const Product = require('../models/Product');
const logger = require('../utils/logger');

/**
 * Fetches active products and their intrinsic/sales data from MongoDB.
 * @returns {Promise<Array<Object>>} Array of product documents
 */
async function fetchCatalogData() {
  logger.info('Fetching product catalog and historical data from MongoDB...');
  
  try {
    // Usually, we only rank products that are "active" in our system
    // We lean on Mongoose 'lean' for faster reading since we just need data objects
    const products = await Product.find({})
      .lean()
      .exec();

    logger.info(`Fetched ${products.length} products from MongoDB.`);
    return products;
  } catch (error) {
    logger.error('Failed fetching data from MongoDB', { error: error.message });
    throw error; // Let the job fail if the internal DB is unreachable
  }
}

module.exports = { fetchCatalogData };
