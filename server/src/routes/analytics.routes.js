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
  requirePrimaryOwnerOrCounter,
} from '../middleware/auth.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/customer', authorizeRoles('customer', 'owner', 'admin'), getCustomerAnalytics);
router.get('/owner', authorizeRoles('owner', 'admin'), getOwnerAnalytics);
router.post('/reset-day', authorizeRoles('customer', 'owner', 'admin'), requirePrimaryOwnerOrCounter, resetDayAnalytics);
router.get('/admin', authorizeRoles('admin'), getAdminAnalytics);

export default router;
