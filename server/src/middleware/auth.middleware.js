import User from '../models/User.js';
import { withDbRetry } from '../config/db.js';
import { env } from '../config/env.js';
import { getShopSettings } from '../services/shopSetting.service.js';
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

    const user = await withDbRetry(() => User.findById(decoded.sub));

    if (!user) {
      throw new ApiError(401, 'User account no longer exists.');
    }

    if (user.status !== 'active') {
      throw new ApiError(403, 'Your account is inactive. Please contact an administrator.');
    }

    req.user = user;
    req.authPayload = decoded;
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

    const user = await withDbRetry(() => User.findById(decoded.sub));
    if (user && user.status === 'active') {
      req.user = user;
    }
    return next();
  } catch {
    return next();
  }
};

export const isAuthorizedOwnerUser = (user) => {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (user.role !== 'owner') return false;
  return (
    user.email === env.primaryOwnerEmail ||
    Boolean(user.ownerInviteAccepted) ||
    Boolean(user.isPrimaryOwner)
  );
};

/**
 * Restrict route access to users matching one of the allowed roles.
 * For 'owner' routes, also enforces invite-only verification.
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

  if (req.user.role === 'owner' && !isAuthorizedOwnerUser(req.user)) {
    return next(
      new ApiError(
        403,
        'Shop Owner access is invite-only. Only authorized Shop Owners or accepted invitees are permitted.'
      )
    );
  }

  return next();
};

/**
 * Restrict mutation routes (products, pricing, price-breaks, inventory, invites)
 * strictly to the active Primary Owner (or admin). Normal owners are read-only.
 */
export const requirePrimaryOwner = (req, _res, next) => {
  if (!req.user) {
    return next(new ApiError(401, 'Authentication required.'));
  }

  if (req.user.role === 'admin') {
    return next();
  }

  if (!isAuthorizedOwnerUser(req.user) || !req.user.isPrimaryOwner) {
    return next(
      new ApiError(
        403,
        'View-only Normal Owner access: only the Primary Owner can add, edit, remove products, adjust prices, trigger price breaks, or modify stock.'
      )
    );
  }

  return next();
};

/**
 * Allow Primary Owner / Admin always, or Counter Person ('customer')
 * when Shop Owner enables Counter Person product manipulation.
 */
export const requirePrimaryOwnerOrEnabledCounter = async (req, _res, next) => {
  try {
    if (!req.user) {
      return next(new ApiError(401, 'Authentication required.'));
    }

    if (req.user.role === 'admin') {
      return next();
    }

    if (req.user.role === 'owner') {
      if (isAuthorizedOwnerUser(req.user) && req.user.isPrimaryOwner) {
        return next();
      }
      return next(
        new ApiError(
          403,
          'View-only Normal Owner access: only the Primary Owner can add, edit, or hide products.'
        )
      );
    }

    if (req.user.role === 'customer') {
      const settings = await getShopSettings();
      if (settings?.allowCounterProductManipulation) {
        return next();
      }
    }

    return next(
      new ApiError(
        403,
        'Counter Person product management is currently turned OFF by the Shop Owner.'
      )
    );
  } catch (error) {
    return next(error);
  }
};

/**
 * Allow any authorized Owner / Admin to read, or Counter Person ('customer')
 * when Shop Owner enables Counter Person product & stock manipulation.
 */
export const requireOwnerReadOrEnabledCounter = async (req, _res, next) => {
  try {
    if (!req.user) {
      return next(new ApiError(401, 'Authentication required.'));
    }

    if (req.user.role === 'admin' || (req.user.role === 'owner' && isAuthorizedOwnerUser(req.user))) {
      return next();
    }

    if (req.user.role === 'customer') {
      const settings = await getShopSettings();
      if (settings?.allowCounterProductManipulation) {
        return next();
      }
    }

    return next(
      new ApiError(
        403,
        'Counter Person soda stock access is currently turned OFF by the Shop Owner.'
      )
    );
  } catch (error) {
    return next(error);
  }
};

/**
 * Allow Primary Owner, Admin, or Counter Person ('customer') to run a New Day reset.
 * Read-only Normal Owners are blocked.
 */
export const requirePrimaryOwnerOrCounter = (req, _res, next) => {
  if (!req.user) {
    return next(new ApiError(401, 'Authentication required.'));
  }

  if (req.user.role === 'admin' || req.user.role === 'customer') {
    return next();
  }

  if (req.user.role === 'owner' && isAuthorizedOwnerUser(req.user) && req.user.isPrimaryOwner) {
    return next();
  }

  return next(
    new ApiError(
      403,
      'Only the Primary Shop Owner or Counter Person can clear daily data for a new day.'
    )
  );
};
