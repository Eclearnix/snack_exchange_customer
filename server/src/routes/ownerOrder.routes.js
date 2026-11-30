import { Router } from 'express';
import {
  changeOwnerOrderStatus,
  listOwnerOrders,
} from '../controllers/order.controller.js';
import { authenticate, authorizeRoles } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { updateOrderStatusSchema } from '../utils/order.validation.js';

const router = Router();

router.use(authenticate, authorizeRoles('owner', 'admin'));

router.get('/', listOwnerOrders);
router.patch('/:id/status', validateBody(updateOrderStatusSchema), changeOwnerOrderStatus);

export default router;
