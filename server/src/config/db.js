import dns from 'node:dns';
import mongoose from 'mongoose';
import { env } from './env.js';

const READY_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

let lastDbError = null;
let lastAttemptAt = 0;
let connectingPromise = null;

mongoose.connection.on('connected', () => {
  lastDbError = null;
});

mongoose.connection.on('error', (err) => {
  lastDbError = err.message;
});

const connectWithTimeout = () =>
  mongoose.connect(env.mongoUri, {
    serverSelectionTimeoutMS: 8000,
    connectTimeoutMS: 8000,
    family: 4,
  });

/**
 * Connect to MongoDB Atlas using Mongoose.
 * Deduplicates concurrent attempts and retries with public DNS if local router refuses SRV lookups.
 */
export const connectDB = async ({ force = false } = {}) => {
  if (!env.mongoUri) {
    lastDbError = 'MONGO_URI is not configured in server/.env';
    console.warn(`[DB] ${lastDbError}. Starting server without active database connection.`);
    return false;
  }

  if (mongoose.connection.readyState === 1) {
    return true;
  }

  if (connectingPromise) {
    return connectingPromise;
  }

  const now = Date.now();
  if (!force && lastAttemptAt && now - lastAttemptAt < 3000) {
    return false;
  }
  lastAttemptAt = now;

  connectingPromise = (async () => {
    try {
      const conn = await connectWithTimeout();
      lastDbError = null;
      console.log(`[DB] MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
      return true;
    } catch (error) {
      if (error.message?.includes('querySrv') && env.mongoUri.startsWith('mongodb+srv://')) {
        try {
          console.warn('[DB] SRV DNS lookup refused by local DNS; retrying with public DNS (8.8.8.8, 1.1.1.1)...');
          dns.setServers(['8.8.8.8', '1.1.1.1']);
          const conn = await connectWithTimeout();
          lastDbError = null;
          console.log(`[DB] MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
          return true;
        } catch (retryError) {
          lastDbError = retryError.message;
          console.error(`[DB] MongoDB connection error: ${retryError.message}`);
          return false;
        }
      }

      lastDbError = error.message;
      console.error(`[DB] MongoDB connection error: ${error.message}`);
      return false;
    } finally {
      connectingPromise = null;
    }
  })();

  return connectingPromise;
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
