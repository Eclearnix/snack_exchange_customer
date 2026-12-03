import { connectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { sendError } from '../utils/apiResponse.js';

const isDatabaseNetworkError = (err) => {
  const name = String(err?.name || '');
  const message = String(err?.message || '');
  return (
    name === 'MongoNetworkError' ||
    name === 'MongoServerSelectionError' ||
    name === 'MongoNotConnectedError' ||
    message.includes('tlsv1 alert') ||
    message.includes('Client must be connected')
  );
};

/**
 * Handle unmatched routes with a consistent 404 response.
 */
export const notFoundHandler = (req, res) => {
  return sendError(res, {
    statusCode: 404,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
};

/**
 * Centralized Express error-handling middleware.
 */
export const errorHandler = (err, req, res, _next) => {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal Server Error';
  let errors = err.errors || null;

  if (isDatabaseNetworkError(err)) {
    statusCode = 503;
    message = 'Database connection was interrupted. Reconnecting to MongoDB Atlas...';
    connectDB({ force: true }).catch(() => {});
  }

  // Handle MongoDB duplicate key errors (e.g., unique email)
  if (err.code === 11000) {
    statusCode = 409;
    const duplicateField = Object.keys(err.keyPattern || {})[0] || 'field';
    message = `An account with this ${duplicateField} already exists.`;
  }

  // Handle Mongoose validation errors
  if (err.name === 'ValidationError') {
    statusCode = 400;
    const validationErrors = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message,
    }));
    message = validationErrors[0]?.message || 'Validation error';
    errors = validationErrors;
  }

  if (env.nodeEnv === 'development' && statusCode >= 500) {
    console.error(`[ERROR] ${req.method} ${req.originalUrl}:`, err);
  }

  return sendError(res, {
    statusCode,
    message,
    errors: errors || (env.nodeEnv === 'development' && statusCode >= 500 ? { stack: err.stack } : null),
  });
};
