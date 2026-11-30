import mongoose from 'mongoose';
import { DEMAND_STATES } from './PriceConfig.js';

const demandEventSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
      index: true,
    },
    demandState: {
      type: String,
      enum: DEMAND_STATES,
      required: true,
    },
    previousDemandState: {
      type: String,
      enum: DEMAND_STATES,
      default: 'NORMAL',
    },
    purchaseCount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    bottlesSold: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    availableInventory: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    salesVelocity: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    currentPrice: {
      type: Number,
      required: true,
      min: 1,
    },
    evaluationWindowMinutes: {
      type: Number,
      required: true,
      min: 1,
    },
    evaluatedBy: {
      type: String,
      enum: ['SYSTEM_CRON', 'ORDER_EVENT', 'INVENTORY_EVENT', 'OWNER_MANUAL'],
      default: 'SYSTEM_CRON',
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

demandEventSchema.index({ productId: 1, createdAt: -1 });

const DemandEvent = mongoose.model('DemandEvent', demandEventSchema);

export default DemandEvent;
