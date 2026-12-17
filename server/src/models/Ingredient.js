import mongoose from 'mongoose';

export const INGREDIENT_UNITS = ['g', 'kg', 'ml', 'l', 'pcs'];

export const INGREDIENT_EVENT_TYPES = [
  'INITIAL_STOCK',
  'RESTOCK',
  'ADJUSTMENT',
  'ORDER_DEDUCT',
  'ORDER_RESTORE',
  'ZOHO_SALE_DEDUCT',
];

const ingredientHistorySchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: INGREDIENT_EVENT_TYPES,
      required: true,
    },
    quantityChange: {
      type: Number,
      required: true,
    },
    previousStock: {
      type: Number,
      required: true,
      min: 0,
    },
    newStock: {
      type: Number,
      required: true,
      min: 0,
    },
    shortfallQty: {
      type: Number,
      default: 0,
      min: 0,
    },
    note: {
      type: String,
      trim: true,
      default: '',
    },
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      default: null,
    },
    productName: {
      type: String,
      trim: true,
      default: '',
    },
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      default: null,
    },
    referenceId: {
      type: String,
      trim: true,
      default: '',
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

const ingredientSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Ingredient name is required'],
      trim: true,
      minlength: [1, 'Ingredient name cannot be empty'],
      maxlength: [80, 'Ingredient name cannot exceed 80 characters'],
    },
    nameLower: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    unit: {
      type: String,
      enum: INGREDIENT_UNITS,
      required: true,
      default: 'g',
    },
    currentStock: {
      type: Number,
      required: true,
      min: [0, 'Ingredient stock cannot be negative'],
      default: 0,
    },
    lowStockThreshold: {
      type: Number,
      required: true,
      min: [0, 'Low stock alert threshold cannot be negative'],
      default: 100,
    },
    purchaseCost: {
      type: Number,
      default: 0,
      min: [0, 'Purchase cost cannot be negative'],
    },
    expiryDate: {
      type: Date,
      default: null,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 250,
      default: '',
    },
    history: {
      type: [ingredientHistorySchema],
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

ingredientSchema.pre('validate', function syncNameLower(next) {
  if (this.name) {
    this.name = this.name.trim();
    this.nameLower = this.name.toLowerCase();
  }
  next();
});

ingredientSchema.virtual('stockStatus').get(function getStockStatus() {
  if (this.currentStock <= 0) return 'out_of_stock';
  if (this.currentStock <= this.lowStockThreshold) return 'low_stock';
  return 'in_stock';
});

const Ingredient = mongoose.model('Ingredient', ingredientSchema);

export default Ingredient;
