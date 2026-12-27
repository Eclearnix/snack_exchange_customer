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
    menuCardDurationMin: {
      type: Number,
      default: 5,
      min: 1,
      max: 120,
    },
    advertisements: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({
        mode: 'images',
        images: [],
        video: '',
        slideIntervalSec: 4,
      }),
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
      type: mongoose.Schema.Types.Mixed,
      default: () => ({
        id: 'default',
        name: 'Default Counter Receipt',
        storeName: 'SNACK EXCHANGE',
        address: 'Snack Exchange, Meena food court, Thudiyalur Main road, Saravanampatty',
        phone: '',
        gstin: '',
        headerNote: '',
        footerNote: 'Thank you for buying from Snack Exchange!',
        paperWidth: '2 inch',
        align: 'center',
        fontSize: 'md',
        itemLabel: 'Item',
        qtyLabel: 'Qty',
        rateLabel: 'Rate',
        amountLabel: 'Amt',
        totalLabel: 'TOTAL BILL',
        tokenLabel: 'TOKEN NO',
        showToken: true,
        showDate: true,
        showMode: true,
        showPayment: true,
        showCustomer: true,
        showBilledBy: true,
        showTotalQty: true,
        showSettlement: true,
        showDividers: true,
        printerDeviceName: '',
      }),
    },
    printerTemplates: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    activePrinterTemplateId: {
      type: String,
      default: 'default',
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
