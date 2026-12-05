import axios from 'axios';

export const TOKEN_STORAGE_KEY = 'snack_exchange_token';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 35000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    let message =
      error.response?.data?.message ||
      error.message ||
      'Unable to reach the Snack Exchange API server';

    if (error.code === 'ECONNABORTED') {
      message =
        'Request timed out. Verify the backend server is running and MongoDB Atlas is connected.';
    }

    const normalizedError = new Error(message);
    normalizedError.status = error.response?.status;
    normalizedError.errors = error.response?.data?.errors || null;
    return Promise.reject(normalizedError);
  }
);

export default api;
