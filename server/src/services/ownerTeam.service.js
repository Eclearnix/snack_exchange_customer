import crypto from 'node:crypto';
import mongoose from 'mongoose';
import OwnerInvite from '../models/OwnerInvite.js';
import User from '../models/User.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { isAuthorizedOwnerUser } from '../middleware/auth.middleware.js';
import { emitOwnerTeamUpdated } from '../sockets/socket.js';
import { isSmtpConfigured, sendOwnerInviteEmail } from './email.service.js';

const INVITE_EXPIRY_DAYS = 7;
const MAX_FULL_ACCESS_OWNERS = 3;

const countFullAccessOwners = () =>
  User.countDocuments({
    role: 'owner',
    status: 'active',
    isPrimaryOwner: true,
  });

export const buildInviteLink = (token) => `${env.ownerPortalUrl}/accept-invite?token=${token}`;

/**
 * List all authorized Shop Owners and Owner Invitations.
 */
export const getOwnerTeamOverview = async () => {
  const [ownersRaw, invitesRaw] = await Promise.all([
    User.find({ role: 'owner' }).sort({ isPrimaryOwner: -1, createdAt: 1 }).lean(),
    OwnerInvite.find({})
      .populate('invitedBy', 'name email')
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  const owners = ownersRaw.filter((u) => isAuthorizedOwnerUser(u));
  const invites = invitesRaw.map((inv) => ({
    ...inv,
    inviteLink: inv.status === 'pending' ? buildInviteLink(inv.token) : '',
  }));

  return {
    primaryOwnerEmail: env.primaryOwnerEmail,
    smtpConfigured: isSmtpConfigured(),
    smtpSender: env.gmailUser || '',
    owners,
    invites,
  };
};

/**
 * Create (or refresh) a Shop Owner invitation and attempt Gmail delivery.
 */
export const createOwnerInvite = async ({ email, name = '' }, actingUser) => {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedEmail) {
    throw new ApiError(400, 'Invitee Gmail address is required.');
  }

  if (normalizedEmail === actingUser.email.toLowerCase()) {
    throw new ApiError(400, 'You are already a Shop Owner.');
  }

  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser && isAuthorizedOwnerUser(existingUser)) {
    throw new ApiError(409, `${normalizedEmail} is already an active Shop Owner.`);
  }

  // Revoke previous pending invites for the same email before issuing a fresh token
  await OwnerInvite.updateMany(
    { email: normalizedEmail, status: 'pending' },
    { $set: { status: 'revoked' } }
  );

  const token = crypto.randomBytes(24).toString('hex');
  const expiresAt = new Date(Date.now() + INVITE_EXPIRY_DAYS * 24 * 60 * 60 * 1000);
  const inviteLink = buildInviteLink(token);

  const emailResult = await sendOwnerInviteEmail({
    toEmail: normalizedEmail,
    inviteeName: name.trim(),
    inviterName: actingUser.name,
    inviterEmail: actingUser.email,
    inviteLink,
  });

  const invite = await OwnerInvite.create({
    email: normalizedEmail,
    name: name.trim(),
    token,
    status: 'pending',
    invitedBy: actingUser._id,
    expiresAt,
    emailSent: emailResult.sent,
    emailError: emailResult.error,
  });

  const populated = await OwnerInvite.findById(invite._id)
    .populate('invitedBy', 'name email')
    .lean();

  emitOwnerTeamUpdated({ action: 'invite_sent', email: invite.email });

  return {
    invite: {
      ...populated,
      inviteLink,
    },
    inviteLink,
    emailSent: emailResult.sent,
    emailNotice: emailResult.error,
  };
};

/**
 * Resend an existing pending Shop Owner invitation via SMTP.
 */
export const resendOwnerInvite = async (inviteId, actingUser) => {
  if (!mongoose.Types.ObjectId.isValid(inviteId)) {
    throw new ApiError(400, 'Invalid invitation ID.');
  }

  const invite = await OwnerInvite.findById(inviteId);
  if (!invite) {
    throw new ApiError(404, 'Invitation not found.');
  }
  if (invite.status !== 'pending') {
    throw new ApiError(400, `Cannot resend an invitation that is already ${invite.status}.`);
  }

  const inviteLink = buildInviteLink(invite.token);
  const emailResult = await sendOwnerInviteEmail({
    toEmail: invite.email,
    inviteeName: invite.name,
    inviterName: actingUser.name,
    inviterEmail: actingUser.email,
    inviteLink,
  });

  invite.emailSent = emailResult.sent;
  invite.emailError = emailResult.error;
  await invite.save();

  const populated = await OwnerInvite.findById(invite._id)
    .populate('invitedBy', 'name email')
    .lean();

  emitOwnerTeamUpdated({ action: 'invite_sent', email: invite.email });

  return {
    invite: {
      ...populated,
      inviteLink,
    },
    inviteLink,
    emailSent: emailResult.sent,
    emailNotice: emailResult.error,
  };
};

