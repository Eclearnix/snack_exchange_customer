import { Router } from 'express';
import { getProductById, getProducts } from '../controllers/product.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/', getProducts);
router.get('/:id', getProductById);

export default router;
