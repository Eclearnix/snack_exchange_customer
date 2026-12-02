import { connectDB, getDbStatus } from '../config/db.js';
import { sendError } from '../utils/apiResponse.js';

const RECONNECT_WAIT_CAP_MS = 12000;

/**
 * Ensure MongoDB Atlas is connected (attempting a bounded fast reconnect if disconnected)
 * instead of letting Mongoose buffer queries until Axios times out.
 */
export const ensureDatabaseReady = async () => {
  let status = getDbStatus();

  if (!status.connected && status.configured) {
    await Promise.race([
      connectDB(),
      new Promise((resolve) => setTimeout(resolve, RECONNECT_WAIT_CAP_MS)),
    ]);
    status = getDbStatus();
  }

  return status;
};

export const requireDatabase = async (_req, res, next) => {
  const status = await ensureDatabaseReady();

  if (!status.connected) {
    return sendError(res, {
      statusCode: 503,
      message: `Database unavailable (${status.error || status.state}). Verify MONGO_URI in server/.env and ensure your IP is whitelisted in MongoDB Atlas Network Access.`,
    });
  }

  return next();
};
