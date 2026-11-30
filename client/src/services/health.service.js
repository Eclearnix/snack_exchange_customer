import api from './api';

export const checkApiHealth = () => {
  return api.get('/health');
};
