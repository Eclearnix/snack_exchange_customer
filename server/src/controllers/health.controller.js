import { env } from '../config/env.js';
import { getDbStatus } from '../config/db.js';
import { sendSuccess } from '../utils/apiResponse.js';

/**
 * GET /api/health
 * Returns API operational status and MongoDB Atlas connection state.
 */
export const getHealth = (req, res) => {
  const dbStatus = getDbStatus();

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Snack Exchange API is healthy',
    data: {
      service: 'snack-exchange-api',
      environment: env.nodeEnv,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      database: dbStatus,
    },
  });
};
