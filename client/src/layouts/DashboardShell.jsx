import { ArrowLeft, LogOut, ShoppingCart } from 'lucide-react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import SnackExchangeLogo from '../components/common/SnackExchangeLogo';
import { useAuth } from '../hooks/useAuth';
import { useCart } from '../hooks/useCart';
import { useSocket } from '../hooks/useSocket';

const CUSTOMER_NAV_LINKS = [
  { label: 'Market Catalogue', to: '/customer/dashboard' },
  { label: 'Cart', to: '/customer/cart', showCartBadge: true },
  { label: 'My Orders', to: '/customer/orders' },
  { label: 'My Insights', to: '/customer/analytics' },
  { label: 'Profile', to: '/customer/profile' },
];

export default function DashboardShell({ title, description, actions = null, children }) {
  const { user, logout } = useAuth();
  const { totalItems, clearCart } = useCart();
  const { connected: socketConnected } = useSocket();
  const navigate = useNavigate();
  const location = useLocation();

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

            <nav className="hidden md:flex items-center gap-1.5">
              {CUSTOMER_NAV_LINKS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      isActive
                        ? 'bg-[#F3EEFF] text-[#6D3FE0] border border-[#6D3FE0]/25'
                        : 'text-[#6B7280] hover:text-[#1E1B4B] hover:bg-gray-100'
                    }`
                  }
                >
                  {item.showCartBadge && <ShoppingCart className="h-3.5 w-3.5" />}
                  {item.label}
                  {item.showCartBadge && totalItems > 0 && (
                    <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold bg-[#6D3FE0] text-white">
                      {totalItems}
                    </span>
                  )}
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-xs font-medium text-[#6B7280]">
              {user?.name}
            </span>

            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                socketConnected
                  ? 'bg-[#F3EEFF] text-[#6D3FE0] border-[#6D3FE0]/25'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}
              title={socketConnected ? 'Real-time Socket.IO connected' : 'Connecting to live stream...'}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  socketConnected ? 'bg-market-green animate-pulse' : 'bg-amber-500'
                }`}
              />
              {socketConnected ? 'Live Sync' : 'Connecting...'}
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

        {/* Mobile Navigation */}
        <div className="md:hidden border-t border-[#E5E7EB] px-4 py-2 flex items-center gap-2 overflow-x-auto bg-white">
          {CUSTOMER_NAV_LINKS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap ${
                  isActive
                    ? 'bg-[#F3EEFF] text-[#6D3FE0] border border-[#6D3FE0]/25'
                    : 'text-[#6B7280] bg-gray-50'
                }`
              }
            >
              {item.label}
              {item.showCartBadge && totalItems > 0 && (
                <span className="px-1.5 rounded-full text-[10px] font-mono font-bold bg-[#6D3FE0] text-white">
                  {totalItems}
                </span>
              )}
            </NavLink>
          ))}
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
