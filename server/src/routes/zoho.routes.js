import { Router } from 'express';
import { z } from 'zod';
import {
  createAuthUrl,
  disconnectZoho,
  getZohoStatus,
  oauthCallback,
  refreshToken,
  selectOrganization,
  verifyConnection,
} from '../controllers/zohoAuth.controller.js';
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

export default router;
