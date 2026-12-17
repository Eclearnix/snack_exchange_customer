import mongoose from 'mongoose';

export const INVENTORY_EVENT_TYPES = [
  'INITIAL_STOCK',
  'STOCK_IN',
  'ADJUSTMENT',
  'DAMAGED',
  'EXPIRED',
  'RESERVED',
  'RELEASED',
  'FULFILLED',
];

const inventoryHistorySchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: INVENTORY_EVENT_TYPES,
      required: true,
    },
    quantityChange: {
      type: Number,
      required: true,
    },
    previousAvailable: {
      type: Number,
      required: true,
      min: 0,
    },
    newAvailable: {
      type: Number,
      required: true,
      min: 0,
    },
    reason: {
      type: String,
      trim: true,
      default: '',
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    referenceId: {
      type: String,
      trim: true,
      default: '',
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

const inventorySchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
      unique: true,
    },
    totalStock: {
      type: Number,
      required: true,
      min: [0, 'Total stock cannot be negative'],
      default: 0,
    },
    availableStock: {
      type: Number,
      required: true,
      min: [0, 'Available stock cannot be negative'],
      default: 0,
    },
    reservedStock: {
      type: Number,
      required: true,
      min: [0, 'Reserved stock cannot be negative'],
      default: 0,
    },
    soldStock: {
      type: Number,
      required: true,
      min: [0, 'Sold stock cannot be negative'],
      default: 0,
    },
    damagedStock: {
      type: Number,
      required: true,
      min: [0, 'Damaged stock cannot be negative'],
      default: 0,
    },
    expiredStock: {
      type: Number,
      required: true,
      min: [0, 'Expired stock cannot be negative'],
      default: 0,
    },
    expiryDate: {
      type: Date,
      default: null,
    },
    lowStockThreshold: {
      type: Number,
      required: true,
      min: [0, 'Low stock threshold cannot be negative'],
      default: 10,
    },
    servingSizeMl: {
      type: Number,
      required: true,
      min: [50, 'Serving size must be at least 50 ml'],
      default: 250,
    },
    tankCapacityLitres: {
      type: Number,
      required: true,
      min: [0.25, 'Tank capacity must be at least 0.25 L'],
      default: 16,
    },
    zohoTrackInventory: {
      type: Boolean,
      default: null,
    },
    zohoStockOnHand: {
      type: Number,
      default: null,
    },
    zohoAvailableStock: {
      type: Number,
      default: null,
    },
    zohoUnit: {
      type: String,
      trim: true,
      default: '',
    },
    zohoUnitMode: {
      type: String,
      enum: ['auto', 'servings', 'litres', 'ml'],
      default: 'auto',
    },
    zohoLastSyncedAvailable: {
      type: Number,
      default: null,
    },
    zohoLastInventorySyncedAt: {
      type: Date,
      default: null,
    },
    zohoInventorySyncStatus: {
      type: String,
      enum: ['unmapped', 'synced', 'untracked', 'skipped_capacity', 'error'],
      default: 'unmapped',
    },
    zohoInventorySyncNote: {
      type: String,
      trim: true,
      default: '',
    },
    history: {
      type: [inventoryHistorySchema],
      default: [],
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

inventorySchema.virtual('isLowStock').get(function isLowStock() {
  return this.availableStock <= this.lowStockThreshold;
});

inventorySchema.virtual('isOutOfStock').get(function isOutOfStock() {
  return this.availableStock === 0;
});

const Inventory = mongoose.model('Inventory', inventorySchema);

export default Inventory;
