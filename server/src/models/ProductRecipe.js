import mongoose from 'mongoose';
import { INGREDIENT_UNITS } from './Ingredient.js';

const recipeItemSchema = new mongoose.Schema(
  {
    ingredientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Ingredient',
      required: true,
    },
    ingredientName: {
      type: String,
      trim: true,
      required: true,
    },
    quantityPerUnit: {
      type: Number,
      required: true,
      min: [0.001, 'Quantity per unit must be greater than 0'],
    },
    unit: {
      type: String,
      enum: INGREDIENT_UNITS,
      required: true,
    },
    isOptional: {
      type: Boolean,
      default: false,
    },
  },
  { _id: false }
);

const productRecipeSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
      unique: true,
    },
    ingredients: {
      type: [recipeItemSchema],
      default: [],
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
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

const ProductRecipe = mongoose.model('ProductRecipe', productRecipeSchema);

export default ProductRecipe;
