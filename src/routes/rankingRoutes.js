'use strict';

const express = require('express');
const router = express.Router();
const { runRankingPipeline } = require('../jobs/rankingJob');
const Product = require('../models/Product');
const RankSnapshot = require('../models/RankSnapshot');
const requireAuth = require('../middleware/auth');
const { getRedisCacheClient } = require('../config/redis');

// Protect all operational routes with API Key requirement
router.use(requireAuth);

/**
 * POST /api/ranking/trigger
 * Manually starts the ranking algorithm run.
 */
router.post('/trigger', async (req, res, next) => {
  try {
    const result = await runRankingPipeline(true);
    
    if (result.success) {
      res.status(202).json({
        message: 'Ranking pipeline executed successfully',
        data: result
      });
    } else {
      res.status(409).json({
        message: 'Pipeline could not be run',
        error: result.message || result.error
      });
    }
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/ranking/latest
 * Returns paginated items ordered by their latest score.
 */
router.get('/latest', async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 50;
    const tier = req.query.tier ? req.query.tier.toUpperCase() : 'ALL';
    const search = req.query.search || '';
    
    // V2: Check Redis Cache First
    const cacheKey = `jumia:rankings:latest:${tier}:s:${search}:p${page}:l${limit}`;
    const cacheClient = getRedisCacheClient();
    
    const cachedData = await cacheClient.get(cacheKey);
    if (cachedData && !search) { // Only cache non-search queries for now to avoid cache pollution
      return res.json({
        success: true,
        cached: true,
        ...JSON.parse(cachedData)
      });
    }

    const skip = (page - 1) * limit;
    const filter = { latestTier: { $ne: 'UNRANKED' } };
    
    if (tier !== 'ALL') {
        filter.latestTier = tier;
    }

    if (search) {
      filter.$or = [
        { sku: { $regex: search, $options: 'i' } },
        { name: { $regex: search, $options: 'i' } }
      ];
    }

    const [products, total] = await Promise.all([
      Product.find(filter)
        .sort({ latestScore: -1 })
        .skip(skip)
        .limit(limit)
        .select('sku name latestScore latestTier lastRankedAt jumiaStatus -_id')
        .lean(),
      Product.countDocuments(filter)
    ]);

    const payload = {
      meta: { total, page, pages: Math.ceil(total / limit) },
      data: products
    };

    // V2: Save to Cache (Expire in 5 minutes)
    await cacheClient.setex(cacheKey, 300, JSON.stringify(payload));

    res.json({
      success: true,
      cached: false,
      ...payload
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/ranking/history
 * Returns paginated historical ranking snapshots.
 */
router.get('/history', async (req, res, next) => {
  try {
    const snapshots = await RankSnapshot.find()
      .sort({ executionDate: -1 })
      .limit(20) // Give recent 20 runs
      .lean();
      
    res.json({
        success: true,
        data: snapshots
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
