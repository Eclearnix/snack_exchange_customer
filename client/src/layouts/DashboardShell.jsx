import { ArrowLeft, LogOut, Package, ShoppingCart } from 'lucide-react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import JellyRadio from '../components/common/JellyRadio';
import SnackExchangeLogo from '../components/common/SnackExchangeLogo';
import { useAuth } from '../hooks/useAuth';
import { useCart } from '../hooks/useCart';
import { useSocket } from '../hooks/useSocket';

const BASE_CUSTOMER_NAV_LINKS = [
  { label: 'Market Catalogue', to: '/customer/dashboard' },
  { label: 'Cart', to: '/customer/cart', showCartBadge: true },
  { label: 'My Orders', to: '/customer/orders' },
  { label: 'My Insights', to: '/customer/analytics' },
  { label: 'Profile', to: '/customer/profile' },
];

export default function DashboardShell({ title, description, actions = null, children }) {
  const { user, logout } = useAuth();
  const { totalItems, clearCart } = useCart();
  const {
    connected: socketConnected,
    isConnected,
    connectionStatus,
    allowCounterProductManipulation,
  } = useSocket();
  const navigate = useNavigate();
  const location = useLocation();

  const visibleNavLinks = allowCounterProductManipulation
    ? [
        ...BASE_CUSTOMER_NAV_LINKS.slice(0, 3),
        { label: 'Manage Drinks', to: '/customer/manage-products', isProductManager: true },
        ...BASE_CUSTOMER_NAV_LINKS.slice(3),
      ]
    : BASE_CUSTOMER_NAV_LINKS;

  const activeNavValue = visibleNavLinks.some((item) => item.to === location.pathname)
    ? location.pathname
    : '/customer/dashboard';

  const navItems = visibleNavLinks.map((item) => {
    const isActive = activeNavValue === item.to;
    return {
      value: item.to,
      icon: item.showCartBadge ? (
        <ShoppingCart className="h-3.5 w-3.5" />
      ) : item.isProductManager ? (
        <Package className="h-3.5 w-3.5" />
      ) : null,
      label: item.showCartBadge && totalItems > 0 ? (
        <span className="inline-flex items-center gap-1.5">
          <span>{item.label}</span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold leading-none ${
              isActive ? 'bg-white text-[#6D3FE0]' : 'bg-[#6D3FE0] text-white'
            }`}
          >
            {totalItems}
          </span>
        </span>
      ) : (
        item.label
      ),
    };
  });

  const handleNavChange = (routePath) => {
    if (routePath !== location.pathname) {
      navigate(routePath);
    }
  };

  const handleBack = () => {
    if (window.history.state?.idx > 0) {
      navigate(-1);
      return;
    }
    navigate(location.pathname === '/customer/dashboard' ? '/tv' : '/customer/dashboard');
  };

  const handleLogout = () => {
    clearCart();
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#F8F7FC] text-[#1E1B4B] flex flex-col">
      <header className="sticky top-0 z-30 border-b border-[#E5E7EB] bg-white/95 backdrop-blur print:hidden">
        <div className="w-full px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <NavLink to="/customer/dashboard">
              <SnackExchangeLogo />
            </NavLink>

            <nav className="hidden lg:flex items-center">
              <JellyRadio
                items={navItems}
                value={activeNavValue}
                onChange={handleNavChange}
                chipColor="#F3EEFF"
                activeColor="#6D3FE0"
                textColor="#5B2BD6"
                activeTextColor="#FFFFFF"
                size="md"
                gap={8}
                radius={14}
                swell={0.14}
                barge={5}
                shrink={0.04}
                jelly={1}
                bounce={0.25}
                stagger={22}
                stiffness={580}
                ariaLabel="Customer Navigation"
              />
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-xs font-medium text-[#6B7280]">
              {user?.name}
            </span>

            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                isConnected
                  ? 'bg-[#F3EEFF] text-[#6D3FE0] border-[#6D3FE0]/25'
                  : connectionStatus === 'offline'
                    ? 'bg-red-50 text-red-700 border-red-200'
                    : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}
              title={
                socketConnected
                  ? 'Real-time Socket.IO connected'
                  : isConnected
                    ? 'Connected (auto-sync active)'
                    : 'Connecting to live stream...'
              }
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isConnected
                    ? 'bg-market-green animate-pulse'
                    : connectionStatus === 'offline'
                      ? 'bg-market-red'
                      : 'bg-amber-500'
                }`}
              />
              {isConnected
                ? 'Connected'
                : connectionStatus === 'offline'
                  ? 'Offline'
                  : 'Connecting...'}
            </span>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-red-50 border border-[#E5E7EB] hover:border-red-200 text-xs sm:text-sm font-semibold text-[#1E1B4B] hover:text-red-600 transition-colors cursor-pointer"
            >
              <LogOut className="h-4 w-4 text-market-red" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>

        {/* Tablet / Mobile Navigation */}
        <div className="lg:hidden border-t border-[#E5E7EB] px-2 py-1 flex items-center overflow-x-auto bg-white">
          <JellyRadio
            items={navItems}
            value={activeNavValue}
            onChange={handleNavChange}
            chipColor="#F3EEFF"
            activeColor="#6D3FE0"
            textColor="#5B2BD6"
            activeTextColor="#FFFFFF"
            size="sm"
            gap={6}
            radius={12}
            swell={0.12}
            barge={4}
            shrink={0.04}
            jelly={1}
            bounce={0.25}
            stagger={22}
            stiffness={580}
            ariaLabel="Customer Mobile Navigation"
          />
        </div>
      </header>

      <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6 print:hidden">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={handleBack}
              className="mt-0.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[#F3EEFF] border border-[#E5E7EB] hover:border-[#6D3FE0]/30 text-xs font-semibold text-[#1E1B4B] hover:text-[#6D3FE0] shadow-sm transition-colors cursor-pointer shrink-0"
              aria-label="Go back"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[#6D3FE0]" />
              Back
            </button>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-[#1E1B4B]">{title}</h1>
              {description && <p className="text-sm text-[#6B7280] mt-1">{description}</p>}
            </div>
          </div>
          {actions && <div className="shrink-0">{actions}</div>}
        </div>

        {children}
      </main>
    </div>
  );
}
