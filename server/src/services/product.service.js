import mongoose from 'mongoose';
import Product from '../models/Product.js';
import { ApiError } from '../utils/ApiError.js';

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const ensureValidObjectId = (id) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, 'Invalid product ID format.');
  }
};

/**
 * List products with optional status, search, and category filters.
 */
export const listProducts = async ({
  includeInactive = false,
  status = '',
  search = '',
  category = '',
} = {}) => {
  const filter = {};

  if (!includeInactive) {
    filter.status = 'active';
  } else if (status === 'active' || status === 'inactive') {
    filter.status = status;
  }

  if (category && category.toLowerCase() !== 'all') {
    filter.category = category.trim();
  }

  if (search && search.trim()) {
    const pattern = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [{ name: pattern }, { description: pattern }, { category: pattern }];
  }

  return Product.find(filter).sort({ createdAt: 1 });
};

/**
 * Retrieve a single product by ID.
 */
export const getProductById = async (productId, { includeInactive = false } = {}) => {
  ensureValidObjectId(productId);

  const product = await Product.findById(productId);
  if (!product || (!includeInactive && product.status !== 'active')) {
    throw new ApiError(404, 'Product not found.');
  }

  return product;
};

/**
 * Create a new beverage product (Shop Owner / Admin).
 */
export const createProduct = async (payload) => {
  const existing = await Product.findOne({
    name: new RegExp(`^${escapeRegex(payload.name)}$`, 'i'),
  });
  if (existing) {
    throw new ApiError(409, `Product "${payload.name}" already exists.`);
  }

  const currentPrice = payload.currentPrice ?? payload.minPrice;

  const product = await Product.create({
    ...payload,
    currentPrice,
  });

  return product;
};

/**
 * Update product details, pricing boundaries, or active status.
 */
export const updateProduct = async (productId, payload) => {
  ensureValidObjectId(productId);

  const product = await Product.findById(productId);
  if (!product) {
    throw new ApiError(404, 'Product not found.');
  }

  if (payload.name && payload.name.toLowerCase() !== product.name.toLowerCase()) {
    const duplicate = await Product.findOne({
      _id: { $ne: productId },
      name: new RegExp(`^${escapeRegex(payload.name)}$`, 'i'),
    });
    if (duplicate) {
      throw new ApiError(409, `Product "${payload.name}" already exists.`);
    }
  }

  const nextMin = payload.minPrice ?? product.minPrice;
  const nextMax = payload.maxPrice ?? product.maxPrice;
  const nextCurrent = payload.currentPrice ?? product.currentPrice;

  if (nextMax < nextMin) {
    throw new ApiError(400, 'Maximum price must be greater than or equal to minimum price.');
  }
  if (nextCurrent < nextMin || nextCurrent > nextMax) {
    throw new ApiError(
      400,
      `Current price (₹${nextCurrent}) must stay between ₹${nextMin} and ₹${nextMax}.`
    );
  }

  Object.assign(product, payload);
  await product.save();
  return product;
};

/**
 * Deactivate a product (soft delete) to preserve historical orders and price history.
 */
export const deactivateProduct = async (productId) => {
  ensureValidObjectId(productId);

  const product = await Product.findById(productId);
  if (!product) {
    throw new ApiError(404, 'Product not found.');
  }

  product.status = 'inactive';
  await product.save();
  return product;
};
