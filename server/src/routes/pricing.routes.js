import { Router } from 'express';
import {
  getAllPrices,
  getPriceHistory,
  getProductPrice,
} from '../controllers/pricing.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/', getAllPrices);
router.get('/:productId', getProductPrice);
router.get('/:productId/history', getPriceHistory);

export default router;
