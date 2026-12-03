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
