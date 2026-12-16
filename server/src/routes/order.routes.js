import { Router } from 'express';
import {
  cancelMyOrder,
  createOrder,
  deleteAllMyOrders,
  deleteMyOrder,
  getMyOrderById,
  getMyOrders,
} from '../controllers/order.controller.js';
import { authenticate, authorizeRoles } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { cancelOrderSchema, createOrderSchema } from '../utils/order.validation.js';

const router = Router();

router.use(authenticate, authorizeRoles('customer'));

router.post('/', validateBody(createOrderSchema), createOrder);
router.get('/my-orders', getMyOrders);
router.delete('/', deleteAllMyOrders);
router.get('/:id', getMyOrderById);
router.delete('/:id', deleteMyOrder);
router.patch('/:id/cancel', validateBody(cancelOrderSchema), cancelMyOrder);

export default router;
