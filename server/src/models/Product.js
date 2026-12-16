import mongoose from 'mongoose';

export const PRODUCT_STATUSES = ['active', 'inactive'];
export const ZOHO_PRODUCT_SYNC_STATUSES = ['unmapped', 'synced', 'conflict', 'error'];
export const PRODUCT_PRICING_MODES = ['dynamic_soda', 'fixed_pos'];
export const PRODUCT_INVENTORY_MODES = ['soda_tank', 'retail_unit'];

export const SE_POS_CATEGORIES = [
  { name: 'planet Sodas', parentCategory: '', isSodaTank: true },
  { name: 'Mojitos', parentCategory: '', isSodaTank: false },
  { name: 'Popcorn', parentCategory: '', isSodaTank: false },
  { name: 'Burgers', parentCategory: '', isSodaTank: false },
  { name: 'Pizza', parentCategory: '', isSodaTank: false },
  { name: 'Campa Bottles', parentCategory: '', isSodaTank: false },
  { name: 'French Fries', parentCategory: '', isSodaTank: false },
  { name: 'Crunchies & Fries Corner', parentCategory: '', isSodaTank: false },
  { name: 'Gourmet & Bespoke Foods', parentCategory: '', isSodaTank: false },
  { name: 'MRP Items', parentCategory: '', isSodaTank: false },
  { name: 'Package items', parentCategory: 'MRP Items', isSodaTank: false },
  { name: 'Cookies', parentCategory: 'MRP Items', isSodaTank: false },
];

export const isPlanetSodaCategory = (category = '') => {
  const norm = String(category || '').trim().toLowerCase();
  return norm === 'planet sodas' || norm === 'planet soda';
};

export const resolveParentCategory = (category = '') => {
  const norm = String(category || '').trim().toLowerCase();
  const match = SE_POS_CATEGORIES.find((c) => c.name.toLowerCase() === norm);
  return match?.parentCategory || '';
};

const optionalTrimmed = (v) => {
  if (v === null || v === undefined) return undefined;
  const clean = String(v).trim();
  return clean || undefined;
};

const optionalUpperSku = (v) => {
  const clean = optionalTrimmed(v);
  return clean ? clean.toUpperCase() : undefined;
};

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Product name is required'],
      unique: true,
      trim: true,
      minlength: [2, 'Product name must be at least 2 characters'],
      maxlength: [60, 'Product name cannot exceed 60 characters'],
    },
    sku: {
      type: String,
      trim: true,
      maxlength: [80, 'SKU cannot exceed 80 characters'],
      set: optionalUpperSku,
      default: undefined,
    },
    zohoItemId: {
      type: String,
      trim: true,
      set: optionalTrimmed,
      default: undefined,
    },
    zohoItemName: {
      type: String,
      trim: true,
      default: '',
    },
    zohoPosSellingPrice: {
      type: Number,
      min: [0, 'Zoho POS selling price cannot be negative'],
      default: null,
    },
    zohoUnit: {
      type: String,
      trim: true,
      default: '',
    },
    zohoSyncStatus: {
      type: String,
      enum: ZOHO_PRODUCT_SYNC_STATUSES,
      default: 'unmapped',
      index: true,
    },
    zohoLastSyncedAt: {
      type: Date,
      default: null,
    },
    description: {
      type: String,
      required: [true, 'Product description is required'],
      trim: true,
      minlength: [5, 'Description must be at least 5 characters'],
      maxlength: [500, 'Description cannot exceed 500 characters'],
    },
    image: {
      type: String,
      trim: true,
      default: '',
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      trim: true,
      default: 'planet Sodas',
    },
    parentCategory: {
      type: String,
      trim: true,
      default: '',
    },
    isVeg: {
      type: Boolean,
      default: true,
    },
    pricingMode: {
      type: String,
      enum: PRODUCT_PRICING_MODES,
      default: 'dynamic_soda',
    },
    inventoryMode: {
      type: String,
      enum: PRODUCT_INVENTORY_MODES,
      default: 'soda_tank',
    },
    currentPrice: {
      type: Number,
      required: [true, 'Current price is required'],
      min: [1, 'Price must be at least ₹1'],
    },
    minPrice: {
      type: Number,
      required: [true, 'Minimum price is required'],
      min: [1, 'Minimum price must be at least ₹1'],
      default: 25,
    },
    maxPrice: {
      type: Number,
      required: [true, 'Maximum price is required'],
      min: [1, 'Maximum price must be at least ₹1'],
      default: 35,
    },
    status: {
      type: String,
      enum: PRODUCT_STATUSES,
      default: 'active',
      index: true,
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

productSchema.pre('validate', function validatePriceBounds(next) {
  if (this.maxPrice < this.minPrice) {
    this.invalidate('maxPrice', 'Maximum price must be greater than or equal to minimum price');
  }
  if (this.currentPrice < this.minPrice || this.currentPrice > this.maxPrice) {
    this.invalidate('currentPrice', 'Current price must stay between minimum price and maximum price');
  }
  next();
});

productSchema.index({ status: 1, category: 1 });
productSchema.index({ sku: 1 }, { unique: true, sparse: true });
productSchema.index({ zohoItemId: 1 }, { unique: true, sparse: true });

const Product = mongoose.model('Product', productSchema);

export default Product;
