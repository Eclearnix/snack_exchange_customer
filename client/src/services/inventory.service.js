import api from './api';

export const getOwnerInventory = () => {
  return api.get('/owner/inventory');
};

export const getProductInventory = (productId) => {
  return api.get(`/owner/inventory/${productId}`);
};

export const stockInProduct = (payload) => {
  return api.post('/owner/inventory/stock-in', payload);
};

export const updateProductInventory = (productId, payload) => {
  return api.patch(`/owner/inventory/${productId}`, payload);
};
