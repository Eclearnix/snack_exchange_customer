const ROLE_DASHBOARD_MAP = {
  customer: '/customer/dashboard',
  owner: '/owner/dashboard',
  admin: '/admin/dashboard',
};

export const getDashboardPathByRole = (role) => {
  return ROLE_DASHBOARD_MAP[role] || '/login';
};
