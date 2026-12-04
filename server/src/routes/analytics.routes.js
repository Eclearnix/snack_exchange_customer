import { Router } from 'express';
import {
  getAdminAnalytics,
  getCustomerAnalytics,
  getOwnerAnalytics,
  resetDayAnalytics,
} from '../controllers/analytics.controller.js';
import {
  authenticate,
  authorizeRoles,
  requirePrimaryOwner,
} from '../middleware/auth.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/customer', authorizeRoles('customer', 'owner', 'admin'), getCustomerAnalytics);
router.get('/owner', authorizeRoles('owner', 'admin'), getOwnerAnalytics);
router.post('/reset-day', authorizeRoles('owner', 'admin'), requirePrimaryOwner, resetDayAnalytics);
router.get('/admin', authorizeRoles('admin'), getAdminAnalytics);

export default router;
