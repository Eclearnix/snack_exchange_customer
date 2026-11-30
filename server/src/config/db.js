import mongoose from 'mongoose';
import { env } from './env.js';

const READY_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

let lastDbError = null;

/**
 * Connect to MongoDB Atlas using Mongoose.
 * If MONGO_URI is not configured yet, logs a clear warning without crashing the server
 * so the API health endpoint can still report the configuration state during setup.
 */
export const connectDB = async () => {
  if (!env.mongoUri) {
    lastDbError = 'MONGO_URI is not configured in server/.env';
    console.warn(`[DB] ${lastDbError}. Starting server without active database connection.`);
    return false;
  }

  try {
    const conn = await mongoose.connect(env.mongoUri, {
      serverSelectionTimeoutMS: 5000,
    });
    lastDbError = null;
    console.log(`[DB] MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
    return true;
  } catch (error) {
    lastDbError = error.message;
    console.error(`[DB] MongoDB connection error: ${error.message}`);
    return false;
  }
};

/**
 * Return current Mongoose connection metadata for health checks.
 */
export const getDbStatus = () => {
  const readyState = mongoose.connection.readyState;
  return {
    configured: Boolean(env.mongoUri),
    connected: readyState === 1,
    state: READY_STATES[readyState] || 'unknown',
    host: mongoose.connection.host || null,
    name: mongoose.connection.name || null,
    error: readyState === 1 ? null : lastDbError,
  };
};
