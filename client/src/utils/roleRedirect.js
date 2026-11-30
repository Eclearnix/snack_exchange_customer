export const CUSTOMER_DASHBOARD_PATH = '/customer/dashboard';

export const getDashboardPathByRole = (role) => {
  return role === 'customer' ? CUSTOMER_DASHBOARD_PATH : '/login';
};
