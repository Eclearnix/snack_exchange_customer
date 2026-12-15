import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ApiError } from './ApiError.js';

const getSecret = () => {
  if (!env.jwtSecret) {
    throw new ApiError(500, 'Authentication configuration error: JWT_SECRET is not set.');
  }
  return env.jwtSecret;
};

/**
 * Sign a JWT access token containing user identity and role.
 */
export const signAccessToken = (user, extraClaims = {}) => {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      ...extraClaims,
    },
    getSecret(),
    {
      expiresIn: env.jwtExpiresIn,
    }
  );
};

/**
 * Verify and decode a JWT access token.
 */
export const verifyAccessToken = (token) => {
  return jwt.verify(token, getSecret());
};
