import * as inventoryService from '../services/inventory.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

/**
 * GET /api/owner/inventory
 */
export const getOwnerInventory = async (_req, res, next) => {
  try {
    const result = await inventoryService.getOwnerInventorySummary();
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Inventory summary retrieved successfully',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/owner/inventory/:productId
 */
export const getOwnerProductInventory = async (req, res, next) => {
  try {
    const inventory = await inventoryService.getProductInventory(req.params.productId);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Product inventory retrieved successfully',
      data: { inventory },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/owner/inventory/stock-in
 */
export const stockIn = async (req, res, next) => {
  try {
    const inventory = await inventoryService.addStock({
      ...req.body,
      userId: req.user._id,
      userName: req.user?.name || '',
    });

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Stock added successfully',
      data: { inventory },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * PATCH /api/owner/inventory/:productId
 */
export const updateOwnerInventory = async (req, res, next) => {
  try {
    const inventory = await inventoryService.updateInventory(
      req.params.productId,
      req.body,
      req.user._id
    );

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Inventory updated successfully',
      data: { inventory },
    });
  } catch (error) {
    return next(error);
  }
};
