import mongoose from 'mongoose';

export const ORDER_STATUSES = [
  'pending',
  'confirmed',
  'ready_for_collection',
  'completed',
  'cancelled',
];

export const PAYMENT_STATUSES = ['pending', 'paid', 'refunded'];

export const COLLECTION_STATUSES = ['pending', 'ready', 'collected', 'cancelled'];

const orderItemSchema = new mongoose.Schema(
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
    category: {
      type: String,
      trim: true,
      default: 'Fresh Beverages',
    },
    quantity: {
      type: Number,
      required: true,
      min: [1, 'Quantity must be at least 1'],
    },
    unitPrice: {
      type: Number,
      required: true,
      min: [1, 'Unit price snapshot must be at least ₹1'],
    },
    lineTotal: {
      type: Number,
      required: true,
      min: [1, 'Line total must be at least ₹1'],
    },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    billNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    collectionCode: {
      type: String,
      required: true,
      trim: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    items: {
      type: [orderItemSchema],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0,
        message: 'Order must contain at least one item',
      },
    },
    totalQuantity: {
      type: Number,
      required: true,
      min: 1,
    },
    totalAmount: {
      type: Number,
      required: true,
      min: 1,
    },
    orderStatus: {
      type: String,
      enum: ORDER_STATUSES,
      default: 'confirmed',
      index: true,
    },
    paymentStatus: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: 'pending',
    },
    collectionStatus: {
      type: String,
      enum: COLLECTION_STATUSES,
      default: 'pending',
    },
    orderSource: {
      type: String,
      enum: ['customer_app', 'counter', 'se_pos'],
      default: 'customer_app',
      index: true,
    },
    fulfillmentMode: {
      type: String,
      enum: ['walk_in', 'online_delivery'],
      default: 'walk_in',
      index: true,
    },
    paymentMethod: {
      type: String,
      enum: ['counter_cash', 'upi', 'card'],
      default: 'counter_cash',
    },
    customerName: {
      type: String,
      trim: true,
      maxlength: 100,
      default: '',
    },
    customerPhone: {
      type: String,
      trim: true,
      maxlength: 30,
      default: '',
    },
    discountAmount: {
      type: Number,
      min: 0,
      default: 0,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 200,
      default: '',
    },
    cancelReason: {
      type: String,
      trim: true,
      maxlength: 250,
      default: '',
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    collectedAt: {
      type: Date,
      default: null,
    },
    localIngredientsDeducted: {
      type: Boolean,
      default: false,
    },
    localIngredientDeductions: {
      type: [
        {
          ingredientId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Ingredient',
            required: true,
          },
          ingredientName: { type: String, trim: true, default: '' },
          quantityDeducted: { type: Number, required: true, min: 0 },
          unit: { type: String, trim: true, default: 'g' },
        },
      ],
      default: [],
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

orderSchema.index({ customerId: 1, createdAt: -1 });
orderSchema.index({ orderStatus: 1, createdAt: -1 });

const Order = mongoose.model('Order', orderSchema);

export default Order;
