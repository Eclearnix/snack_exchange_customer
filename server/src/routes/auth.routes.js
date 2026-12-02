import { Router } from 'express';
import {
  changePassword,
  getMe,
  googleAuth,
  login,
  register,
  registerOwner,
  updateMe,
} from '../controllers/auth.controller.js';
import {
  acceptOwnerInvite,
  previewOwnerInvite,
} from '../controllers/ownerTeam.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import {
  acceptOwnerInviteSchema,
  changePasswordSchema,
  googleAuthSchema,
  loginSchema,
  registerSchema,
  updateProfileSchema,
} from '../utils/auth.validation.js';

const router = Router();

router.post('/register', validateBody(registerSchema), register);
router.post('/register-owner', validateBody(registerSchema), registerOwner);
router.get('/owner-invite/:token', previewOwnerInvite);
router.post('/accept-owner-invite', validateBody(acceptOwnerInviteSchema), acceptOwnerInvite);
router.post('/login', validateBody(loginSchema), login);
router.post('/google', validateBody(googleAuthSchema), googleAuth);
router.get('/me', authenticate, getMe);
router.patch('/me', authenticate, validateBody(updateProfileSchema), updateMe);
router.patch('/password', authenticate, validateBody(changePasswordSchema), changePassword);

export default router;
