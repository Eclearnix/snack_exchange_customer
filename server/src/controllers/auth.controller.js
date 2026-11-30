import * as authService from '../services/auth.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

/**
 * POST /api/auth/register
 */
export const register = async (req, res, next) => {
  try {
    const result = await authService.registerCustomer(req.body);
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Customer account registered successfully',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/auth/login
 */
export const login = async (req, res, next) => {
  try {
    const result = await authService.loginUser(req.body);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Login successful',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/auth/me
 */
export const getMe = async (req, res, next) => {
  try {
    const user = await authService.getCurrentUser(req.user._id);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Authenticated user retrieved',
      data: { user },
    });
  } catch (error) {
    return next(error);
  }
};
