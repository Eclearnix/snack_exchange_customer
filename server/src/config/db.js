import crypto from 'node:crypto';
import dns from 'node:dns';
import tls from 'node:tls';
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

const atlasSecureContext = tls.createSecureContext({
  secureOptions: crypto.constants.SSL_OP_NO_TICKET,
});

const isServerless = Boolean(
  process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME
);

const MONGO_OPTIONS = {
  serverSelectionTimeoutMS: isServerless ? 8000 : 12000,
  connectTimeoutMS: isServerless ? 8000 : 10000,
  socketTimeoutMS: 25000,
  maxIdleTimeMS: isServerless ? 10000 : 60000,
  heartbeatFrequencyMS: 10000,
  minPoolSize: isServerless ? 0 : 2,
  maxPoolSize: isServerless ? 2 : 6,
  retryWrites: true,
  retryReads: true,
  family: 4,
  autoSelectFamily: false,
  secureContext: atlasSecureContext,
};

export const isTransientTlsOrNetworkError = (error) => {
  const name = String(error?.name || '');
  const msg = String(error?.message || '');
  const code = String(error?.code || error?.cause?.code || '');
  return (
    name === 'MongoNetworkError' ||
    name === 'MongoServerSelectionError' ||
    name === 'MongoNotConnectedError' ||
    code.startsWith('ERR_SSL_') ||
    msg.includes('tlsv1 alert') ||
    msg.includes('SSL routines') ||
    msg.includes('ReplicaSetNoPrimary') ||
    msg.includes('ECONNRESET') ||
    msg.includes('ETIMEDOUT')
  );
};

const connectWithTimeout = () => mongoose.connect(env.mongoUri, MONGO_OPTIONS);

/**
 * Connect to MongoDB Atlas using Mongoose.
 * Deduplicates concurrent attempts, retries transient TLS/network blips with backoff,
 * and falls back to public DNS if local router refuses SRV lookups.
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
  if (!force && lastAttemptAt && now - lastAttemptAt < 1500) {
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

      if (isTransientTlsOrNetworkError(error)) {
        const retryDelays = isServerless ? [300] : [400, 1000];
        for (const delayMs of retryDelays) {
          try {
            await mongoose.disconnect().catch(() => {});
            await new Promise((resolve) => setTimeout(resolve, delayMs));
            const conn = await connectWithTimeout();
            lastDbError = null;
            console.log(
              `[DB] MongoDB reconnected after TLS/network retry: ${conn.connection.host}/${conn.connection.name}`
            );
            return true;
          } catch (retryError) {
            lastDbError = retryError.message;
          }
        }
        console.error(`[DB] MongoDB connection error: ${lastDbError}`);
        return false;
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
 * Execute an async database operation with one automatic reconnect + retry
 * when MongoDB Atlas triggers a transient TLS/network disconnect.
 */
export const withDbRetry = async (operation, { retries = 1 } = {}) => {
  try {
    return await operation();
  } catch (error) {
    if (retries > 0 && isTransientTlsOrNetworkError(error)) {
      await mongoose.disconnect().catch(() => {});
      await connectDB({ force: true });
      return operation();
    }
    throw error;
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
