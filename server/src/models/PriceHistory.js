import mongoose from 'mongoose';
import { DEMAND_STATES } from './PriceConfig.js';

export const PRICE_CHANGE_TYPES = [
  'INITIAL',
  'AUTO_INCREASE',
  'AUTO_DECREASE',
  'MANUAL_INCREASE',
  'MANUAL_DECREASE',
  'MANUAL_PRICE_BREAK',
  'AUTO_PRICE_BREAK',
  'CONFIG_RESET',
];

const priceHistorySchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
      index: true,
    },
    previousPrice: {
      type: Number,
      required: true,
      min: 1,
    },
    newPrice: {
      type: Number,
      required: true,
      min: 1,
    },
    reason: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    changeType: {
      type: String,
      enum: PRICE_CHANGE_TYPES,
      required: true,
    },
    demandState: {
      type: String,
      enum: DEMAND_STATES,
      default: 'NORMAL',
    },
    triggeredBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

priceHistorySchema.index({ productId: 1, createdAt: -1 });

const PriceHistory = mongoose.model('PriceHistory', priceHistorySchema);

export default PriceHistory;
