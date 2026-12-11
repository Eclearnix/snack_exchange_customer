import * as sePosService from '../services/sePos.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const getCatalog = async (_req, res, next) => {
  try {
    const data = await sePosService.getSePosCatalog();
    return sendSuccess(res, {
      statusCode: 200,
      message: 'SE POS catalog loaded',
      data,
    });
  } catch (error) {
    return next(error);
  }
};

export const checkout = async (req, res, next) => {
  try {
    const data = await sePosService.createSePosBill(req.user, req.body);
    return sendSuccess(res, {
      statusCode: 201,
      message: `Bill ${data.bill.billNumber} completed (₹${data.bill.totalAmount})`,
      data,
    });
  } catch (error) {
    return next(error);
  }
};

export const listBills = async (req, res, next) => {
  try {
    const data = await sePosService.getSePosBills({ limit: req.query.limit });
    return sendSuccess(res, {
      statusCode: 200,
      message: 'SE POS bills retrieved',
      data,
    });
  } catch (error) {
    return next(error);
  }
};

export const voidBill = async (req, res, next) => {
  try {
    const data = await sePosService.voidSePosBill(
      req.params.orderId,
      req.user,
      { reason: req.body?.reason }
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: `Bill ${data.bill.billNumber} voided and stock restored`,
      data,
    });
  } catch (error) {
    return next(error);
  }
};

export const migrateExistingSodas = async (_req, res, next) => {
  try {
    const summary = await sePosService.categorizeExistingProductsForSePos();
    const catalog = await sePosService.getSePosCatalog();
    return sendSuccess(res, {
      statusCode: 200,
      message: `Cleaned ${summary.removedCount} legacy soda(s) and aligned ${summary.updatedModes} product(s)`,
      data: { ...summary, ...catalog },
    });
  } catch (error) {
    return next(error);
  }
};

export const removeLegacySodas = async (_req, res, next) => {
  try {
    const summary = await sePosService.removeLegacySeededSodas();
    const catalog = await sePosService.getSePosCatalog();
    return sendSuccess(res, {
      statusCode: 200,
      message: summary.removedCount
        ? `Removed ${summary.removedCount} old seeded soda(s). Keeping new planet Sodas.`
        : 'No old seeded sodas found — catalog already clean.',
      data: { ...summary, ...catalog },
    });
  } catch (error) {
    return next(error);
  }
};
