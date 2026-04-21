'use strict';

const mongoose = require('mongoose');

// Schema to audit API calls made to Jumia Seller Center
const syncLogSchema = new mongoose.Schema(
  {
    jobId: {
      type: String,
      required: true,
      index: true, // links to RankSnapshot
    },
    sku: {
      type: String,
      required: true,
      index: true,
    },
    action: {
      type: String,  // e.g. "UPDATE_BOOST", "REDUCE_VISIBILITY"
      required: true,
    },
    payloadSent: {
      type: mongoose.Schema.Types.Mixed,
    },
    status: {
      type: String,
      enum: ['PENDING', 'SUCCESS', 'FAILED'],
      default: 'PENDING',
    },
    responseCode: {
      type: Number,
    },
    responseMessage: {
      type: String,
    },
    retryCount: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('SyncLog', syncLogSchema);
