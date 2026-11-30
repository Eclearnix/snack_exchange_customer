import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  History,
  PackageCheck,
  PackagePlus,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import ProductImage from '../../components/products/ProductImage';
import StockActionModal from '../../components/products/StockActionModal';
import InventoryHistoryModal from '../../components/products/InventoryHistoryModal';
import {
  getOwnerInventory,
  stockInProduct,
  updateProductInventory,
} from '../../services/inventory.service';

export default function OwnerInventoryPage() {
  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [actionModal, setActionModal] = useState({ open: false, mode: 'stock-in', item: null });
  const [historyItem, setHistoryItem] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const loadInventory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await getOwnerInventory();
      setItems(response.data.items || []);
      setSummary(response.data.summary || null);
      setAlerts(response.data.alerts || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  const handleStockSubmit = async ({ mode, productId, payload }) => {
    setSubmitting(true);
    try {
      if (mode === 'stock-in') {
        await stockInProduct(payload);
      } else {
        await updateProductInventory(productId, payload);
      }
      setActionModal({ open: false, mode: 'stock-in', item: null });
      await loadInventory();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardShell
      title="Inventory Management"
      description="Control incoming stock, monitor reserved quantities, record damaged/expired bottles, and track low-stock alerts."
      actions={
        <button
          type="button"
          onClick={loadInventory}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-market-text cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Inventory
        </button>
      }
    >
      {/* Low-Stock Notification Banner */}
      {alerts.length > 0 && (
        <div className="mb-6 rounded-xl bg-amber-500/10 border border-amber-500/30 p-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm font-semibold text-amber-300">
                Low-Stock Notifications ({alerts.length})
              </p>
              <div className="flex flex-wrap gap-2 mt-2">
                {alerts.map((alert) => (
                  <span
                    key={alert.productId}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
                      alert.severity === 'OUT_OF_STOCK'
                        ? 'bg-market-red/15 text-market-red border-market-red/30'
                        : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                    }`}
                  >
                    {alert.productName}: {alert.availableStock} left (min {alert.lowStockThreshold})
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-market-card border border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-market-muted">
            <span>Available Stock</span>
            <PackageCheck className="h-4 w-4 text-market-green" />
          </div>
          <p className="text-2xl font-bold font-mono text-market-green mt-2">
            {summary?.totalAvailable ?? '—'}
          </p>
        </div>

        <div className="bg-market-card border border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-market-muted">
            <span>Reserved (Orders)</span>
            <Archive className="h-4 w-4 text-market-blue" />
          </div>
          <p className="text-2xl font-bold font-mono text-market-blue mt-2">
            {summary?.totalReserved ?? '—'}
          </p>
        </div>

        <div className="bg-market-card border border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-market-muted">
            <span>Sold Bottles</span>
            <PackageCheck className="h-4 w-4 text-market-text" />
          </div>
          <p className="text-2xl font-bold font-mono mt-2">
            {summary?.totalSold ?? '—'}
          </p>
        </div>

        <div className="bg-market-card border border-slate-800 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-market-muted">
            <span>Damaged / Expired</span>
            <AlertTriangle className="h-4 w-4 text-market-red" />
          </div>
          <p className="text-2xl font-bold font-mono text-market-red mt-2">
            {summary ? summary.totalDamaged + summary.totalExpired : '—'}
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-market-red/10 border border-market-red/30 p-4 text-sm text-red-300 mb-6">
          {error}
        </div>
      )}

      {/* Inventory Table */}
      <div className="bg-market-card border border-slate-800 rounded-xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-market-bg/60 text-xs uppercase tracking-wider text-market-muted">
                <th className="py-3.5 px-5">Beverage</th>
                <th className="py-3.5 px-3">Available</th>
                <th className="py-3.5 px-3">Reserved</th>
                <th className="py-3.5 px-3">Sold</th>
                <th className="py-3.5 px-3">Dmg / Exp</th>
                <th className="py-3.5 px-3">Alert Level</th>
                <th className="py-3.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-market-muted">
                    Loading inventory...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-market-muted">
                    No inventory records found. Seed products first or run{' '}
                    <code className="font-mono text-market-blue">npm run seed:inventory</code>.
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const product = item.productId;
                  const isOut = item.availableStock === 0;
                  const isLow = item.availableStock > 0 && item.availableStock <= item.lowStockThreshold;
                  return (
                    <tr key={item._id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="py-4 px-5">
                        <div className="flex items-center gap-3">
                          <ProductImage src={product.image} alt={product.name} className="h-10 w-10" />
                          <div>
                            <p className="font-semibold text-market-text">{product.name}</p>
                            <p className="text-xs text-market-muted">{product.category}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-4 px-3 font-mono font-bold text-market-text">
                        {item.availableStock}
                      </td>
                      <td className="py-4 px-3 font-mono text-market-blue">{item.reservedStock}</td>
                      <td className="py-4 px-3 font-mono text-market-muted">{item.soldStock}</td>
                      <td className="py-4 px-3 font-mono text-market-red">
                        {item.damagedStock} / {item.expiredStock}
                      </td>
                      <td className="py-4 px-3">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                            isOut
                              ? 'bg-market-red/10 text-market-red border-market-red/30'
                              : isLow
                                ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                                : 'bg-market-green/10 text-market-green border-market-green/30'
                          }`}
                        >
                          {isOut ? 'Out of Stock' : isLow ? `Low (≤${item.lowStockThreshold})` : 'Healthy'}
                        </span>
                      </td>
                      <td className="py-4 px-5">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setActionModal({ open: true, mode: 'stock-in', item })}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-market-green/15 hover:bg-market-green/25 border border-market-green/30 text-xs font-medium text-market-green cursor-pointer"
                          >
                            <PackagePlus className="h-3.5 w-3.5" />
                            Stock In
                          </button>

                          <button
                            type="button"
                            onClick={() => setActionModal({ open: true, mode: 'update', item })}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-market-text cursor-pointer"
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5 text-market-blue" />
                            Adjust
                          </button>

                          <button
                            type="button"
                            onClick={() => setHistoryItem(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800/70 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-market-muted hover:text-market-text cursor-pointer"
                          >
                            <History className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <StockActionModal
        isOpen={actionModal.open}
        mode={actionModal.mode}
        inventoryItem={actionModal.item}
        onClose={() => setActionModal({ open: false, mode: 'stock-in', item: null })}
        onSubmit={handleStockSubmit}
        submitting={submitting}
      />

      <InventoryHistoryModal
        isOpen={Boolean(historyItem)}
        inventoryItem={historyItem}
        onClose={() => setHistoryItem(null)}
      />
    </DashboardShell>
  );
}
