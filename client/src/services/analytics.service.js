import api from './api';

export const getCustomerAnalytics = () => {
  return api.get('/analytics/customer');
};

export const resetDayAnalytics = (payload = {}) => {
  return api.post('/analytics/reset-day', payload);
};