/**
 * Revoke a pending Shop Owner invitation.
 */
export const revokeOwnerInvite = async (inviteId) => {
  if (!mongoose.Types.ObjectId.isValid(inviteId)) {
    throw new ApiError(400, 'Invalid invitation ID.');
  }

  const invite = await OwnerInvite.findById(inviteId);
  if (!invite) {
    throw new ApiError(404, 'Invitation not found.');
  }
  if (invite.status !== 'pending') {
    throw new ApiError(400, `Cannot revoke an invitation that is already ${invite.status}.`);
  }

  invite.status = 'revoked';
  await invite.save();
  emitOwnerTeamUpdated({ action: 'invite_revoked', inviteId: invite._id.toString() });
  return invite;
};

/**
 * Permanently delete a Shop Owner invitation record.
 */
export const deleteOwnerInvite = async (inviteId) => {
  if (!mongoose.Types.ObjectId.isValid(inviteId)) {
    throw new ApiError(400, 'Invalid invitation ID.');
  }

  const deleted = await OwnerInvite.findByIdAndDelete(inviteId);
  if (!deleted) {
    throw new ApiError(404, 'Invitation not found.');
  }

  emitOwnerTeamUpdated({ action: 'invite_deleted', inviteId: deleted._id.toString() });
  return deleted;
};

/**
 * Toggle full manipulation access (max 3 Shop Owners) or View-Only access.
 */
export const assignPrimaryOwner = async (targetOwnerId, actingUser) => {
  if (!mongoose.Types.ObjectId.isValid(targetOwnerId)) {
    throw new ApiError(400, 'Invalid owner user ID.');
  }

  const targetOwner = await User.findById(targetOwnerId);
  if (!targetOwner || !isAuthorizedOwnerUser(targetOwner) || targetOwner.role !== 'owner') {
    throw new ApiError(404, 'Target authorized Shop Owner not found.');
  }

  if (targetOwner.status !== 'active') {
    throw new ApiError(400, 'Cannot update access for an inactive owner.');
  }

  if (targetOwner.isPrimaryOwner) {
    if (targetOwner._id.equals(actingUser._id)) {
      throw new ApiError(400, 'You cannot remove your own full access.');
    }
    if (targetOwner.email.toLowerCase() === env.primaryOwnerEmail) {
      throw new ApiError(400, 'Cannot remove full access from the starting Shop Owner.');
    }
    targetOwner.isPrimaryOwner = false;
    await targetOwner.save();
  } else {
    const fullAccessCount = await countFullAccessOwners();
    if (fullAccessCount >= MAX_FULL_ACCESS_OWNERS) {
      throw new ApiError(
        400,
        `Only ${MAX_FULL_ACCESS_OWNERS} Shop Owners can have full product manipulation access. Set one to View-Only first.`
      );
    }
    targetOwner.isPrimaryOwner = true;
    targetOwner.ownerInviteAccepted = true;
    await targetOwner.save();
  }

  const overview = await getOwnerTeamOverview();
  emitOwnerTeamUpdated({
    action: 'primary_assigned',
    primaryOwnerId: targetOwner._id.toString(),
    primaryOwnerEmail: targetOwner.email,
  });
  return {
    assignedTo: targetOwner.toJSON(),
    previousPrimaryId: actingUser._id.toString(),
    ...overview,
  };
};

/**
 * Permanently remove a Partner (non-Primary) Shop Owner and revoke their invites
 * so they cannot sign in again without receiving a fresh Gmail invitation.
 */
