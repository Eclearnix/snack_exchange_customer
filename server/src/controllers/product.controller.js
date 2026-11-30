import * as productService from '../services/product.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

const canViewInactive = (user) => ['owner', 'admin'].includes(user?.role);

/**
 * GET /api/products
 */
export const getProducts = async (req, res, next) => {
  try {
    const includeInactive =
      canViewInactive(req.user) && req.query.includeInactive === 'true';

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
      includeInactive: canViewInactive(req.user),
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
    const product = await productService.deactivateProduct(req.params.id);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Product deactivated successfully',
      data: { product },
    });
  } catch (error) {
    return next(error);
  }
};
