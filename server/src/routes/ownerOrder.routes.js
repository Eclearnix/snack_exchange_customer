import { Router } from 'express';
import {
  changeOwnerOrderStatus,
  listOwnerOrders,
  removeAllOwnerOrders,
  removeOwnerOrder,
} from '../controllers/order.controller.js';
import {
  authenticate,
  authorizeRoles,
  requirePrimaryOwner,
} from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { updateOrderStatusSchema } from '../utils/order.validation.js';

const router = Router();

router.use(authenticate, authorizeRoles('owner', 'admin'));

router.get('/', listOwnerOrders);
router.delete('/', requirePrimaryOwner, removeAllOwnerOrders);
router.delete('/:id', requirePrimaryOwner, removeOwnerOrder);
router.patch('/:id/status', requirePrimaryOwner, validateBody(updateOrderStatusSchema), changeOwnerOrderStatus);

export default router;
