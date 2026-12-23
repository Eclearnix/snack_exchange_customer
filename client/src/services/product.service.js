import api from './api';

export const getProducts = (params = {}) => {
  return api.get('/products', { params });
};

export const getProductById = (id) => {
  return api.get(`/products/${id}`);
};

export const getShopSettings = () => {
  return api.get('/settings');
};

export const getPublicShopSettings = () => {
  return api.get('/settings/public');
};

export const updateTvSyncInterval = (payload) => {
  return api.patch('/settings/sync-interval', payload);
};

export const updateSirenAlertDuration = (payload) => {
  return api.patch('/settings/siren-duration', payload);
};

export const getManageableProducts = () => {
  return api.get('/products', { params: { includeInactive: true } });
};

export const createCounterProduct = (payload) => {
  return api.post('/owner/products', payload);
};

export const updateCounterProduct = (id, payload) => {
  return api.patch(`/owner/products/${id}`, payload);
};

export const deactivateCounterProduct = (id) => {
  return api.delete(`/owner/products/${id}`);
};

export const deleteCounterProductPermanently = (id) => {
  return api.delete(`/owner/products/${id}`, { params: { permanent: 'true' } });
};

export const uploadCounterProductImage = (payload) => {
  return api.post('/owner/products/upload-image', payload);
};

export const stockInCounterProduct = (payload) => {
  return api.post('/owner/inventory/stock-in', payload);
};

export const updateCounterProductInventory = (productId, payload) => {
  return api.patch(`/owner/inventory/${productId}`, payload);
};

export const getManageableInventory = () => {
  return api.get('/owner/inventory');
};

export const getCounterProductInventory = (productId) => {
  return api.get(`/owner/inventory/${productId}`);
};

export const getPosIngredientsOverview = () => {
  return api.get('/owner/local-inventory');
};

export const createPosIngredient = (payload) => {
  return api.post('/owner/local-inventory/ingredients', payload);
};

export const updatePosIngredient = (ingredientId, payload) => {
  return api.patch(`/owner/local-inventory/ingredients/${ingredientId}`, payload);
};

export const deletePosIngredient = (ingredientId) => {
  return api.delete(`/owner/local-inventory/ingredients/${ingredientId}`);
};

export const savePosProductRecipe = (productId, payload) => {
  return api.put(`/owner/local-inventory/products/${productId}/recipe`, payload);
};
