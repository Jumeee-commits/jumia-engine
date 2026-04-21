'use strict';

const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');

/**
 * GET /health
 * Basic readiness and liveness probe. 
 * Checks MongoDB connection state.
 */
router.get('/', (req, res) => {
  const dbState = mongoose.connection.readyState;
  const states = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };

  const status = dbState === 1 ? 'OK' : 'ERROR';

  res.status(dbState === 1 ? 200 : 503).json({
    status,
    timestamp: new Date().toISOString(),
    services: {
      mongodb: states[dbState] || 'unknown',
    },
    uptime: process.uptime(),
  });
});

module.exports = router;
