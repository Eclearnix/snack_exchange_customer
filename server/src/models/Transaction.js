import mongoose from 'mongoose';

export const TRANSACTION_METHODS = ['counter_cash', 'counter_upi'];
export const TRANSACTION_STATUSES = ['pending', 'completed', 'cancelled'];

const transactionSchema = new mongoose.Schema(
  {
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      required: true,
      unique: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    billNumber: {
      type: String,
      required: true,
      trim: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    paymentMethod: {
      type: String,
      enum: TRANSACTION_METHODS,
      default: 'counter_cash',
    },
    status: {
      type: String,
      enum: TRANSACTION_STATUSES,
      default: 'pending',
      index: true,
    },
    collectedBy: {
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

const Transaction = mongoose.model('Transaction', transactionSchema);

export default Transaction;
