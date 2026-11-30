import { connectDB, getDbStatus } from '../config/db.js';
import { sendError } from '../utils/apiResponse.js';

/**
 * Ensure MongoDB Atlas is connected (attempting a fast reconnect if disconnected)
 * instead of letting Mongoose buffer queries until Axios times out.
 */
export const requireDatabase = async (_req, res, next) => {
  let status = getDbStatus();

  if (!status.connected && status.configured) {
    await connectDB();
    status = getDbStatus();
  }

  if (!status.connected) {
    return sendError(res, {
      statusCode: 503,
      message: `Database unavailable (${status.error || status.state}). Verify MONGO_URI in server/.env and ensure your IP is whitelisted in MongoDB Atlas Network Access.`,
    });
  }

  return next();
};
