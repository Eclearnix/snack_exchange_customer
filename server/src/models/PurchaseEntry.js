import mongoose from 'mongoose';

const purchaseEntrySchema = new mongoose.Schema(
  {
    itemType: {
      type: String,
      enum: ['ingredient', 'product'],
      required: true,
      index: true,
    },
    itemId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    itemName: {
      type: String,
      required: true,
      trim: true,
    },
    quantity: {
      type: Number,
      default: 0,
      min: 0,
    },
    unit: {
      type: String,
      trim: true,
      default: 'pcs',
    },
    purchaseCost: {
      type: Number,
      required: true,
      min: 0,
    },
    expiryDate: {
      type: Date,
      default: null,
    },
    note: {
      type: String,
      trim: true,
      default: '',
    },
    purchasedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    purchasedByName: {
      type: String,
      trim: true,
      default: '',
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

purchaseEntrySchema.index({ createdAt: -1 });

const PurchaseEntry = mongoose.model('PurchaseEntry', purchaseEntrySchema);

export default PurchaseEntry;
