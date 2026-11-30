import DashboardShell from '../../layouts/DashboardShell';

export default function OwnerDashboard() {
  return (
    <DashboardShell
      title="Shop Owner Operations Console"
      description="Protected route verified for the Shop Owner role. Product management, inventory control, dynamic pricing, and order fulfillment will be added in upcoming phases."
    >
      <div className="mt-6 rounded-lg bg-market-green/10 border border-market-green/30 p-4 text-sm text-slate-200">
        Role access control active: only users authenticated with the <span className="font-mono text-market-green">owner</span> role can view this console.
      </div>
    </DashboardShell>
  );
}
