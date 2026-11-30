import { Router } from 'express';
import {
  createOwnerProduct,
  deleteOwnerProduct,
  updateOwnerProduct,
} from '../controllers/product.controller.js';
import { authenticate, authorizeRoles } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import {
  createProductSchema,
  updateProductSchema,
} from '../utils/product.validation.js';

const router = Router();

router.use(authenticate, authorizeRoles('owner', 'admin'));

router.post('/', validateBody(createProductSchema), createOwnerProduct);
router.patch('/:id', validateBody(updateProductSchema), updateOwnerProduct);
router.delete('/:id', deleteOwnerProduct);

export default router;
