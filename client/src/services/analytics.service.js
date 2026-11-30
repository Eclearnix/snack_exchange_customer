import api from './api';

export const getCustomerAnalytics = () => {
  return api.get('/analytics/customer');
};
