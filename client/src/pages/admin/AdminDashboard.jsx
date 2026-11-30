import DashboardShell from '../../layouts/DashboardShell';
import { useAuth } from '../../hooks/useAuth';

export default function AdminDashboard() {
  const { user } = useAuth();

  return (
    <DashboardShell
      title="Platform Admin Console"
      description="Platform-level user management, analytics, and audit logs will be expanded in Phase 8."
    >
      <div className="bg-market-card border border-slate-800 rounded-xl p-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
          <div className="rounded-lg bg-market-bg/80 border border-slate-800 p-4">
            <p className="text-xs text-market-muted">Administrator</p>
            <p className="text-sm font-semibold mt-1">{user?.name}</p>
          </div>
          <div className="rounded-lg bg-market-bg/80 border border-slate-800 p-4">
            <p className="text-xs text-market-muted">Email</p>
            <p className="text-sm font-mono mt-1 truncate">{user?.email}</p>
          </div>
          <div className="rounded-lg bg-market-bg/80 border border-slate-800 p-4">
            <p className="text-xs text-market-muted">Role Scope</p>
            <p className="text-sm font-semibold text-amber-400 mt-1">Platform Wide</p>
          </div>
        </div>

        <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 p-4 text-sm text-slate-200">
          Role access control active: only users authenticated with the <span className="font-mono text-amber-400">admin</span> role can view this console.
        </div>
      </div>
    </DashboardShell>
  );
}
