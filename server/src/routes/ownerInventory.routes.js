import { Router } from 'express';
import {
  getOwnerInventory,
  getOwnerProductInventory,
  stockIn,
  updateOwnerInventory,
} from '../controllers/inventory.controller.js';
import { authenticate, authorizeRoles } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { stockInSchema, updateInventorySchema } from '../utils/inventory.validation.js';

const router = Router();

router.use(authenticate, authorizeRoles('owner', 'admin'));

router.get('/', getOwnerInventory);
router.get('/:productId', getOwnerProductInventory);
router.post('/stock-in', validateBody(stockInSchema), stockIn);
router.patch('/:productId', validateBody(updateInventorySchema), updateOwnerInventory);

export default router;
