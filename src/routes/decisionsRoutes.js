'use strict';

const express = require('express');
const router = express.Router();
const DecisionLog = require('../models/DecisionLog');
const requireAuth = require('../middleware/auth');
const { runOptimizationEngine } = require('../jobs/optimizationJob');

router.use(requireAuth);

/**
 * GET /api/decisions/latest
 * Return the generated business optimization insights for admin dashboards.
 */
router.get('/latest', async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 50;
    const skip = (page - 1) * limit;

    const filter = {};
    if (req.query.status) filter.status = req.query.status.toUpperCase();
    if (req.query.type) filter.decisionType = req.query.type.toUpperCase();

    const [decisions, total] = await Promise.all([
      DecisionLog.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      DecisionLog.countDocuments(filter)
    ]);

    res.json({
      success: true,
      meta: { total, page, pages: Math.ceil(total / limit) },
      data: decisions
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/decisions/trigger
 * Manually force the Optimization Engine to re-evaluate the catalog.
 */
router.post('/trigger', async (req, res, next) => {
    try {
        // Runs async in background
        runOptimizationEngine();
        res.status(202).json({ success: true, message: 'Optimization Engine Evaluation Started.' });
    } catch (error) {
        next(error);
    }
});

module.exports = router;
