'use strict';

const mongoose = require('mongoose');

// Tracks active weights and historical iterations
const weightConfigSchema = new mongoose.Schema(
  {
    version: {
      type: Number,
      required: true,
      default: 1,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    weights: {
      cvr: { type: Number, required: true },
      revenue: { type: Number, required: true },
      unitsSold: { type: Number, required: true },
      atcRate: { type: Number, required: true },
      views: { type: Number, required: true },
      rating: { type: Number, required: true },
      reviewCount: { type: Number, required: true },
      returnRate: { type: Number, required: true },
      stockLevel: { type: Number, required: true },
    },
    // Weekly correlation between Score and GMV
    spearmanCorrelation: {
      type: Number,
      default: null,
    },
    metadata: {
      autoTunedCount: { type: Number, default: 0 },
      lastTunedAt: { type: Date }
    }
  },
  {
    timestamps: true,
  }
);

// Auto-disable previous configs on save
weightConfigSchema.pre('save', async function (next) {
  if (this.isModified('isActive') && this.isActive) {
    await this.constructor.updateMany(
      { _id: { $ne: this._id } },
      { $set: { isActive: false } }
    );
  }
  next();
});

module.exports = mongoose.model('WeightConfig', weightConfigSchema);
