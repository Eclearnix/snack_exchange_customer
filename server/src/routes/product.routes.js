import { Router } from 'express';
import { getProductById, getProducts } from '../controllers/product.controller.js';
import { optionalAuthenticate } from '../middleware/auth.middleware.js';
import { requireDatabase } from '../middleware/dbReady.middleware.js';

const router = Router();

router.use(requireDatabase, optionalAuthenticate);

router.get('/', getProducts);
router.get('/:id', getProductById);

export default router;
