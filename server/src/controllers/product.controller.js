import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as productService from '../services/product.service.js';
import { getShopSettings } from '../services/shopSetting.service.js';
import { emitProductsUpdated } from '../sockets/socket.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/apiResponse.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PRODUCT_UPLOADS_DIR = path.resolve(__dirname, '../../uploads/products');

const MIME_TO_EXT = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
};

const canViewInactive = async (user) => {
  if (['owner', 'admin'].includes(user?.role)) return true;
  if (user?.role === 'customer') {
    const settings = await getShopSettings();
    return Boolean(settings?.allowCounterProductManipulation);
  }
  return false;
};

/**
 * GET /api/products
 */
export const getProducts = async (req, res, next) => {
  try {
    const includeInactive =
      req.query.includeInactive === 'true' && (await canViewInactive(req.user));

    const products = await productService.listProducts({
      includeInactive,
      status: req.query.status || '',
      search: req.query.search || '',
      category: req.query.category || '',
    });

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Products retrieved successfully',
      data: {
        count: products.length,
        products,
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/products/:id
 */
export const getProductById = async (req, res, next) => {
  try {
    const product = await productService.getProductById(req.params.id, {
      includeInactive: await canViewInactive(req.user),
    });

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Product retrieved successfully',
      data: { product },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/owner/products
 */
export const createOwnerProduct = async (req, res, next) => {
  try {
    const product = await productService.createProduct(req.body);
    emitProductsUpdated({ action: 'created', productId: product?._id });
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Product created successfully',
      data: { product },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * PATCH /api/owner/products/:id
 */
export const updateOwnerProduct = async (req, res, next) => {
  try {
    const product = await productService.updateProduct(req.params.id, req.body);
    emitProductsUpdated({ action: 'updated', productId: product?._id });
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Product updated successfully',
      data: { product },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * DELETE /api/owner/products/:id
 */
export const deleteOwnerProduct = async (req, res, next) => {
  try {
    const isPermanent = String(req.query?.permanent || '').toLowerCase() === 'true';
    const product = isPermanent
      ? await productService.permanentlyDeleteProduct(req.params.id)
      : await productService.deactivateProduct(req.params.id);
    emitProductsUpdated({ action: 'deleted', productId: product?._id });
    return sendSuccess(res, {
      statusCode: 200,
      message: isPermanent ? 'Product deleted permanently' : 'Product deactivated successfully',
      data: { product },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/owner/products/upload-image
 */
export const uploadOwnerProductImage = async (req, res, next) => {
  try {
    const { dataUrl } = req.body;
    const match = /^data:(image\/(?:png|jpeg|jpg|webp|gif|svg\+xml));base64,([A-Za-z0-9+/=]+)$/i.exec(
      dataUrl
    );
    if (!match) {
      throw new ApiError(400, 'Please upload a valid PNG, JPG, WEBP, GIF, or SVG image.');
    }

    const mime = match[1].toLowerCase();
    const ext = MIME_TO_EXT[mime];
    const buffer = Buffer.from(match[2], 'base64');

    if (buffer.length > 5 * 1024 * 1024) {
      throw new ApiError(400, 'Image size must be 5 MB or smaller.');
    }

    if (process.env.VERCEL) {
      return sendSuccess(res, {
        statusCode: 201,
        message: 'Product image prepared successfully',
        data: {
          imageUrl: dataUrl,
        },
      });
    }

    try {
      await fs.mkdir(PRODUCT_UPLOADS_DIR, { recursive: true });
      const fileName = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
      await fs.writeFile(path.join(PRODUCT_UPLOADS_DIR, fileName), buffer);

      return sendSuccess(res, {
        statusCode: 201,
        message: 'Product image uploaded successfully',
        data: {
          imageUrl: `/uploads/products/${fileName}`,
        },
      });
    } catch {
      return sendSuccess(res, {
        statusCode: 201,
        message: 'Product image stored inline successfully',
        data: {
          imageUrl: dataUrl,
        },
      });
    }
  } catch (error) {
    return next(error);
  }
};
