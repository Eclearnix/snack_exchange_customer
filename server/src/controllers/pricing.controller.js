import * as pricingService from '../services/pricing.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

/**
 * GET /api/prices
 */
export const getAllPrices = async (_req, res, next) => {
  try {
    const prices = await pricingService.getAllActivePriceSnapshots();
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Live beverage prices retrieved successfully',
      data: { prices },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/prices/overview
 */
export const getMarketOverview = async (req, res, next) => {
  try {
    const overview = await pricingService.getCombinedMarketOverview(req.query.limit);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Combined market overview retrieved successfully',
      data: overview,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/prices/:productId
 */
export const getProductPrice = async (req, res, next) => {
  try {
    const price = await pricingService.getProductPriceSnapshot(req.params.productId);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Product price retrieved successfully',
      data: { price },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/prices/:productId/history
 */
export const getPriceHistory = async (req, res, next) => {
  try {
    const result = await pricingService.getProductPriceHistory(
      req.params.productId,
      req.query.limit
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Price history retrieved successfully',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/owner/pricing
 */
export const getOwnerPricing = async (_req, res, next) => {
  try {
    const items = await pricingService.getOwnerPricingOverview();
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Owner pricing overview retrieved successfully',
      data: { items },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * PATCH /api/owner/pricing/:productId
 */
export const updateOwnerPricingConfig = async (req, res, next) => {
  try {
    const result = await pricingService.updatePriceConfig(
      req.params.productId,
      req.body,
      req.user._id
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Pricing configuration updated successfully',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/owner/pricing/:productId/manual
 */
export const manualAdjustPrice = async (req, res, next) => {
  try {
    const result = await pricingService.adjustPriceManually(
      req.params.productId,
      req.body,
      req.user._id
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: `Price manually updated to ₹${result.product.currentPrice}`,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/owner/pricing/:productId/evaluate
 */
export const evaluateOwnerProductPricing = async (req, res, next) => {
  try {
    const result = await pricingService.evaluateAndAdjustPrice(req.params.productId, {
      ...req.body,
      evaluatedBy: 'OWNER_MANUAL',
      userId: req.user._id,
    });
    return sendSuccess(res, {
      statusCode: 200,
      message: result.message,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/owner/price-break/:productId
 */
export const triggerOwnerPriceBreak = async (req, res, next) => {
  try {
    const result = await pricingService.triggerManualPriceBreak(
      req.params.productId,
      req.body,
      req.user._id
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: `Price break executed: price set to ₹${result.product.currentPrice}`,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};
