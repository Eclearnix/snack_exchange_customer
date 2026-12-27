import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import healthRoutes from './routes/health.routes.js';
import authRoutes from './routes/auth.routes.js';
import productRoutes from './routes/product.routes.js';
import ownerProductRoutes from './routes/ownerProduct.routes.js';
import ownerInventoryRoutes from './routes/ownerInventory.routes.js';
import pricingRoutes from './routes/pricing.routes.js';
import ownerPricingRoutes from './routes/ownerPricing.routes.js';
import ownerPriceBreakRoutes from './routes/ownerPriceBreak.routes.js';
import orderRoutes from './routes/order.routes.js';
import ownerOrderRoutes from './routes/ownerOrder.routes.js';
import ownerTeamRoutes from './routes/ownerTeam.routes.js';
import analyticsRoutes from './routes/analytics.routes.js';
import shopSettingRoutes from './routes/shopSetting.routes.js';
import menuOrderRoutes from './routes/menuOrder.routes.js';
import zohoRoutes from './routes/zoho.routes.js';
import localInventoryRoutes from './routes/localInventory.routes.js';
import sePosRoutes from './routes/sePos.routes.js';
import { requireDatabase } from './middleware/dbReady.middleware.js';
import { errorHandler, notFoundHandler } from './middleware/error.middleware.js';
import { sendSuccess } from './utils/apiResponse.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsDir = path.resolve(__dirname, '../uploads');

const app = express();

// Trust reverse-proxy headers (X-Forwarded-For on Vercel / cloud hosts) for rate limiting
app.set('trust proxy', 1);

// Security HTTP headers (allow cross-origin image loading for Customer & Owner portals)
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

// CORS configuration supporting Customer, Shop Owner, and Admin frontend origins
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || env.clientUrls.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  })
);

// Request body parsing (allow base64 product image & advertisement uploads)
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

// Static uploaded product images
app.use('/uploads', express.static(uploadsDir));

// HTTP request logging
app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev'));

// API rate limiting (generous across shared Campus/Wi-Fi networks and live polling)
const apiLimiter = rateLimit({
  windowMs: env.rateLimitWindowMs,
  max: Math.max(env.rateLimitMax, 1000),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many requests, please try again later.',
  },
});
app.use('/api', apiLimiter);

// Root info endpoint
app.get('/', (req, res) => {
  return sendSuccess(res, {
    message: 'Welcome to Snack Exchange API',
    data: {
      healthEndpoint: '/api/health',
    },
  });
});

// Modular API routes
app.use('/api/health', healthRoutes);
app.use('/api/auth', requireDatabase, authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/owner/products', ownerProductRoutes);
app.use('/api/owner/inventory', ownerInventoryRoutes);
app.use('/api/owner/local-inventory', requireDatabase, localInventoryRoutes);
app.use('/api/owner/pos', requireDatabase, sePosRoutes);
app.use('/api/prices', pricingRoutes);
app.use('/api/owner/pricing', ownerPricingRoutes);
app.use('/api/owner/price-break', ownerPriceBreakRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/owner/orders', ownerOrderRoutes);
app.use('/api/owner/team', ownerTeamRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/settings', shopSettingRoutes);
app.use('/api/menu-orders', requireDatabase, menuOrderRoutes);
app.use('/api/zoho', requireDatabase, zohoRoutes);

// 404 & centralized error handling
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
