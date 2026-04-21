'use strict';

const mongoose = require('mongoose');

// Tracks business logic decisions made by the Optimization Engine
const decisionLogSchema = new mongoose.Schema(
  {
    sku: {
      type: String,
      required: true,
      index: true,
    },
    decisionType: {
      type: String,
      enum: [
        'FLAG_VELOCITY_DROP', 
        'ACTION_DISCOUNT_REQUIRED', 
        'ACTION_PAUSE_SPONSORED_ADS', 
        'ACTION_PITCH_SPONSORED_ADS'
      ],
      required: true,
    },
    rationale: {
      type: String,
      required: true, // e.g. "CVR is 9% but views under 100 per week. Ignite Ads."
    },
    metricsSnapshot: {
      type: mongoose.Schema.Types.Mixed, // Quick context dump
    },
    status: {
      type: String,
      enum: ['PENDING_APPROVAL', 'APPLIED', 'REJECTED', 'IGNORED'],
      default: 'PENDING_APPROVAL',
    },
    approvedBy: {
      type: String, // User ID or 'AUTO_ENGINE'
    }
  },
  {
    timestamps: true,
  }
);

decisionLogSchema.index({ decisionType: 1, status: 1 });

module.exports = mongoose.model('DecisionLog', decisionLogSchema);
