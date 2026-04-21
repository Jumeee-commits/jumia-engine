'use strict';

const express = require('express');
const helmet  = require('helmet');
const cors    = require('cors');
const rateLimit = require('express-rate-limit');

const rankingRoutes = require('./routes/rankingRoutes');
const decisionsRoutes = require('./routes/decisionsRoutes');
const healthRoutes  = require('./routes/healthRoutes');
const adminRoutes = require('./routes/adminRoutes');
const errorHandler  = require('./middleware/errorHandler');
const logger        = require('./utils/logger');

/**
 * Express application factory.
 * Separated from server.js so it can be imported in tests
 * without binding to a port.
 */
function createApp() {
  const app = express();

  // ── Security headers ────────────────────────────────────────
  app.use(helmet());

  // ── CORS ────────────────────────────────────────────────────
  app.use(cors({
    origin: process.env.ALLOWED_ORIGINS?.split(',') || '*',
    methods: ['GET', 'POST'],
  }));

  // ── Body parsing ────────────────────────────────────────────
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false }));

  // ── Request logging ─────────────────────────────────────────
  app.use((req, _res, next) => {
    logger.info(`${req.method} ${req.originalUrl}`, {
      ip: req.ip,
      ua: req.headers['user-agent'],
    });
    next();
  });

  // ── API rate limiting ────────────────────────────────────────
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, error: 'Too many requests, slow down.' },
  });
  app.use('/api', limiter);

  // ── Routes ──────────────────────────────────────────────────
  app.use('/health',       healthRoutes);
  app.use('/api/ranking',  rankingRoutes);
  app.use('/api/decisions', decisionsRoutes);
  app.use('/api/admin', adminRoutes);

  // ── 404 handler ─────────────────────────────────────────────
  app.use((_req, res) => {
    res.status(404).json({ success: false, error: 'Route not found' });
  });

  // ── Centralised error handler ────────────────────────────────
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
