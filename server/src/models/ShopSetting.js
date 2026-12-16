import mongoose from 'mongoose';

const shopSettingSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'global',
    },
    allowCounterProductManipulation: {
      type: Boolean,
      default: false,
    },
    tvSyncIntervalSec: {
      type: Number,
      default: 30,
      min: 5,
      max: 3600,
    },
    sirenAlertDurationSec: {
      type: Number,
      default: 5,
      min: 2,
      max: 120,
    },
    counterAccessPinHash: {
      type: String,
      default: '',
    },
    counterAccessPinUpdatedAt: {
      type: Date,
      default: null,
    },
    printerTemplate: {
      storeName: { type: String, default: 'SNACK EXCHANGE' },
      address: {
        type: String,
        default: 'Snack Exchange, Meena food court, Thudiyalur Main road, Saravanampatty',
      },
      phone: { type: String, default: '' },
      gstin: { type: String, default: '' },
      headerNote: { type: String, default: '' },
      footerNote: { type: String, default: 'Thank you for buying from Snack Exchange!' },
      paperWidth: { type: String, enum: ['58mm', '80mm'], default: '80mm' },
      showToken: { type: Boolean, default: true },
      showMode: { type: Boolean, default: true },
      showPayment: { type: Boolean, default: true },
      showCustomer: { type: Boolean, default: true },
      showBilledBy: { type: Boolean, default: true },
      printerDeviceName: { type: String, default: '' },
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.__v;
        delete ret.counterAccessPinHash;
        return ret;
      },
    },
  }
);

const ShopSetting = mongoose.model('ShopSetting', shopSettingSchema);

export default ShopSetting;
