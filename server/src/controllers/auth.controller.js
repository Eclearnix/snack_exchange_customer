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
 * POST /api/auth/register-owner
 */
export const registerOwner = async (req, res, next) => {
  try {
    const result = await authService.registerOwner(req.body);
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Shop Owner account registered successfully',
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
 * POST /api/auth/google
 */
export const googleAuth = async (req, res, next) => {
  try {
    const result = await authService.authenticateWithGoogle(req.body);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Google authentication successful',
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

/**
 * PATCH /api/auth/me
 */
export const updateMe = async (req, res, next) => {
  try {
    const user = await authService.updateUserProfile(req.user._id, req.body);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Profile updated successfully',
      data: { user },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * PATCH /api/auth/password
 */
export const changePassword = async (req, res, next) => {
  try {
    await authService.changeUserPassword(req.user._id, req.body);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Password changed successfully',
      data: {},
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/auth/forgot-password
 */
export const forgotPassword = async (req, res, next) => {
  try {
    const result = await authService.requestPasswordReset(req.body);
    return sendSuccess(res, {
      statusCode: 200,
      message: result.emailSent
        ? 'If an account exists for that email, a 6-digit verification code has been sent.'
        : 'Verification code generated (local SMTP is not configured).',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/auth/verify-reset-code
 */
export const verifyResetCode = async (req, res, next) => {
  try {
    const result = await authService.verifyPasswordResetCode(req.body);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Verification code confirmed',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/auth/reset-password
 */
export const resetPassword = async (req, res, next) => {
  try {
    const result = await authService.resetPasswordWithCode(req.body);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Password reset successfully. You can now log in with your new password.',
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};
