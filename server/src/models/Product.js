import mongoose from 'mongoose';

export const PRODUCT_STATUSES = ['active', 'inactive'];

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
      default: 'Fresh Beverages',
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

productSchema.index({ name: 1 }, { unique: true });
productSchema.index({ status: 1, category: 1 });

const Product = mongoose.model('Product', productSchema);

export default Product;
