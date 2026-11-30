import DashboardShell from '../../layouts/DashboardShell';

export default function CustomerDashboard() {
  return (
    <DashboardShell
      title="Customer Market Dashboard"
      description="Protected route verified for the Customer role. Beverage catalog, live pricing charts, and checkout will be added in upcoming phases."
    >
      <div className="mt-6 rounded-lg bg-market-blue/10 border border-market-blue/30 p-4 text-sm text-slate-200">
        Role access control active: only users authenticated with the <span className="font-mono text-market-blue">customer</span> role can view this terminal.
      </div>
    </DashboardShell>
  );
}
