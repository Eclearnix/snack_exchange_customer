import * as ownerTeamService from '../services/ownerTeam.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

/**
 * GET /api/owner/team
 */
export const getOwnerTeam = async (_req, res, next) => {
  try {
    const data = await ownerTeamService.getOwnerTeamOverview();
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Shop Owner team and invitations retrieved successfully',
      data,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/owner/team/invite
 */
export const sendInvite = async (req, res, next) => {
  try {
    const result = await ownerTeamService.createOwnerInvite(req.body, req.user);
    return sendSuccess(res, {
      statusCode: 201,
      message: result.emailSent
        ? `Invitation email sent to ${result.invite.email}`
        : `Invitation created for ${result.invite.email}. Share the invite link or send via Gmail.`,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/owner/team/invites/:id/resend
 */
export const resendInvite = async (req, res, next) => {
  try {
    const result = await ownerTeamService.resendOwnerInvite(req.params.id, req.user);
    return sendSuccess(res, {
      statusCode: 200,
      message: result.emailSent
        ? `Invitation email re-sent via SMTP to ${result.invite.email}`
        : `SMTP delivery failed for ${result.invite.email}: ${result.emailNotice}`,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * PATCH /api/owner/team/invites/:id/revoke
 */
export const revokeInvite = async (req, res, next) => {
  try {
    const invite = await ownerTeamService.revokeOwnerInvite(req.params.id);
    return sendSuccess(res, {
      statusCode: 200,
      message: `Invitation for ${invite.email} revoked`,
      data: { invite },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * DELETE /api/owner/team/invites/:id
 */
export const deleteInvite = async (req, res, next) => {
  try {
    const invite = await ownerTeamService.deleteOwnerInvite(req.params.id);
    return sendSuccess(res, {
      statusCode: 200,
      message: `Invitation record for ${invite.email} deleted`,
      data: { invite },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * PATCH /api/owner/team/:ownerId/primary
 */
export const transferPrimaryOwner = async (req, res, next) => {
  try {
    const result = await ownerTeamService.assignPrimaryOwner(req.params.ownerId, req.user);
    return sendSuccess(res, {
      statusCode: 200,
      message: `${result.assignedTo.name} (${result.assignedTo.email}) is now the Primary Owner`,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * DELETE /api/owner/team/:ownerId
 */
export const deletePartner = async (req, res, next) => {
  try {
    const result = await ownerTeamService.deletePartnerOwner(req.params.ownerId, req.user);
    return sendSuccess(res, {
      statusCode: 200,
      message: `${result.deletedOwner.name} (${result.deletedOwner.email}) removed. They will need a new Gmail invitation to sign in again.`,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/auth/owner-invite/:token
 */
export const previewOwnerInvite = async (req, res, next) => {
  try {
    const invite = await ownerTeamService.getInviteDetailsByToken(req.params.token);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Invitation is valid',
      data: { invite },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/auth/accept-owner-invite
 */
export const acceptOwnerInvite = async (req, res, next) => {
  try {
    const result = await ownerTeamService.acceptOwnerInvitation(req.body);
    return sendSuccess(res, {
      statusCode: 200,
      message: `Invitation accepted! You can now sign in with ${result.user.email}.`,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};
