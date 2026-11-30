import { getDbStatus } from '../config/db.js';
import { sendError } from '../utils/apiResponse.js';

/**
 * Fail fast when MongoDB Atlas is not connected instead of letting Mongoose buffer queries until timeout.
 */
export const requireDatabase = (_req, res, next) => {
  const status = getDbStatus();
  if (!status.connected) {
    return sendError(res, {
      statusCode: 503,
      message: `Database unavailable (${status.error || status.state}). Verify MONGO_URI in server/.env and ensure your IP is whitelisted in MongoDB Atlas Network Access.`,
    });
  }

  return next();
};
