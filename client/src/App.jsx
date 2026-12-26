import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import OfflineWarningOverlay from './components/common/OfflineWarningOverlay';
import { AuthProvider } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import { CartProvider } from './context/CartContext';
import { useAuth } from './hooks/useAuth';
import ProtectedRoute from './routes/ProtectedRoute';
import PublicOnlyRoute from './routes/PublicOnlyRoute';
import LoginPage from './pages/auth/LoginPage';
import RegisterPage from './pages/auth/RegisterPage';
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage';
import CustomerDashboard from './pages/customer/CustomerDashboard';
import ProductDetailsPage from './pages/customer/ProductDetailsPage';
import MyOrdersPage from './pages/customer/MyOrdersPage';
import CustomerAnalyticsPage from './pages/customer/CustomerAnalyticsPage';
import CustomerProfilePage from './pages/customer/CustomerProfilePage';
import ManageProductsPage from './pages/customer/ManageProductsPage';
import CounterStockPage from './pages/customer/CounterStockPage';
import CustomerMenuCardPage from './pages/customer/CustomerMenuCardPage';
import OrdersHubPage from './pages/customer/OrdersHubPage';
import MarketTvPage from './pages/public/MarketTvPage';
import PublicMenuCardPage from './pages/public/PublicMenuCardPage';
import { getDashboardPathByRole } from './utils/roleRedirect';
import { reconnectSavedBluetoothPrinter } from './utils/bluetoothPrinter';

function RootRedirect() {
  const { isAuthenticated, loading, user } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F1F5F9] flex items-center justify-center">
        <div className="h-8 w-8 rounded-full border-2 border-[#047857] border-t-transparent animate-spin" />
      </div>
    );
  }

  if (isAuthenticated && user) {
    return <Navigate to={getDashboardPathByRole(user.role)} replace />;
  }

  return <Navigate to="/login" replace />;
}

export default function App() {
  useEffect(() => {
    reconnectSavedBluetoothPrinter().catch(() => {});
  }, []);

  return (
    <ThemeProvider>
      <ToastProvider>
        <OfflineWarningOverlay />
      <AuthProvider>
        <SocketProvider>
          <CartProvider>
            <BrowserRouter>
            <Routes>
              <Route path="/" element={<RootRedirect />} />
              <Route path="/tv" element={<MarketTvPage />} />
              <Route path="/menu-card" element={<PublicMenuCardPage />} />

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
                path="/forgot-password"
                element={
                  <PublicOnlyRoute>
                    <ForgotPasswordPage />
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
                path="/customer/cart"
                element={<Navigate to="/customer/dashboard" replace />}
              />
              <Route
                path="/customer/orders"
                element={
                  <ProtectedRoute allowedRoles={['customer']}>
                    <MyOrdersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/customer/analytics"
                element={
                  <ProtectedRoute allowedRoles={['customer']}>
                    <CustomerAnalyticsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/customer/manage-products"
                element={
                  <ProtectedRoute allowedRoles={['customer']}>
                    <ManageProductsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/customer/manage-stock"
                element={
                  <ProtectedRoute allowedRoles={['customer']}>
                    <CounterStockPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/customer/menu-card"
                element={
                  <ProtectedRoute allowedRoles={['customer']}>
                    <CustomerMenuCardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/customer/orders-hub"
                element={
                  <ProtectedRoute allowedRoles={['customer']}>
                    <OrdersHubPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/customer/profile"
                element={
                  <ProtectedRoute allowedRoles={['customer']}>
                    <CustomerProfilePage />
                  </ProtectedRoute>
                }
              />

              <Route path="*" element={<RootRedirect />} />
            </Routes>
          </BrowserRouter>
        </CartProvider>
      </SocketProvider>
    </AuthProvider>
    </ToastProvider>
    </ThemeProvider>
  );
}
