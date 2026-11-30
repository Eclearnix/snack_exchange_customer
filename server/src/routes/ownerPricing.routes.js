import { Router } from 'express';
import {
  evaluateOwnerProductPricing,
  getOwnerPricing,
  manualAdjustPrice,
  updateOwnerPricingConfig,
} from '../controllers/pricing.controller.js';
import { authenticate, authorizeRoles } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import {
  evaluateDemandSchema,
  manualPriceAdjustSchema,
  updatePriceConfigSchema,
} from '../utils/pricing.validation.js';

const router = Router();

router.use(authenticate, authorizeRoles('owner', 'admin'));

router.get('/', getOwnerPricing);
router.patch('/:productId', validateBody(updatePriceConfigSchema), updateOwnerPricingConfig);
router.post('/:productId/manual', validateBody(manualPriceAdjustSchema), manualAdjustPrice);
router.post('/:productId/evaluate', validateBody(evaluateDemandSchema), evaluateOwnerProductPricing);

export default router;
