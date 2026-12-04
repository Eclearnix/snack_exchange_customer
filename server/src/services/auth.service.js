import crypto from 'node:crypto';
import OwnerInvite from '../models/OwnerInvite.js';
import User from '../models/User.js';
import { withDbRetry } from '../config/db.js';
import { env } from '../config/env.js';
import { isAuthorizedOwnerUser } from '../middleware/auth.middleware.js';
import { ApiError } from '../utils/ApiError.js';
import { signAccessToken } from '../utils/jwt.js';
import { isSmtpConfigured, sendPasswordResetEmail } from './email.service.js';

const RESET_OTP_TTL_MINUTES = 15;
const MAX_RESET_OTP_ATTEMPTS = 5;

const hashResetOtp = (email, code) =>
  crypto
    .createHash('sha256')
    .update(`${String(email).trim().toLowerCase()}:${String(code).trim()}:${env.jwtSecret}`)
    .digest('hex');

const timingSafeEqualHex = (hexA, hexB) => {
  if (!hexA || !hexB || hexA.length !== hexB.length) {
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(hexA, 'hex'), Buffer.from(hexB, 'hex'));
};

/**
 * Verify a Google OAuth accessToken or idToken directly with Google endpoints
 * and validate the audience against configured GOOGLE_CLIENT_ID.
 */
