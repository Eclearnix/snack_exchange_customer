import mongoose from 'mongoose';

const menuOrderItemSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },
    productName: {
      type: String,
      required: true,
      trim: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    unitPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    lineTotal: {
      type: Number,
      required: true,
      min: 0,
    },
    category: {
      type: String,
      default: '',
      trim: true,
    },
    image: {
      type: String,
      default: '',
    },
  },
  { _id: false }
);

const menuOrderRequestSchema = new mongoose.Schema(
  {
    requestCode: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    customerName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    customerPhone: {
      type: String,
      required: false,
      default: '',
      trim: true,
      maxlength: 25,
    },
    items: {
      type: [menuOrderItemSchema],
      required: true,
      validate: [(arr) => Array.isArray(arr) && arr.length > 0, 'At least one item is required'],
    },
    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'rejected'],
      default: 'pending',
      index: true,
    },
    respondedAt: {
      type: Date,
      default: null,
    },
    billedOrderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      default: null,
    },
    billNumber: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

const MenuOrderRequest = mongoose.model('MenuOrderRequest', menuOrderRequestSchema);
export default MenuOrderRequest;