export const deletePartnerOwner = async (targetOwnerId, actingUser) => {
  if (!mongoose.Types.ObjectId.isValid(targetOwnerId)) {
    throw new ApiError(400, 'Invalid owner user ID.');
  }

  const targetOwner = await User.findById(targetOwnerId);
  if (!targetOwner || !isAuthorizedOwnerUser(targetOwner) || targetOwner.role !== 'owner') {
    throw new ApiError(404, 'Partner Shop Owner not found.');
  }

  if (targetOwner._id.equals(actingUser._id)) {
    throw new ApiError(400, 'You cannot delete your own account.');
  }

  if (targetOwner.isPrimaryOwner) {
    throw new ApiError(
      400,
      'Cannot delete the Main Owner. Transfer Main Owner control first if needed.'
    );
  }

  if (targetOwner.email.toLowerCase() === env.primaryOwnerEmail) {
    throw new ApiError(400, 'Cannot delete the starting shop owner account.');
  }

  await OwnerInvite.updateMany(
    {
      email: targetOwner.email.toLowerCase(),
      status: { $in: ['pending', 'accepted'] },
    },
    { $set: { status: 'revoked' } }
  );

  await User.findByIdAndDelete(targetOwner._id);

  const overview = await getOwnerTeamOverview();
  emitOwnerTeamUpdated({
    action: 'owner_deleted',
    deletedOwnerId: targetOwner._id.toString(),
    email: targetOwner.email,
  });

  return {
    deletedOwner: {
      _id: targetOwner._id,
      name: targetOwner.name,
      email: targetOwner.email,
    },
    ...overview,
  };
};

/**
 * Publicly inspect a pending invitation by token before accepting.
 */
export const getInviteDetailsByToken = async (token) => {
  const cleanToken = String(token || '').trim();
  if (!cleanToken) {
    throw new ApiError(400, 'Invitation token is required.');
  }

  const invite = await OwnerInvite.findOne({ token: cleanToken })
    .populate('invitedBy', 'name email')
    .lean();

  if (!invite) {
    throw new ApiError(404, 'Invitation not found or invalid.');
  }

  if (invite.status === 'accepted') {
    throw new ApiError(400, 'This invitation has already been accepted. Please sign in.');
  }

  if (invite.status === 'revoked') {
    throw new ApiError(400, 'This invitation has been revoked by the Primary Owner.');
  }

  if (new Date(invite.expiresAt) < new Date()) {
    throw new ApiError(400, 'This invitation has expired. Ask the Primary Owner for a new invite.');
  }

  const existingUser = await User.findOne({ email: invite.email }).select('name email role').lean();

  return {
    email: invite.email,
    name: invite.name,
    status: invite.status,
    expiresAt: invite.expiresAt,
    invitedBy: invite.invitedBy,
    existingAccount: Boolean(existingUser),
  };
};

/**
 * Accept a Shop Owner invitation token and activate/create the Normal Owner account.
 */
export const acceptOwnerInvitation = async ({ token, name, phone, password }) => {
  const cleanToken = String(token || '').trim();
  if (!cleanToken) {
    throw new ApiError(400, 'Invitation token is required.');
  }

  const invite = await OwnerInvite.findOne({ token: cleanToken });
  if (!invite) {
    throw new ApiError(404, 'Invitation not found or invalid.');
  }

  if (invite.status !== 'pending') {
    throw new ApiError(400, `This invitation is already ${invite.status}.`);
  }

  if (new Date(invite.expiresAt) < new Date()) {
    throw new ApiError(400, 'This invitation has expired. Ask the Primary Owner for a new invite.');
  }

  let user = await User.findOne({ email: invite.email }).select('+password');
  const fullAccessCount = await countFullAccessOwners();
  const grantFullAccess =
    Boolean(user?.isPrimaryOwner) || fullAccessCount < MAX_FULL_ACCESS_OWNERS;

  if (user) {
    user.role = 'owner';
    user.status = 'active';
    user.isPrimaryOwner = grantFullAccess;
    user.ownerInviteAccepted = true;
    user.invitedBy = invite.invitedBy;
    if (name?.trim()) user.name = name.trim();
    if (phone?.trim()) user.phone = phone.trim();
    if (password) user.password = password;
    await user.save();
  } else {
    if (!name?.trim() || !password) {
      throw new ApiError(400, 'Name and password are required to accept this invitation.');
    }
    user = await User.create({
      name: name.trim(),
      email: invite.email,
      phone: phone?.trim() || '',
      password,
      role: 'owner',
      status: 'active',
      isPrimaryOwner: grantFullAccess,
      ownerInviteAccepted: true,
      invitedBy: invite.invitedBy,
    });
  }

  invite.status = 'accepted';
  invite.acceptedAt = new Date();
  await invite.save();

  emitOwnerTeamUpdated({ action: 'invite_accepted', email: user.email });

  return {
    user: user.toJSON(),
    invite: invite.toJSON(),
  };
};
