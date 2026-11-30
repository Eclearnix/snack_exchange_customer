import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { useAuth } from './hooks/useAuth';
import ProtectedRoute from './routes/ProtectedRoute';
import PublicOnlyRoute from './routes/PublicOnlyRoute';
import LoginPage from './pages/auth/LoginPage';
import RegisterPage from './pages/auth/RegisterPage';
import CustomerDashboard from './pages/customer/CustomerDashboard';
import ProductDetailsPage from './pages/customer/ProductDetailsPage';
import OwnerDashboard from './pages/owner/OwnerDashboard';
import OwnerProductsPage from './pages/owner/OwnerProductsPage';
import OwnerInventoryPage from './pages/owner/OwnerInventoryPage';
import AdminDashboard from './pages/admin/AdminDashboard';
import { getDashboardPathByRole } from './utils/roleRedirect';

function RootRedirect() {
  const { isAuthenticated, loading, user } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-market-bg flex items-center justify-center">
        <div className="h-8 w-8 rounded-full border-2 border-market-blue border-t-transparent animate-spin" />
      </div>
    );
  }

  if (isAuthenticated && user) {
    return <Navigate to={getDashboardPathByRole(user.role)} replace />;
  }

  return <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<RootRedirect />} />

          <Route
            path="/login"
            element={
              <PublicOnlyRoute>
                <LoginPage />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/register"
            element={
              <PublicOnlyRoute>
                <RegisterPage />
              </PublicOnlyRoute>
            }
          />

          <Route
            path="/customer/dashboard"
            element={
              <ProtectedRoute allowedRoles={['customer']}>
                <CustomerDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/customer/products/:id"
            element={
              <ProtectedRoute allowedRoles={['customer']}>
                <ProductDetailsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/owner/dashboard"
            element={
              <ProtectedRoute allowedRoles={['owner']}>
                <OwnerDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/owner/products"
            element={
              <ProtectedRoute allowedRoles={['owner']}>
                <OwnerProductsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/owner/inventory"
            element={
              <ProtectedRoute allowedRoles={['owner']}>
                <OwnerInventoryPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/dashboard"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<RootRedirect />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
