import mongoose from 'mongoose';

export const DEMAND_STATES = ['HIGH', 'NORMAL', 'LOW'];

const priceConfigSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
      unique: true,
    },
    initialPrice: {
      type: Number,
      required: true,
      min: [1, 'Initial price must be at least ₹1'],
      default: 25,
    },
    minPrice: {
      type: Number,
      required: true,
      min: [1, 'Minimum price must be at least ₹1'],
      default: 25,
    },
    maxPrice: {
      type: Number,
      required: true,
      min: [1, 'Maximum price must be at least ₹1'],
      default: 35,
    },
    increaseAmount: {
      type: Number,
      required: true,
      min: [0.5, 'Increase amount must be positive'],
      default: 2,
    },
    decreaseAmount: {
      type: Number,
      required: true,
      min: [0.5, 'Decrease amount must be positive'],
      default: 1,
    },
    evaluationWindowMinutes: {
      type: Number,
      required: true,
      min: [1, 'Evaluation window must be at least 1 minute'],
      default: 15,
    },
    salesThreshold: {
      type: Number,
      required: true,
      min: [1, 'Order threshold must be at least 1 order'],
      default: 10,
    },
    lowDemandThreshold: {
      type: Number,
      required: true,
      min: [0, 'Low demand threshold cannot be negative'],
      default: 2,
    },
    lowStockThreshold: {
      type: Number,
      required: true,
      min: [0, 'Low stock threshold cannot be negative'],
      default: 10,
    },
    autoPriceBreak: {
      type: Boolean,
      default: false,
    },
    autoBreakOnMax: {
      type: Boolean,
      default: true,
    },
    manualPriceBreak: {
      type: Boolean,
      default: true,
    },
    priceBreakTarget: {
      type: Number,
      required: true,
      min: [1, 'Price break target must be at least ₹1'],
      default: 25,
    },
    cooldownMinutes: {
      type: Number,
      required: true,
      min: [0, 'Cooldown minutes cannot be negative'],
      default: 5,
    },
    continuousPurchaseEnabled: {
      type: Boolean,
      default: false,
    },
    ordersSinceLastStep: {
      type: Number,
      min: [0, 'Pending order counter cannot be negative'],
      default: 0,
    },
    continuousPurchaseAmount: {
      type: Number,
      min: [0.5, 'Continuous purchase increase amount must be positive'],
      default: null,
    },
    continuousPurchaseOrderCount: {
      type: Number,
      required: true,
      min: [1, 'Continuous purchase order count must be at least 1'],
      default: 2,
    },
    continuousPurchaseWindowMinutes: {
      type: Number,
      required: true,
      min: [1, 'Continuous purchase window must be at least 1 minute'],
      default: 10,
    },
    currentDemandState: {
      type: String,
      enum: DEMAND_STATES,
      default: 'NORMAL',
    },
    lastPriceChangeAt: {
      type: Date,
      default: null,
    },
    lastAutoBreakAt: {
      type: Date,
      default: null,
    },
    lastEvaluatedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

priceConfigSchema.pre('validate', function validateConfigBounds(next) {
  if (this.maxPrice < this.minPrice) {
    this.invalidate('maxPrice', 'Maximum price must be >= minimum price');
  }
  if (this.initialPrice < this.minPrice || this.initialPrice > this.maxPrice) {
    this.invalidate('initialPrice', 'Initial price must be between minPrice and maxPrice');
  }
  if (this.priceBreakTarget < this.minPrice || this.priceBreakTarget > this.maxPrice) {
    this.invalidate('priceBreakTarget', 'Price break target must be between minPrice and maxPrice');
  }
  if (this.lowDemandThreshold >= this.salesThreshold) {
    this.invalidate('lowDemandThreshold', 'Low demand threshold must be less than sales threshold');
  }
  next();
});

const PriceConfig = mongoose.model('PriceConfig', priceConfigSchema);

export default PriceConfig;
