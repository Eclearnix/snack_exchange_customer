import api from './api';

export const getProducts = (params = {}) => {
  return api.get('/products', { params });
};

export const getProductById = (id) => {
  return api.get(`/products/${id}`);
};

export const createOwnerProduct = (payload) => {
  return api.post('/owner/products', payload);
};

export const updateOwnerProduct = (id, payload) => {
  return api.patch(`/owner/products/${id}`, payload);
};

export const deactivateOwnerProduct = (id) => {
  return api.delete(`/owner/products/${id}`);
};
