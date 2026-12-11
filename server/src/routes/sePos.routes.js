import { Router } from 'express';
import { z } from 'zod';
import {
  checkout,
  getCatalog,
  listBills,
  migrateExistingSodas,
  removeLegacySodas,
  voidBill,
} from '../controllers/sePos.controller.js';
import {
  authenticate,
  authorizeRoles,
  requirePrimaryOwner,
} from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';

const router = Router();

const checkoutSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().trim().min(1),
        quantity: z.number().int().min(1),
      })
    )
    .min(1),
  paymentMethod: z.enum(['counter_cash', 'upi', 'card']).optional().default('counter_cash'),
  fulfillmentMode: z.enum(['walk_in', 'online_delivery']).optional().default('walk_in'),
  customerName: z.string().trim().max(100).optional().default('Walk-in Customer'),
  customerPhone: z.string().trim().max(30).optional().default(''),
  discountAmount: z.number().min(0).optional().default(0),
  notes: z.string().trim().max(200).optional().default(''),
});

const voidSchema = z.object({
  reason: z.string().trim().max(200).optional().default('Voided at SE POS'),
});

router.use(authenticate, authorizeRoles('owner', 'admin'));

router.get('/catalog', getCatalog);
router.get('/bills', listBills);
router.post('/checkout', requirePrimaryOwner, validateBody(checkoutSchema), checkout);
router.post('/bills/:orderId/void', requirePrimaryOwner, validateBody(voidSchema), voidBill);
router.post('/categorize-existing-sodas', requirePrimaryOwner, migrateExistingSodas);
router.post('/remove-legacy-sodas', requirePrimaryOwner, removeLegacySodas);

export default router;
