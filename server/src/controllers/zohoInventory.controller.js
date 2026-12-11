import * as zohoInventoryService from '../services/zohoInventory.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

/**
 * GET /api/zoho/inventory
 */
export const getZohoInventory = async (_req, res, next) => {
  try {
    const data = await zohoInventoryService.getZohoInventoryStatus();
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Zoho inventory status retrieved',
      data,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/zoho/inventory/sync
 */
export const syncZohoInventory = async (req, res, next) => {
  try {
    const data = await zohoInventoryService.syncInventoryFromZoho(req.user, {
      productId: req.body?.productId || '',
      productIds: req.body?.productIds || [],
      expandCapacityIfExceeded: Boolean(req.body?.expandCapacityIfExceeded),
    });
    return sendSuccess(res, {
      statusCode: 200,
      message: data.message,
      data,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * PATCH /api/zoho/inventory/:productId/unit-mode
 */
export const updateUnitMode = async (req, res, next) => {
  try {
    const data = await zohoInventoryService.updateInventoryUnitMode(
      req.params.productId,
      req.body.unitMode,
      req.user
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: `Updated Zoho stock unit mode to ${req.body.unitMode}`,
      data,
    });
  } catch (error) {
    return next(error);
  }
};
