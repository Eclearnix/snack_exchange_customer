import User from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { verifyAccessToken } from '../utils/jwt.js';
import { ensureDatabaseReady } from './dbReady.middleware.js';

/**
 * Authenticate requests using a Bearer JWT token.
 * Validates token format and signature before checking database readiness.
 */
export const authenticate = async (req, _res, next) => {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      throw new ApiError(401, 'Authentication required. Missing Bearer token.');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new ApiError(401, 'Authentication required. Empty token.');
    }

    const decoded = verifyAccessToken(token);

    const dbStatus = await ensureDatabaseReady();
    if (!dbStatus.connected) {
      throw new ApiError(
        503,
        `Database unavailable (${dbStatus.error || dbStatus.state}). Verify MONGO_URI in server/.env and ensure your IP is whitelisted in MongoDB Atlas Network Access.`
      );
    }

    const user = await User.findById(decoded.sub);

    if (!user) {
      throw new ApiError(401, 'User account no longer exists.');
    }

    if (user.status !== 'active') {
      throw new ApiError(403, 'Your account is inactive. Please contact an administrator.');
    }

    req.user = user;
    return next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return next(new ApiError(401, 'Invalid or expired authentication token.'));
    }
    return next(error);
  }
};

/**
 * Optionally attach req.user if a valid Bearer token is provided; otherwise proceed unauthenticated.
 */
export const optionalAuthenticate = async (req, _res, next) => {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return next();
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return next();
    }

    const decoded = verifyAccessToken(token);
    const dbStatus = await ensureDatabaseReady();
    if (!dbStatus.connected) {
      return next();
    }

    const user = await User.findById(decoded.sub);
    if (user && user.status === 'active') {
      req.user = user;
    }
    return next();
  } catch {
    return next();
  }
};

/**
 * Restrict route access to users matching one of the allowed roles.
 */
export const authorizeRoles = (...allowedRoles) => (req, _res, next) => {
  if (!req.user) {
    return next(new ApiError(401, 'Authentication required.'));
  }

  if (!allowedRoles.includes(req.user.role)) {
    return next(
      new ApiError(
        403,
        `Access denied. Required role: ${allowedRoles.join(' or ')}.`
      )
    );
  }

  return next();
};
