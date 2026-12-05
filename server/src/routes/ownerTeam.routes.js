import { Router } from 'express';
import {
  deleteInvite,
  deletePartner,
  getOwnerTeam,
  resendInvite,
  revokeInvite,
  sendInvite,
  transferPrimaryOwner,
} from '../controllers/ownerTeam.controller.js';
import {
  authenticate,
  authorizeRoles,
  requirePrimaryOwner,
} from '../middleware/auth.middleware.js';
import { validateBody } from '../middleware/validate.middleware.js';
import { inviteOwnerSchema } from '../utils/auth.validation.js';

const router = Router();

router.use(authenticate, authorizeRoles('owner', 'admin'));

router.get('/', getOwnerTeam);
router.post('/invite', requirePrimaryOwner, validateBody(inviteOwnerSchema), sendInvite);
router.post('/invites/:id/resend', requirePrimaryOwner, resendInvite);
router.patch('/invites/:id/revoke', requirePrimaryOwner, revokeInvite);
router.delete('/invites/:id', requirePrimaryOwner, deleteInvite);
router.patch('/:ownerId/primary', requirePrimaryOwner, transferPrimaryOwner);
router.delete('/:ownerId', requirePrimaryOwner, deletePartner);

export default router;
