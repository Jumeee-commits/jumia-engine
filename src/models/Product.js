'use strict';

const mongoose = require('mongoose');

// Schema for Jumia Product/SKU catalog
const productSchema = new mongoose.Schema(
  {
    sku: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
    },
    price: {
      type: Number,
      required: true,
      default: 0,
    },
    category: {
      type: String,
      index: true,
    },
    brand: {
      type: String,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
    
    // Inventory and internal sales metrics
    stockLevel: {
      type: Number,
      default: 0,
    },
    unitsSold30d: {
      type: Number,
      default: 0,
    },
    revenue30d: {
      type: Number,
      default: 0,
    },
    returnRate30d: {
      type: Number,
      default: 0,
    },
    discountRate: {
      type: Number,
      default: 0, // e.g. 0.15 for 15% off
    },
    // V3: Margin Tracking
    cogs: {
      type: Number,
      default: 0,
    },
    commissionRate: {
      type: Number,
      default: 0.15, // Jumia standard 15% assumption
    },
    rating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    reviewCount: {
      type: Number,
      default: 0,
    },

    // Latest Ranking Data (calculated by engine)
    latestScore: {
      type: Number,
      default: 0,
    },
    latestTier: {
      type: String,
      enum: ['TIER_1', 'TIER_2', 'TIER_3', 'TIER_4', 'UNRANKED'],
      default: 'UNRANKED',
    },
    lastRankedAt: {
      type: Date,
    },

    // Jumia API Status
    jumiaStatus: {
      featured: { type: Boolean, default: false },
      boosted: { type: Boolean, default: false },
      visibility: { type: String, default: 'normal' }, // normal, reduced
      lastSyncedAt: Date,
    },

    // Manual Overrides
    manualOverride: {
      tier: { 
        type: String, 
        enum: ['TIER_1', 'TIER_2', 'TIER_3', 'TIER_4', 'UNRANKED', null],
        default: null 
      },
      reason: { type: String },
      updatedAt: { type: Date }
    }
  },
  {
    timestamps: true, // adds createdAt, updatedAt
  }
);

// Virtual property to check if product is new
productSchema.virtual('isNewArrival').get(function() {
  const env = require('../config/env').getEnv();
  const arrivalThresholdDays = parseInt(env.NEW_ARRIVAL_DAYS, 10);
  const diffTime = Math.abs(new Date() - this.createdAt);
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 
  return diffDays <= arrivalThresholdDays;
});

// V2: Add compound index for fast queries sorting by score ordered within tiers
productSchema.index({ latestTier: 1, latestScore: -1 });

// SEARCH INDEX: Support fast filtering by SKU or Name
productSchema.index({ sku: 1 });
productSchema.index({ name: 'text' });

module.exports = mongoose.model('Product', productSchema);
