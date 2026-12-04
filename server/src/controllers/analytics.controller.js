import * as analyticsService from '../services/analytics.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

/**
 * GET /api/analytics/customer
 */
export const getCustomerAnalytics = async (req, res, next) => {
  try {
    const analytics = await analyticsService.getCustomerAnalytics(req.user._id);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Customer analytics retrieved successfully',
      data: analytics,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/analytics/owner
 */
export const getOwnerAnalytics = async (_req, res, next) => {
  try {
    const analytics = await analyticsService.getOwnerAnalytics();
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Shop owner analytics retrieved successfully',
      data: analytics,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/analytics/admin
 */
export const getAdminAnalytics = async (_req, res, next) => {
  try {
    const analytics = await analyticsService.getAdminAnalytics();
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Admin platform analytics retrieved successfully',
      data: analytics,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/analytics/reset-day
 */
export const resetDayAnalytics = async (req, res, next) => {
  try {
    const result = await analyticsService.resetNewDayAnalytics({
      resetTanksToZero: Boolean(req.body?.resetTanksToZero),
    });
    return sendSuccess(res, {
      statusCode: 200,
      message: 'All sales & analytics history cleared for the new day.',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};
