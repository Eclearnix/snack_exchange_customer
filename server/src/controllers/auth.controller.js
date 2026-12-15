import * as authService from '../services/auth.service.js';
import { getShopSettings, verifyCounterAccessPin } from '../services/shopSetting.service.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { signAccessToken } from '../utils/jwt.js';

const isCounterPinRequired = async (user, authPayload = null) => {
  if (!user || user.role !== 'customer') return false;
  const settings = await getShopSettings();
  if (!settings?.counterAccessPinHash) return false;
  if (!authPayload?.pinVerified) return true;
  if (settings.counterAccessPinUpdatedAt) {
    const verifiedAtMs = authPayload.pinVerifiedAt ? new Date(authPayload.pinVerifiedAt).getTime() : 0;
    const updatedAtMs = new Date(settings.counterAccessPinUpdatedAt).getTime();
    if (!Number.isFinite(verifiedAtMs) || verifiedAtMs < updatedAtMs) {
      return true;
    }
  }
  return false;
};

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
    const counterPinRequired = await isCounterPinRequired(result.user, null);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Login successful',
      data: { ...result, counterPinRequired },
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
    const counterPinRequired = await isCounterPinRequired(result.user, null);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Google authentication successful',
      data: { ...result, counterPinRequired },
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
    const counterPinRequired = await isCounterPinRequired(user, req.authPayload);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Authenticated user retrieved',
      data: { user, counterPinRequired },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/auth/verify-counter-pin
 */
export const verifyCounterPin = async (req, res, next) => {
  try {
    const { valid } = await verifyCounterAccessPin(req.body?.pin);
    if (!valid) {
      throw new ApiError(401, 'Incorrect 6-digit Snack Exchange password.');
    }
    const token = signAccessToken(req.user, {
      pinVerified: true,
      pinVerifiedAt: new Date().toISOString(),
    });
    const user = await authService.getCurrentUser(req.user._id);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Counter access verified.',
      data: { token, user, counterPinRequired: false },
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
