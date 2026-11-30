import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, CheckCircle2, Package, PackageCheck, Tag } from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import { getProducts } from '../../services/product.service';
import { getOwnerInventory } from '../../services/inventory.service';
import { formatINR } from '../../utils/currency';

export default function OwnerDashboard() {
  const [products, setProducts] = useState([]);
  const [inventorySummary, setInventorySummary] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadSummary = async () => {
      try {
        const [productsRes, inventoryRes] = await Promise.all([
          getProducts({ includeInactive: true }),
          getOwnerInventory(),
        ]);
        setProducts(productsRes.data.products || []);
        setInventorySummary(inventoryRes.data.summary || null);
        setAlerts(inventoryRes.data.alerts || []);
      } catch {
        setProducts([]);
      } finally {
        setLoading(false);
      }
    };
    loadSummary();
  }, []);

  const activeCount = products.filter((p) => p.status === 'active').length;
  const avgPrice =
    products.length > 0
      ? products.reduce((sum, p) => sum + p.currentPrice, 0) / products.length
      : 0;

  return (
    <DashboardShell
      title="Shop Owner Operations Console"
      description="Monitor product listings, available inventory, and low-stock notifications."
      actions={
        <div className="flex items-center gap-2">
          <Link
            to="/owner/inventory"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs sm:text-sm font-semibold text-market-text transition-colors"
          >
            Inventory
          </Link>
          <Link
            to="/owner/products"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-market-blue hover:bg-blue-500 text-xs sm:text-sm font-semibold text-white transition-colors"
          >
            Manage Products
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-market-card border border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-market-muted">
            <span>Total Listed Beverages</span>
            <Package className="h-4 w-4 text-market-blue" />
          </div>
          <p className="text-2xl font-bold font-mono mt-2">
            {loading ? '—' : products.length}
          </p>
        </div>

        <div className="bg-market-card border border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-market-muted">
            <span>Active Market Listings</span>
            <CheckCircle2 className="h-4 w-4 text-market-green" />
          </div>
          <p className="text-2xl font-bold font-mono text-market-green mt-2">
            {loading ? '—' : activeCount}
          </p>
        </div>

        <div className="bg-market-card border border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-market-muted">
            <span>Available Bottles</span>
            <PackageCheck className="h-4 w-4 text-market-blue" />
          </div>
          <p className="text-2xl font-bold font-mono mt-2">
            {loading ? '—' : inventorySummary?.totalAvailable ?? 0}
          </p>
        </div>

        <div className="bg-market-card border border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-market-muted">
            <span>Average Market Price</span>
            <Tag className="h-4 w-4 text-market-blue" />
          </div>
          <p className="text-2xl font-bold font-mono mt-2">
            {loading ? '—' : formatINR(avgPrice)}
          </p>
        </div>
      </div>

      {alerts.length > 0 && (
        <div className="mb-6 bg-amber-500/10 border border-amber-500/30 rounded-xl p-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-semibold text-amber-300">
                  Low-Stock Alerts ({alerts.length})
                </h2>
                <p className="text-xs text-amber-200/80 mt-0.5">
                  {alerts.map((a) => `${a.productName} (${a.availableStock} left)`).join(' • ')}
                </p>
              </div>
            </div>
            <Link
              to="/owner/inventory"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-xs font-semibold text-amber-200 shrink-0"
            >
              Replenish Stock
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      )}

      <div className="bg-market-card border border-slate-800 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold">Inventory &amp; Product Operations</h2>
            <p className="text-sm text-market-muted mt-1">
              Manage incoming bottle deliveries, record damaged or expired stock, and configure beverage listings.
            </p>
          </div>
          <Link
            to="/owner/inventory"
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-market-text shrink-0"
          >
            Open Inventory Console
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </DashboardShell>
  );
}
