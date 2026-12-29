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


export const createMenuOrderRequest = (payload) => {
  return api.post('/menu-orders', payload);
};

export const getMenuOrderRequestStatus = (id) => {
  return api.get(`/menu-orders/${id}/status`);
};

export const getIncomingMenuOrders = () => {
  return api.get('/menu-orders');
};

export const respondMenuOrderRequest = (id, action) => {
  return api.patch(`/menu-orders/${id}/respond`, { action });
};


export const deleteIncomingMenuOrder = (id) => {
  return api.delete(`/menu-orders/${id}`);
};

export const getVapidPublicKey = () => {
  return api.get('/menu-orders/push/vapid-public-key');
};

export const subscribeOrderPush = (subscription) => {
  return api.post('/menu-orders/push/subscribe', { subscription });
};
