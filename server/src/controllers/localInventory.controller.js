import * as localInventoryService from '../services/localInventory.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const getLocalInventoryOverview = async (_req, res, next) => {
  try {
    const data = await localInventoryService.listLocalInventoryOverview();
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Local inventory retrieved',
      data,
    });
  } catch (error) {
    return next(error);
  }
};

export const createIngredient = async (req, res, next) => {
  try {
    const data = await localInventoryService.createIngredient(req.body, req.user);
    return sendSuccess(res, {
      statusCode: 201,
      message: `Added ingredient "${data.ingredient.name}"`,
      data,
    });
  } catch (error) {
    return next(error);
  }
};

export const updateIngredient = async (req, res, next) => {
  try {
    const data = await localInventoryService.updateIngredient(
      req.params.ingredientId,
      req.body,
      req.user
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: `Updated ingredient "${data.ingredient.name}"`,
      data,
    });
  } catch (error) {
    return next(error);
  }
};

export const deleteIngredient = async (req, res, next) => {
  try {
    const data = await localInventoryService.deleteIngredient(req.params.ingredientId);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Ingredient removed from Local Inventory',
      data,
    });
  } catch (error) {
    return next(error);
  }
};

export const getIngredientHistory = async (req, res, next) => {
  try {
    const ingredient = await localInventoryService.getIngredientHistory(req.params.ingredientId);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Ingredient history retrieved',
      data: { ingredient },
    });
  } catch (error) {
    return next(error);
  }
};

export const saveProductRecipe = async (req, res, next) => {
  try {
    const data = await localInventoryService.saveProductRecipe(
      req.params.productId,
      req.body,
      req.user
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Product recipe ingredients saved',
      data,
    });
  } catch (error) {
    return next(error);
  }
};

export const copyFromZoho = async (req, res, next) => {
  try {
    const data = await localInventoryService.copyZohoProductsToLocalInventory(req.user);
    return sendSuccess(res, {
      statusCode: 200,
      message: data.message,
      data,
    });
  } catch (error) {
    return next(error);
  }
};

export const getPurchaseCosts = async (_req, res, next) => {
  try {
    const data = await localInventoryService.listPurchaseCosts();
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Purchase costs retrieved',
      data,
    });
  } catch (error) {
    return next(error);
  }
};

export const deletePurchaseCost = async (req, res, next) => {
  try {
    const data = await localInventoryService.deletePurchaseCostEntry(req.params.entryId);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Purchase cost entry deleted',
      data,
    });
  } catch (error) {
    return next(error);
  }
};

export const clearPurchaseCosts = async (_req, res, next) => {
  try {
    const data = await localInventoryService.clearPurchaseCostEntries();
    return sendSuccess(res, {
      statusCode: 200,
      message: 'All purchase cost entries cleared',
      data,
    });
  } catch (error) {
    return next(error);
  }
};
