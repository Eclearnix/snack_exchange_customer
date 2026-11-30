import { useEffect, useState } from 'react';
import { AlertCircle, X } from 'lucide-react';

export default function StockActionModal({
  isOpen,
  mode = 'stock-in',
  inventoryItem = null,
  onClose,
  onSubmit,
  submitting = false,
}) {
  const [action, setAction] = useState('damaged');
  const [quantity, setQuantity] = useState(10);
  const [availableStock, setAvailableStock] = useState(0);
  const [lowStockThreshold, setLowStockThreshold] = useState(10);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen || !inventoryItem) return;
    setError('');
    setReason('');
    setAvailableStock(inventoryItem.availableStock ?? 0);
    setLowStockThreshold(inventoryItem.lowStockThreshold ?? 10);

    if (mode === 'stock-in') {
      setQuantity(25);
    } else {
      setAction('damaged');
      setQuantity(1);
    }
  }, [isOpen, mode, inventoryItem]);

  if (!isOpen || !inventoryItem) return null;

  const product = inventoryItem.productId;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    try {
      if (mode === 'stock-in') {
        const qty = Number(quantity);
        if (!Number.isInteger(qty) || qty < 1) {
          setError('Quantity must be a whole number of at least 1.');
          return;
        }
        await onSubmit({
          mode: 'stock-in',
          productId: product._id,
          payload: {
            productId: product._id,
            quantity: qty,
            type: inventoryItem.totalStock === 0 ? 'INITIAL_STOCK' : 'STOCK_IN',
            reason: reason.trim() || 'Incoming stock replenishment',
          },
        });
        return;
      }

      if (action === 'damaged' || action === 'expired') {
        const qty = Number(quantity);
        if (!Number.isInteger(qty) || qty < 1) {
          setError('Quantity must be a whole number of at least 1.');
          return;
        }
        if (qty > inventoryItem.availableStock) {
          setError(`Cannot exceed available stock (${inventoryItem.availableStock}).`);
          return;
        }
        await onSubmit({
          mode: 'update',
          productId: product._id,
          payload: {
            action,
            quantity: qty,
            reason: reason.trim() || `Recorded ${action} bottles`,
          },
        });
        return;
      }

      if (action === 'adjust') {
        const nextStock = Number(availableStock);
        if (!Number.isInteger(nextStock) || nextStock < 0) {
          setError('Available stock must be 0 or greater.');
          return;
        }
        await onSubmit({
          mode: 'update',
          productId: product._id,
          payload: {
            action: 'adjust',
            availableStock: nextStock,
            lowStockThreshold: Number(lowStockThreshold),
            reason: reason.trim() || 'Manual inventory count adjustment',
          },
        });
        return;
      }

      const nextThreshold = Number(lowStockThreshold);
      if (!Number.isInteger(nextThreshold) || nextThreshold < 0) {
        setError('Low-stock threshold must be 0 or greater.');
        return;
      }
      await onSubmit({
        mode: 'update',
        productId: product._id,
        payload: {
          action: 'threshold',
          lowStockThreshold: nextThreshold,
        },
      });
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-md bg-market-card border border-slate-800 rounded-xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <div>
            <h2 className="text-lg font-semibold text-market-text">
              {mode === 'stock-in' ? `Add Stock — ${product.name}` : `Manage Stock — ${product.name}`}
            </h2>
            <p className="text-xs text-market-muted mt-0.5 font-mono">
              Current Available: {inventoryItem.availableStock} bottles
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-market-muted hover:text-market-text hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="flex items-start gap-2 rounded-lg bg-market-red/10 border border-market-red/30 p-3 text-xs text-red-300">
              <AlertCircle className="h-4 w-4 text-market-red shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {mode === 'update' && (
            <div>
              <label className="block text-xs font-medium text-market-muted mb-1.5">
                Operation Type
              </label>
              <select
                value={action}
                onChange={(e) => setAction(e.target.value)}
                className="w-full rounded-lg bg-market-bg border border-slate-700 focus:border-market-blue focus:outline-none px-3.5 py-2 text-sm text-market-text"
              >
                <option value="damaged">Record Damaged Stock</option>
                <option value="expired">Record Expired Stock</option>
                <option value="adjust">Manual Available Stock Override</option>
                <option value="threshold">Update Low-Stock Alert Threshold</option>
              </select>
            </div>
          )}

          {(mode === 'stock-in' || action === 'damaged' || action === 'expired') && (
            <div>
              <label className="block text-xs font-medium text-market-muted mb-1.5">
                Quantity (Bottles)
              </label>
              <input
                type="number"
                min="1"
                step="1"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-lg bg-market-bg border border-slate-700 focus:border-market-blue focus:outline-none px-3.5 py-2 text-sm font-mono text-market-text"
              />
            </div>
          )}

          {mode === 'update' && action === 'adjust' && (
            <div>
              <label className="block text-xs font-medium text-market-muted mb-1.5">
                New Available Stock
              </label>
              <input
                type="number"
                min="0"
                step="1"
                required
                value={availableStock}
                onChange={(e) => setAvailableStock(e.target.value)}
                className="w-full rounded-lg bg-market-bg border border-slate-700 focus:border-market-blue focus:outline-none px-3.5 py-2 text-sm font-mono text-market-text"
              />
            </div>
          )}

          {mode === 'update' && (action === 'adjust' || action === 'threshold') && (
            <div>
              <label className="block text-xs font-medium text-market-muted mb-1.5">
                Low-Stock Alert Threshold
              </label>
              <input
                type="number"
                min="0"
                step="1"
                required
                value={lowStockThreshold}
                onChange={(e) => setLowStockThreshold(e.target.value)}
                className="w-full rounded-lg bg-market-bg border border-slate-700 focus:border-market-blue focus:outline-none px-3.5 py-2 text-sm font-mono text-market-text"
              />
            </div>
          )}

          {(mode === 'stock-in' || action !== 'threshold') && (
            <div>
              <label className="block text-xs font-medium text-market-muted mb-1.5">
                Reason / Audit Note
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={
                  mode === 'stock-in'
                    ? 'Morning distributor delivery'
                    : 'Reason for stock adjustment'
                }
                className="w-full rounded-lg bg-market-bg border border-slate-700 focus:border-market-blue focus:outline-none px-3.5 py-2 text-sm text-market-text"
              />
            </div>
          )}

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm font-medium text-market-text cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`px-4 py-2 rounded-lg text-sm font-semibold text-white cursor-pointer disabled:opacity-60 ${
                mode === 'stock-in'
                  ? 'bg-market-green hover:bg-green-500 text-slate-950'
                  : 'bg-market-blue hover:bg-blue-500'
              }`}
            >
              {submitting ? 'Updating...' : mode === 'stock-in' ? 'Add Stock' : 'Save Update'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
