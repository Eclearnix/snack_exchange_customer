import { TrendingUp } from 'lucide-react';

export default function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="min-h-screen bg-market-bg text-market-text flex flex-col justify-center px-4 py-10">
      <div className="w-full max-w-md mx-auto">
        {/* Brand Header */}
        <div className="flex items-center justify-center gap-3 mb-7">
          <div className="h-11 w-11 rounded-xl bg-market-blue/15 border border-market-blue/30 flex items-center justify-center">
            <TrendingUp className="h-6 w-6 text-market-blue" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Snack Exchange</h1>
            <p className="text-xs text-market-muted">Live Beverage Market Platform</p>
          </div>
        </div>

        {/* Auth Card */}
        <div className="bg-market-card border border-slate-800 rounded-xl p-6 sm:p-8 shadow-2xl">
          <div className="mb-6">
            <h2 className="text-xl font-semibold text-market-text">{title}</h2>
            <p className="text-sm text-market-muted mt-1">{subtitle}</p>
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}
