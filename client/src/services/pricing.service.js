import api from './api';

export const getAllPrices = () => {
  return api.get('/prices');
};

export const getProductPrice = (productId) => {
  return api.get(`/prices/${productId}`);
};

export const getProductPriceHistory = (productId, limit = 50) => {
  return api.get(`/prices/${productId}/history`, { params: { limit } });
};
