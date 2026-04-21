'use strict';

const { z } = require('zod');

/**
 * Zod schema for required environment variables.
 * The app will throw at startup if any required var is missing or invalid.
 */
const envSchema = z.object({
  NODE_ENV:    z.enum(['development', 'production', 'test']).default('development'),
  PORT:        z.string().default('5000'),
  API_SECRET_KEY: z.string().min(12, 'API_SECRET_KEY must be at least 12 characters'),

  // Database & Caching
  MONGO_URI: z.string().url('MONGO_URI must be a valid URL'),
  REDIS_URI: z.string().url('REDIS_URI must be a valid REDIS URL'),

  // GA4
  GA4_PROPERTY_ID:               z.string().min(1),
  GOOGLE_APPLICATION_CREDENTIALS: z.string().min(1),
  GA4_LOOKBACK_DAYS:             z.string().default('30'),

  // Ranking weights
  WEIGHT_CONVERSION_RATE: z.string().default('0.25'),
  WEIGHT_REVENUE:         z.string().default('0.20'),
  WEIGHT_UNITS_SOLD:      z.string().default('0.15'),
  WEIGHT_ADD_TO_CART_RATE:z.string().default('0.10'),
  WEIGHT_VIEWS:           z.string().default('0.10'),
  WEIGHT_RATING:          z.string().default('0.08'),
  WEIGHT_REVIEW_COUNT:    z.string().default('0.05'),
  WEIGHT_RETURN_RATE:     z.string().default('0.05'),
  WEIGHT_STOCK_LEVEL:     z.string().default('0.02'),

  // Scoring rules
  NEW_ARRIVAL_DAYS:              z.string().default('14'),
  NEW_ARRIVAL_BOOST:             z.string().default('0.05'),
  HIGH_RETURN_RATE_THRESHOLD:    z.string().default('0.30'),
  HIGH_RETURN_RATE_PENALTY:      z.string().default('0.10'),

  // Jumia (optional — not required until credentials available)
  JUMIA_MARKET:       z.string().default('ng'),
  JUMIA_API_BASE_URL: z.string().optional(),
  JUMIA_API_KEY:      z.string().optional(),
  JUMIA_SELLER_ID:    z.string().optional(),
  JUMIA_RATE_LIMIT_RPS: z.string().default('10'),

  // Cron
  CRON_SCHEDULE: z.string().default('0 2 * * *'),
});

let _parsed = null;

function validateEnv() {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  • ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Environment validation failed:\n${issues}`);
  }
  _parsed = result.data;
  return _parsed;
}

/** Returns the validated + typed env object. */
function getEnv() {
  if (!_parsed) validateEnv();
  return _parsed;
}

module.exports = { validateEnv, getEnv };
