import { Router } from 'express';
import { z } from 'zod';
import {
  changePassword,
  forgotPassword,
  getMe,
  googleAuth,
  login,
  register,
  registerOwner,
  resetPassword,
  updateMe,
  verifyCounterPin,
  verifyResetCode,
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
  forgotPasswordSchema,
  googleAuthSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
  verifyResetCodeSchema,
} from '../utils/auth.validation.js';

const router = Router();

router.post('/register', validateBody(registerSchema), register);
router.post('/register-owner', validateBody(registerSchema), registerOwner);
router.get('/owner-invite/:token', previewOwnerInvite);
router.post('/accept-owner-invite', validateBody(acceptOwnerInviteSchema), acceptOwnerInvite);
router.post('/login', validateBody(loginSchema), login);
router.post('/google', validateBody(googleAuthSchema), googleAuth);
router.post('/forgot-password', validateBody(forgotPasswordSchema), forgotPassword);
router.post('/verify-reset-code', validateBody(verifyResetCodeSchema), verifyResetCode);
router.post('/reset-password', validateBody(resetPasswordSchema), resetPassword);
const verifyCounterPinSchema = z.object({
  pin: z
    .string({ required_error: '6-digit Snack Exchange password is required' })
    .trim()
    .regex(/^\d{6}$/, 'Snack Exchange password must be exactly 6 digits'),
});

router.get('/me', authenticate, getMe);
router.post('/verify-counter-pin', authenticate, validateBody(verifyCounterPinSchema), verifyCounterPin);
router.patch('/me', authenticate, validateBody(updateProfileSchema), updateMe);
router.patch('/password', authenticate, validateBody(changePasswordSchema), changePassword);

export default router;
