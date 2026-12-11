import { Router } from 'express';
import { z } from 'zod';
import {
  clearLogs,
  createAuthUrl,
  disconnectZoho,
  getZohoStatus,
  oauthCallback,
  refreshToken,
  selectOrganization,
  verifyConnection,
} from '../controllers/zohoAuth.controller.js';
import {
  getRemoteZohoItems,
  getZohoProductMappings,
  mapProductToZoho,
  syncZohoProducts,
} from '../controllers/zohoProduct.controller.js';
import {
  authenticate,
  authorizeRoles,
  requirePrimaryOwner,
} from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';

const router = Router();

const authUrlSchema = z.object({
  returnUrl: z.string().trim().url().optional(),
});

const organizationSelectSchema = z.object({
  organizationId: z.string({ required_error: 'organizationId is required' }).trim().min(1),
});

const syncProductsSchema = z.object({
  importNew: z.boolean().optional().default(false),
});

const mapProductSchema = z.object({
  zohoItemId: z.string().trim().max(80).optional().default(''),
  sku: z.string().trim().max(80).optional(),
});

// Public browser OAuth redirect from Zoho Accounts server (validated by one-time DB state)
router.get('/auth/callback', oauthCallback);

// Authenticated Shop Owner / Admin routes
router.use(authenticate, authorizeRoles('owner', 'admin'));

router.get('/status', getZohoStatus);
router.post('/auth/url', requirePrimaryOwner, validateBody(authUrlSchema), createAuthUrl);
router.post('/auth/refresh', requirePrimaryOwner, refreshToken);
router.post('/auth/verify', requirePrimaryOwner, verifyConnection);
router.patch(
  '/organization',
  requirePrimaryOwner,
  validateBody(organizationSelectSchema),
  selectOrganization
);
router.post('/auth/disconnect', requirePrimaryOwner, disconnectZoho);
router.delete('/logs', requirePrimaryOwner, clearLogs);

// Phase 3: Zoho POS Product & SKU synchronization
router.get('/products', getZohoProductMappings);
router.get('/products/remote', requirePrimaryOwner, getRemoteZohoItems);
router.post('/products/sync', requirePrimaryOwner, validateBody(syncProductsSchema), syncZohoProducts);
router.patch(
  '/products/:productId/map',
  requirePrimaryOwner,
  validateBody(mapProductSchema),
  mapProductToZoho
);

export default router;
