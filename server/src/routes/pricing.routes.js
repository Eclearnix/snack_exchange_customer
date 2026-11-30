import { Router } from 'express';
import {
  getAllPrices,
  getMarketOverview,
  getPriceHistory,
  getProductPrice,
} from '../controllers/pricing.controller.js';
import { requireDatabase } from '../middleware/dbReady.middleware.js';

const router = Router();

router.use(requireDatabase);

router.get('/', getAllPrices);
router.get('/overview', getMarketOverview);
router.get('/:productId', getProductPrice);
router.get('/:productId/history', getPriceHistory);

export default router;
