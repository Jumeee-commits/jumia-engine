'use strict';

const mongoose = require('mongoose');

// Tracks SKU level score and GMV daily for mathematical regression testing
const performanceSnapshotSchema = new mongoose.Schema(
  {
    sku: {
      type: String,
      required: true,
      index: true,
    },
    dateString: {
      type: String, // 'YYYY-MM-DD'
      required: true,
      index: true,
    },
    // Metrics saved AT ranking time
    rankScoreAssigned: { type: Number },
    tierAssigned: { type: String },
    wasExplorationTarget: { type: Boolean, default: false },
    
    // Performance realized 24h later
    dailyGmvRealized: { type: Number, default: 0 },
    dailyContributionMarginRealized: { type: Number, default: 0 },
    dailyUnitsSold: { type: Number, default: 0 },
    dailyViews: { type: Number, default: 0 },
    
    // Derived
    cvrRealized: { type: Number, default: 0 },
  },
  {
    timestamps: true,
  }
);

// Fast compound lookup for RL extraction
performanceSnapshotSchema.index({ dateString: 1, sku: 1 }, { unique: true });

module.exports = mongoose.model('PerformanceSnapshot', performanceSnapshotSchema);
