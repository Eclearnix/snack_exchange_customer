import { LogOut, ShieldCheck, ShoppingCart, TrendingUp } from 'lucide-react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useCart } from '../hooks/useCart';

const CUSTOMER_NAV_LINKS = [
  { label: 'Market Catalogue', to: '/customer/dashboard' },
  { label: 'Cart', to: '/customer/cart', showCartBadge: true },
  { label: 'My Orders', to: '/customer/orders' },
];

export default function DashboardShell({ title, description, actions = null, children }) {
  const { user, logout } = useAuth();
  const { totalItems, clearCart } = useCart();
  const navigate = useNavigate();

  const handleLogout = () => {
    clearCart();
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-market-bg text-market-text flex flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-market-card/90 backdrop-blur print:hidden">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-lg bg-market-blue/15 border border-market-blue/30 flex items-center justify-center">
                <TrendingUp className="h-5 w-5 text-market-blue" />
              </div>
              <div>
                <span className="font-semibold text-sm sm:text-base tracking-tight">
                  Snack Exchange
                </span>
              </div>
            </div>

            <nav className="hidden md:flex items-center gap-1">
              {CUSTOMER_NAV_LINKS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      isActive
                        ? 'bg-market-blue/15 text-market-blue border border-market-blue/30'
                        : 'text-market-muted hover:text-market-text hover:bg-slate-800/70'
                    }`
                  }
                >
                  {item.showCartBadge && <ShoppingCart className="h-3.5 w-3.5" />}
                  {item.label}
                  {item.showCartBadge && totalItems > 0 && (
                    <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold bg-market-green text-slate-950">
                      {totalItems}
                    </span>
                  )}
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-xs text-market-muted">
              {user?.name}
            </span>

            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border uppercase tracking-wide bg-market-blue/15 text-market-blue border-market-blue/30">
              <ShieldCheck className="h-3.5 w-3.5" />
              Customer
            </span>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs sm:text-sm font-medium text-market-text transition-colors cursor-pointer"
            >
              <LogOut className="h-4 w-4 text-market-red" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>

        {/* Mobile Navigation */}
        <div className="md:hidden border-t border-slate-800 px-4 py-2 flex items-center gap-2 overflow-x-auto">
          {CUSTOMER_NAV_LINKS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap ${
                  isActive
                    ? 'bg-market-blue/15 text-market-blue border border-market-blue/30'
                    : 'text-market-muted bg-slate-800/50'
                }`
              }
            >
              {item.label}
              {item.showCartBadge && totalItems > 0 && (
                <span className="px-1.5 rounded-full text-[10px] font-mono font-bold bg-market-green text-slate-950">
                  {totalItems}
                </span>
              )}
            </NavLink>
          ))}
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6 print:hidden">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
            {description && <p className="text-sm text-market-muted mt-1">{description}</p>}
          </div>
          {actions && <div className="shrink-0">{actions}</div>}
        </div>

        {children}
      </main>
    </div>
  );
}
