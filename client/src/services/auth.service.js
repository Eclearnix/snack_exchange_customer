import api from './api';

export const registerCustomer = (payload) => {
  return api.post('/auth/register', payload);
};

export const loginUser = (payload) => {
  return api.post('/auth/login', payload);
};

export const loginWithGoogleToken = (payload) => {
  return api.post('/auth/google', payload);
};

export const getCurrentUser = () => {
  return api.get('/auth/me');
};

export const updateProfile = (payload) => {
  return api.patch('/auth/me', payload);
};

export const changePassword = (payload) => {
  return api.patch('/auth/password', payload);
};

export const forgotPassword = (payload) => {
  return api.post('/auth/forgot-password', payload);
};

export const verifyResetCode = (payload) => {
  return api.post('/auth/verify-reset-code', payload);
};

export const resetPassword = (payload) => {
  return api.post('/auth/reset-password', payload);
};

export const verifyCounterPin = (pin) => {
  return api.post('/auth/verify-counter-pin', { pin });
};
