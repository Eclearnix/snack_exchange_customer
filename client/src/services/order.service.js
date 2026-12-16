import api from './api';

export const createCustomerOrder = (payload) => {
  return api.post('/orders', payload);
};

export const getMyOrders = () => {
  return api.get('/orders/my-orders');
};

export const getMyOrderById = (orderId) => {
  return api.get(`/orders/${orderId}`);
};

export const cancelMyOrder = (orderId, reason = '') => {
  return api.patch(`/orders/${orderId}/cancel`, { reason });
};

export const deleteMyOrder = (orderId) => {
  return api.delete(`/orders/${orderId}`);
};

export const deleteAllMyOrders = () => {
  return api.delete('/orders');
};
