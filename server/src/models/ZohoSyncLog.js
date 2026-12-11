import mongoose from 'mongoose';

const zohoSyncLogSchema = new mongoose.Schema(
  {
    direction: {
      type: String,
      enum: ['oauth', 'zoho_to_sx', 'sx_to_zoho', 'webhook'],
      required: true,
      index: true,
    },
    entityType: {
      type: String,
      enum: ['oauth', 'organization', 'product', 'inventory', 'sales_order', 'invoice', 'reconcile'],
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['success', 'failed', 'partial', 'skipped'],
      required: true,
      index: true,
    },
    message: {
      type: String,
      trim: true,
      default: '',
    },
    details: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    idempotencyKey: {
      type: String,
      trim: true,
      default: undefined,
      sparse: true,
    },
    performedBy: {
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

zohoSyncLogSchema.index({ createdAt: -1 });
zohoSyncLogSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true });

const ZohoSyncLog = mongoose.model('ZohoSyncLog', zohoSyncLogSchema);

export default ZohoSyncLog;
