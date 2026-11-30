import DashboardShell from '../../layouts/DashboardShell';

export default function AdminDashboard() {
  return (
    <DashboardShell
      title="Platform Admin Console"
      description="Protected route verified for the Admin role. User management, platform analytics, and system audit logs will be added in upcoming phases."
    >
      <div className="mt-6 rounded-lg bg-amber-500/10 border border-amber-500/30 p-4 text-sm text-slate-200">
        Role access control active: only users authenticated with the <span className="font-mono text-amber-400">admin</span> role can view this console.
      </div>
    </DashboardShell>
  );
}
