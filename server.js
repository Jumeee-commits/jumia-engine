'use strict';

require('dotenv').config();
const { validateEnv } = require('./src/config/env');
const connectDB = require('./src/config/db');
const { startRankingJob } = require('./src/jobs/rankingJob');
const { startSyncWorker } = require('./src/workers/jumiaSyncWorker');
const { startFeedbackLoopJobs } = require('./src/jobs/feedbackLoopJob');
const { startOptimizationJobs } = require('./src/jobs/optimizationJob');
const createApp = require('./src/app');
const logger = require('./src/utils/logger');

// ── Validate environment variables first (fail fast) ─────────
validateEnv();

const PORT = process.env.PORT || 5000;

(async () => {
  try {
    // Connect to MongoDB
    await connectDB();

    // Boot Express
    const app = createApp();

    const server = app.listen(PORT, () => {
      logger.info(`🚀 Ranking Engine API running on port ${PORT} [${process.env.NODE_ENV}]`);
    });

    // Start background processes
    startRankingJob();
    startSyncWorker();
    startFeedbackLoopJobs();
    startOptimizationJobs();

    // ── Graceful shutdown ────────────────────────────────────
    const shutdown = (signal) => {
      logger.info(`${signal} received — shutting down gracefully`);
      server.close(() => {
        logger.info('HTTP server closed');
        process.exit(0);
      });
      // Force exit if server hasn't closed within 10s
      setTimeout(() => process.exit(1), 10_000);
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT',  () => shutdown('SIGINT'));

    process.on('unhandledRejection', (reason) => {
      logger.error('Unhandled Rejection', { reason });
      process.exit(1);
    });
  } catch (err) {
    logger.error('Fatal startup error', { error: err.message });
    process.exit(1);
  }
})();
