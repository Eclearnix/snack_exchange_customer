import { Router } from 'express';
import { triggerOwnerPriceBreak } from '../controllers/pricing.controller.js';
import {
  authenticate,
  authorizeRoles,
  requirePrimaryOwner,
} from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { manualPriceBreakSchema } from '../utils/pricing.validation.js';

const router = Router();

router.use(authenticate, authorizeRoles('owner', 'admin'), requirePrimaryOwner);

router.post('/:productId', validateBody(manualPriceBreakSchema), triggerOwnerPriceBreak);

export default router;
