'use strict';

const express = require('express');
const router = express.Router();
const Product = require('../models/Product');
const WeightConfig = require('../models/WeightConfig');
const requireAuth = require('../middleware/auth');
const logger = require('../utils/logger');

// Protect all admin routes
router.use(requireAuth);

/**
 * GET /api/admin/weights
 * Fetch the currently active ranking weights.
 */
router.get('/weights', async (req, res, next) => {
  try {
    const config = await WeightConfig.findOne({ isActive: true }).lean();
    res.json({
      success: true,
      data: config ? config.weights : null
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /api/admin/weights
 * Update ranking weights and create a new version.
 */
router.put('/weights', async (req, res, next) => {
  try {
    const { weights } = req.body;
    
    if (!weights) {
      return res.status(400).json({ success: false, error: 'Weights are required' });
    }

    const lastConfig = await WeightConfig.findOne().sort({ version: -1 });
    const newVersion = lastConfig ? lastConfig.version + 1 : 1;

    const newConfig = new WeightConfig({
      weights,
      version: newVersion,
      isActive: true
    });

    await newConfig.save();

    res.json({
      success: true,
      message: `Weights updated to version ${newVersion}`,
      data: newConfig
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PATCH /api/admin/products/:sku/override
 * Manually override a product's tier.
 */
router.patch('/products/:sku/override', async (req, res, next) => {
  try {
    const { sku } = req.params;
    const { tier, reason } = req.body;

    const product = await Product.findOne({ sku });
    if (!product) {
      return res.status(404).json({ success: false, error: 'Product not found' });
    }

    product.manualOverride = {
      tier: tier || null,
      reason: reason || '',
      updatedAt: new Date()
    };

    await product.save();

    res.json({
      success: true,
      message: `Manual override applied for ${sku}`,
      data: product
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/admin/stats
 * Overview stats for the dashboard.
 */
router.get('/stats', async (req, res, next) => {
  try {
    const [totalProducts, tierDistribution] = await Promise.all([
      Product.countDocuments({}),
      Product.aggregate([
        { $group: { _id: '$latestTier', count: { $sum: 1 } } }
      ])
    ]);

    const dist = {};
    tierDistribution.forEach(d => dist[d._id] = d.count);

    res.json({
      success: true,
      data: {
        totalProducts,
        tierDistribution: dist
      }
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
