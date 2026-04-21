'use strict';

const mongoose = require('mongoose');
const logger   = require('../utils/logger');

const MAX_RETRIES  = 5;
const RETRY_DELAY_MS = 5000;

let retryCount = 0;

async function connectDB() {
  const uri = process.env.MONGO_URI;

  mongoose.connection.on('connected', () =>
    logger.info('MongoDB connection established'));

  mongoose.connection.on('disconnected', () => {
    logger.warn('MongoDB disconnected — attempting reconnect...');
    scheduleReconnect();
  });

  mongoose.connection.on('error', (err) =>
    logger.error('MongoDB connection error', { error: err.message }));

  await attemptConnect(uri);
}

async function attemptConnect(uri) {
  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 8000,
      socketTimeoutMS: 45000,
    });
    retryCount = 0; // reset on success
  } catch (err) {
    logger.error('MongoDB initial connection failed', { error: err.message });
    scheduleReconnect(uri);
  }
}

function scheduleReconnect(uri) {
  if (retryCount >= MAX_RETRIES) {
    logger.error(`MongoDB: max retries (${MAX_RETRIES}) reached. Exiting.`);
    process.exit(1);
  }
  retryCount++;
  const delay = RETRY_DELAY_MS * retryCount;
  logger.info(`Retrying MongoDB connection in ${delay / 1000}s (attempt ${retryCount}/${MAX_RETRIES})`);
  setTimeout(() => attemptConnect(uri || process.env.MONGO_URI), delay);
}

module.exports = connectDB;
