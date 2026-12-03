import { Router } from 'express';
import {
  getOwnerInventory,
  getOwnerProductInventory,
  stockIn,
  updateOwnerInventory,
} from '../controllers/inventory.controller.js';
import {
  authenticate,
  authorizeRoles,
  requireOwnerReadOrEnabledCounter,
  requirePrimaryOwnerOrEnabledCounter,
} from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { stockInSchema, updateInventorySchema } from '../utils/inventory.validation.js';

const router = Router();

router.use(authenticate);

router.get('/', authorizeRoles('owner', 'admin', 'customer'), requireOwnerReadOrEnabledCounter, getOwnerInventory);
router.get('/:productId', authorizeRoles('owner', 'admin', 'customer'), requireOwnerReadOrEnabledCounter, getOwnerProductInventory);
router.post('/stock-in', authorizeRoles('owner', 'admin', 'customer'), requirePrimaryOwnerOrEnabledCounter, validateBody(stockInSchema), stockIn);
router.patch('/:productId', authorizeRoles('owner', 'admin', 'customer'), requirePrimaryOwnerOrEnabledCounter, validateBody(updateInventorySchema), updateOwnerInventory);

export default router;
