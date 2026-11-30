import { LogOut, ShieldCheck, TrendingUp } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

const ROLE_STYLES = {
  customer: 'bg-market-blue/15 text-market-blue border-market-blue/30',
  owner: 'bg-market-green/15 text-market-green border-market-green/30',
  admin: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
};

const ROLE_LABELS = {
  customer: 'Customer Terminal',
  owner: 'Shop Owner Console',
  admin: 'Platform Admin',
};

export default function DashboardShell({ title, description, children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-market-bg text-market-text flex flex-col">
      <header className="border-b border-slate-800/80 bg-market-card/80 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-market-blue/15 border border-market-blue/30 flex items-center justify-center">
              <TrendingUp className="h-5 w-5 text-market-blue" />
            </div>
            <div>
              <span className="font-semibold text-sm sm:text-base tracking-tight">
                Snack Exchange
              </span>
              <span className="hidden sm:inline text-xs text-market-muted ml-2">
                {ROLE_LABELS[user?.role] || 'Workspace'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border uppercase tracking-wide ${
                ROLE_STYLES[user?.role] || 'bg-slate-800 text-market-muted border-slate-700'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {user?.role}
            </span>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs sm:text-sm font-medium text-market-text transition-colors cursor-pointer"
            >
              <LogOut className="h-4 w-4 text-market-red" />
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8">
        <div className="bg-market-card border border-slate-800 rounded-xl p-6 sm:p-8 shadow-xl">
          <div className="pb-6 border-b border-slate-800">
            <p className="text-xs uppercase tracking-wider text-market-blue font-semibold">
              Phase 2 — Authenticated Session
            </p>
            <h1 className="text-2xl font-bold mt-1">{title}</h1>
            <p className="text-sm text-market-muted mt-1">{description}</p>
          </div>

          {/* Authenticated User Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-6">
            <div className="rounded-lg bg-market-bg/80 border border-slate-800 p-4">
              <p className="text-xs text-market-muted">Account Name</p>
              <p className="text-sm font-semibold mt-1">{user?.name}</p>
            </div>
            <div className="rounded-lg bg-market-bg/80 border border-slate-800 p-4">
              <p className="text-xs text-market-muted">Email</p>
              <p className="text-sm font-mono mt-1 truncate">{user?.email}</p>
            </div>
            <div className="rounded-lg bg-market-bg/80 border border-slate-800 p-4">
              <p className="text-xs text-market-muted">Account Status</p>
              <p className="text-sm font-semibold text-market-green capitalize mt-1">
                {user?.status}
              </p>
            </div>
          </div>

          {children}
        </div>
      </main>
    </div>
  );
}
