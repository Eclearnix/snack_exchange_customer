import User from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { signAccessToken } from '../utils/jwt.js';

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
 * Authenticate an existing user (customer, owner, or admin) with email and password.
 */
export const loginUser = async ({ email, password }) => {
  const user = await User.findOne({ email }).select('+password');
  if (!user) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  const isPasswordValid = await user.comparePassword(password);
  if (!isPasswordValid) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  if (user.status !== 'active') {
    throw new ApiError(403, 'Your account is inactive. Please contact an administrator.');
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
 * Change authenticated user's password after verifying current password.
 */
export const changeUserPassword = async (userId, { currentPassword, newPassword }) => {
  const user = await User.findById(userId).select('+password');
  if (!user) {
    throw new ApiError(404, 'User not found.');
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
