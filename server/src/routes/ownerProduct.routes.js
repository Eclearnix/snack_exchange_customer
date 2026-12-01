import { Router } from 'express';
import {
  createOwnerProduct,
  deleteOwnerProduct,
  updateOwnerProduct,
  uploadOwnerProductImage,
} from '../controllers/product.controller.js';
import {
  authenticate,
  authorizeRoles,
  requirePrimaryOwner,
} from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import {
  createProductSchema,
  updateProductSchema,
  uploadProductImageSchema,
} from '../utils/product.validation.js';

const router = Router();

router.use(authenticate, authorizeRoles('owner', 'admin'), requirePrimaryOwner);

router.post('/upload-image', validateBody(uploadProductImageSchema), uploadOwnerProductImage);
router.post('/', validateBody(createProductSchema), createOwnerProduct);
router.patch('/:id', validateBody(updateProductSchema), updateOwnerProduct);
router.delete('/:id', deleteOwnerProduct);

export default router;