export const verifyGoogleToken = async ({ accessToken, idToken }) => {
  if (!env.googleClientId) {
    throw new ApiError(
      503,
      'Google Sign-In is not configured on the server. Set GOOGLE_CLIENT_ID in environment variables.'
    );
  }

  let profile = null;

  if (idToken) {
    const res = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`
    );
    if (!res.ok) {
      throw new ApiError(401, 'Invalid or expired Google credential.');
    }
    const payload = await res.json();
    if (payload.aud !== env.googleClientId) {
      throw new ApiError(401, 'Google credential does not belong to this application.');
    }
    if (payload.email_verified !== 'true' && payload.email_verified !== true) {
      throw new ApiError(401, 'Google account email is not verified.');
    }
    profile = {
      googleId: payload.sub,
      email: String(payload.email || '').trim().toLowerCase(),
      name: String(payload.name || payload.email?.split('@')[0] || 'Customer').trim(),
      avatar: payload.picture || '',
    };
  } else if (accessToken) {
    const [tokenInfoRes, userInfoRes] = await Promise.all([
      fetch(
        `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`
      ),
      fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
    ]);

    if (!tokenInfoRes.ok || !userInfoRes.ok) {
      throw new ApiError(401, 'Invalid or expired Google access token.');
    }

    const [tokenInfo, userInfo] = await Promise.all([
      tokenInfoRes.json(),
      userInfoRes.json(),
    ]);

    if (tokenInfo.aud !== env.googleClientId && tokenInfo.azp !== env.googleClientId) {
      throw new ApiError(401, 'Google access token does not belong to this application.');
    }

    const emailVerified = userInfo.email_verified === true || userInfo.email_verified === 'true';
    if (!emailVerified || !userInfo.email) {
      throw new ApiError(401, 'Google account email is not verified.');
    }

    profile = {
      googleId: userInfo.sub || tokenInfo.sub,
      email: String(userInfo.email).trim().toLowerCase(),
      name: String(userInfo.name || userInfo.email.split('@')[0] || 'Customer').trim(),
      avatar: userInfo.picture || '',
    };
  }

  if (!profile?.email || !profile?.googleId) {
    throw new ApiError(401, 'Unable to read verified Google account details.');
  }

  return profile;
};

const ensureInitialPrimaryOwnerState = async (user) => {
  if (!user || user.role !== 'owner') return user;

  if (user.email === env.primaryOwnerEmail) {
    let dirty = false;
    if (!user.ownerInviteAccepted) {
      user.ownerInviteAccepted = true;
      dirty = true;
    }
    const existingPrimary = await User.exists({
      role: 'owner',
      isPrimaryOwner: true,
    });
    if (!existingPrimary) {
      user.isPrimaryOwner = true;
      dirty = true;
    }
    if (dirty) {
      await user.save();
    }
  } else if (!user.ownerInviteAccepted) {
    const acceptedInvite = await OwnerInvite.findOne({
      email: user.email,
      status: 'accepted',
    });
    if (acceptedInvite) {
      user.ownerInviteAccepted = true;
      user.invitedBy = acceptedInvite.invitedBy;
      await user.save();
    }
  }

  return user;
};

/**
 * Register a new customer account.
 * Role is strictly enforced to 'customer' to prevent privilege escalation.
 */
export const registerCustomer = async ({ name, email, phone, password }) => {
  const existingUser = await User.findOne({ email });
  if (existingUser) {
    throw new ApiError(409, 'An account with this email already exists.');
  }

  const user = await User.create({
    name,
    email,
    phone,
    password,
    role: 'customer',
    status: 'active',
  });

  const token = signAccessToken(user);

  return {
    user: user.toJSON(),
    token,
  };
};

/**
 * Register a Shop Owner account (invite-only after initial primary Gmail bootstrap).
 */
export const registerOwner = async ({ name, email, phone, password, inviteToken }) => {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const isInitialOwnerEmail = normalizedEmail === env.primaryOwnerEmail;

  let matchedInvite = null;
  if (!isInitialOwnerEmail) {
    if (inviteToken) {
      matchedInvite = await OwnerInvite.findOne({
        token: inviteToken.trim(),
        email: normalizedEmail,
        status: { $in: ['pending', 'accepted'] },
      });
    } else {
      matchedInvite = await OwnerInvite.findOne({
        email: normalizedEmail,
        status: 'accepted',
      }).sort({ updatedAt: -1 });
    }

    if (!matchedInvite) {
      throw new ApiError(
        403,
        'Shop Owner access is invite-only. An accepted Gmail invitation is required.'
      );
    }

    if (matchedInvite.status === 'pending' && new Date(matchedInvite.expiresAt) < new Date()) {
      throw new ApiError(400, 'Your invitation has expired. Request a fresh invite from the Primary Owner.');
    }
  }

  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    if (existingUser.role === 'owner' && isAuthorizedOwnerUser(existingUser)) {
      throw new ApiError(409, 'An authorized Shop Owner account with this email already exists. Please Sign In.');
    }
    throw new ApiError(409, 'An account with this email already exists.');
  }

  const hasPrimaryOwner = await User.exists({ role: 'owner', isPrimaryOwner: true });

  const user = await User.create({
    name,
    email: normalizedEmail,
    phone,
    password,
    role: 'owner',
    status: 'active',
    isPrimaryOwner: isInitialOwnerEmail && !hasPrimaryOwner,
    ownerInviteAccepted: true,
    invitedBy: matchedInvite?.invitedBy || null,
  });

  if (matchedInvite && matchedInvite.status === 'pending') {
    matchedInvite.status = 'accepted';
    matchedInvite.acceptedAt = new Date();
    await matchedInvite.save();
  }

  const token = signAccessToken(user);

  return {
    user: user.toJSON(),
    token,
  };
};

/**
 * Authenticate an existing user (customer, owner, or admin) with email and password.
 */
export const loginUser = async ({ email, password, portal }) => {
  const user = await User.findOne({ email }).select('+password');
  if (!user) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  const isPasswordValid = user.password
    ? await user.comparePassword(password)
    : false;
  if (!isPasswordValid) {
    if (user.authProvider === 'google' && !user.password) {
      throw new ApiError(
        401,
        'This account uses Google Sign-In. Click "Continue with Google" to log in.'
      );
    }
    throw new ApiError(401, 'Invalid email or password.');
  }

  if (user.status !== 'active') {
    throw new ApiError(403, 'Your account is inactive. Please contact an administrator.');
  }

  if (portal === 'owner') {
    if (user.role === 'customer') {
      throw new ApiError(
        403,
        'This portal is strictly for Shop Owners. Please use the Customer Portal at http://localhost:5173.'
      );
    }

    await ensureInitialPrimaryOwnerState(user);

    if (!isAuthorizedOwnerUser(user)) {
      throw new ApiError(
        403,
        'Access restricted. Only authorized Shop Owners or invited owners who have accepted their invitation can sign in.'
      );
    }
  }

  const token = signAccessToken(user);

  return {
    user: user.toJSON(),
    token,
  };
};

/**
 * Fetch the currently authenticated user's profile.
 */
export const getCurrentUser = async (userId) => {
  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(404, 'User not found.');
  }

  await ensureInitialPrimaryOwnerState(user);
  return user.toJSON();
};

/**
 * Update authenticated user's profile fields (name and/or phone).
 */
export const updateUserProfile = async (userId, { name, phone }) => {
  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(404, 'User not found.');
  }

  if (name !== undefined) {
    user.name = name;
  }
  if (phone !== undefined) {
    user.phone = phone;
  }

  await user.save();
  return user.toJSON();
};

/**
 * Sign in or register a customer using a verified Google account.
 */
export const authenticateWithGoogle = async ({ accessToken, idToken }) => {
  const googleProfile = await verifyGoogleToken({ accessToken, idToken });

  return withDbRetry(async () => {
    let user = await User.findOne({
      $or: [{ googleId: googleProfile.googleId }, { email: googleProfile.email }],
    });

    if (!user) {
      user = await User.create({
        name: googleProfile.name.slice(0, 80),
        email: googleProfile.email,
        authProvider: 'google',
        googleId: googleProfile.googleId,
        avatar: googleProfile.avatar,
        role: 'customer',
        status: 'active',
      });
    } else {
      if (user.status !== 'active') {
        throw new ApiError(403, 'Your account is inactive. Please contact an administrator.');
      }

      let updated = false;
      if (!user.googleId) {
        user.googleId = googleProfile.googleId;
        updated = true;
      }
      if (!user.avatar && googleProfile.avatar) {
        user.avatar = googleProfile.avatar;
        updated = true;
      }
      if (updated) {
        await user.save();
      }
    }

    const token = signAccessToken(user);

    return {
      user: user.toJSON(),
      token,
    };
  });
};

/**
 * Change or set an authenticated user's local password after verifying either their
 * current password or a fresh Google OAuth token matching this account's email.
 */
export const changeUserPassword = async (
  userId,
  { currentPassword, newPassword, accessToken, idToken }
) => {
  const user = await User.findById(userId).select('+password');
  if (!user) {
    throw new ApiError(404, 'User not found.');
  }

  if (accessToken || idToken) {
    const googleProfile = await verifyGoogleToken({ accessToken, idToken });
    const emailMatches = googleProfile.email === user.email;
    const googleIdMatches = user.googleId && user.googleId === googleProfile.googleId;
    if (!emailMatches && !googleIdMatches) {
      throw new ApiError(
        403,
        `Google verification email (${googleProfile.email}) does not match your account (${user.email}).`
      );
    }

    if (!user.googleId) {
      user.googleId = googleProfile.googleId;
    }
    user.password = newPassword;
    await user.save();
    return { updated: true };
  }

  if (!user.password) {
    throw new ApiError(
      400,
      'This account does not have a local password yet. Click "Verify with Google & Set Password" to set one.'
    );
  }

  const isCurrentValid = await user.comparePassword(currentPassword);
  if (!isCurrentValid) {
    throw new ApiError(400, 'Current password is incorrect.');
  }

  if (currentPassword === newPassword) {
    throw new ApiError(400, 'New password must be different from your current password.');
  }

  user.password = newPassword;
  await user.save();
  return { updated: true };
};

const verifyUserResetCode = async (user, code) => {
  if (
    !user ||
    !user.resetPasswordCodeHash ||
    !user.resetPasswordExpiresAt ||
    new Date(user.resetPasswordExpiresAt) < new Date()
  ) {
    throw new ApiError(400, 'Verification code is invalid or has expired. Please request a new code.');
  }

  if ((user.resetPasswordAttempts || 0) >= MAX_RESET_OTP_ATTEMPTS) {
    user.resetPasswordCodeHash = null;
    user.resetPasswordExpiresAt = null;
    user.resetPasswordAttempts = 0;
    await withDbRetry(() => user.save());
    throw new ApiError(429, 'Too many invalid code attempts. Please request a new verification code.');
  }

  const expectedHash = hashResetOtp(user.email, code);
  if (!timingSafeEqualHex(user.resetPasswordCodeHash, expectedHash)) {
    const nextAttempts = (user.resetPasswordAttempts || 0) + 1;
    user.resetPasswordAttempts = nextAttempts;
    if (nextAttempts >= MAX_RESET_OTP_ATTEMPTS) {
      user.resetPasswordCodeHash = null;
      user.resetPasswordExpiresAt = null;
      user.resetPasswordAttempts = 0;
    }
    await withDbRetry(() => user.save());
    throw new ApiError(400, 'Incorrect verification code. Please check your email and try again.');
  }
};

/**
 * Generate a 6-digit password reset code and send it to the user's email.
 */
export const requestPasswordReset = async ({ email }) => {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const user = await withDbRetry(() =>
    User.findOne({ email: normalizedEmail }).select(
      '+resetPasswordCodeHash +resetPasswordExpiresAt +resetPasswordAttempts'
    )
  );

  // Do not leak whether an email address is registered when email delivery is active
  if (!user || user.status !== 'active') {
    if (!isSmtpConfigured() && env.nodeEnv !== 'production') {
      throw new ApiError(404, 'No active account found with that email address.');
    }
    return {
      sent: true,
      emailSent: true,
      expiresInMinutes: RESET_OTP_TTL_MINUTES,
    };
  }

  const otpCode = String(crypto.randomInt(100000, 1000000));
  user.resetPasswordCodeHash = hashResetOtp(user.email, otpCode);
  user.resetPasswordExpiresAt = new Date(Date.now() + RESET_OTP_TTL_MINUTES * 60 * 1000);
  user.resetPasswordAttempts = 0;
  await withDbRetry(() => user.save());

  const emailResult = await sendPasswordResetEmail({
    toEmail: user.email,
    name: user.name,
    otpCode,
    expiresMinutes: RESET_OTP_TTL_MINUTES,
  });

  if (emailResult.sent) {
    return {
      sent: true,
      emailSent: true,
      expiresInMinutes: RESET_OTP_TTL_MINUTES,
    };
  }

  if (!isSmtpConfigured()) {
    if (env.nodeEnv !== 'production') {
      console.warn(`[AUTH] SMTP not configured. Password reset code for ${user.email}: ${otpCode}`);
      return {
        sent: true,
        emailSent: false,
        devCode: otpCode,
        expiresInMinutes: RESET_OTP_TTL_MINUTES,
      };
    }

    user.resetPasswordCodeHash = null;
    user.resetPasswordExpiresAt = null;
    user.resetPasswordAttempts = 0;
    await withDbRetry(() => user.save());
    throw new ApiError(
      503,
      'Email delivery is not configured on the server. Please contact an administrator.'
    );
  }

  user.resetPasswordCodeHash = null;
  user.resetPasswordExpiresAt = null;
  user.resetPasswordAttempts = 0;
  await withDbRetry(() => user.save());
  throw new ApiError(
    503,
    emailResult.error || 'Unable to send verification email right now. Please try again shortly.'
  );
};

/**
 * Verify a 6-digit password reset code before allowing the user to submit a new password.
 */
export const verifyPasswordResetCode = async ({ email, code }) => {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const user = await withDbRetry(() =>
    User.findOne({ email: normalizedEmail }).select(
      '+resetPasswordCodeHash +resetPasswordExpiresAt +resetPasswordAttempts'
    )
  );

  await verifyUserResetCode(user, code);
  return { verified: true };
};

/**
 * Reset the user's password after verifying their 6-digit email code.
 */
export const resetPasswordWithCode = async ({ email, code, newPassword }) => {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const user = await withDbRetry(() =>
    User.findOne({ email: normalizedEmail }).select(
      '+password +resetPasswordCodeHash +resetPasswordExpiresAt +resetPasswordAttempts'
    )
  );

  await verifyUserResetCode(user, code);

  user.password = newPassword;
  user.resetPasswordCodeHash = null;
  user.resetPasswordExpiresAt = null;
  user.resetPasswordAttempts = 0;
  await withDbRetry(() => user.save());

  return { reset: true };
};
