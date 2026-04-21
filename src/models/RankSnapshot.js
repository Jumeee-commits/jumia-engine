'use strict';

const mongoose = require('mongoose');

// Schema to store historical records of ranking runs
const rankSnapshotSchema = new mongoose.Schema(
  {
    jobId: {
      type: String,
      required: true,
      index: true,
    },
    executionDate: {
      type: Date,
      default: Date.now,
      index: true,
    },
    totalSkusProcessed: {
      type: Number,
      default: 0,
    },
    tierDistribution: {
      TIER_1: { type: Number, default: 0 },
      TIER_2: { type: Number, default: 0 },
      TIER_3: { type: Number, default: 0 },
      TIER_4: { type: Number, default: 0 },
    },
    // Top 10 SKUs for quick preview without joining the full item list
    topSkusList: [
      {
        sku: String,
        score: Number,
      }
    ],
    status: {
      type: String,
      enum: ['SUCCESS', 'PARTIAL', 'FAILED'],
      default: 'SUCCESS',
    },
    errorMessage: {
      type: String,
    },
    weightsApplied: {
      type: Map,
      of: Number,
    }
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('RankSnapshot', rankSnapshotSchema);
