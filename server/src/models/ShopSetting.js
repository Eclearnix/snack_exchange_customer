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
