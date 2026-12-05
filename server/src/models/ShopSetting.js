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
        return ret;
      },
    },
  }
);

const ShopSetting = mongoose.model('ShopSetting', shopSettingSchema);

export default ShopSetting;
