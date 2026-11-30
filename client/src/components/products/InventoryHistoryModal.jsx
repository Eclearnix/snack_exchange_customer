import { History, X } from 'lucide-react';

export default function InventoryHistoryModal({ isOpen, inventoryItem, onClose }) {
  if (!isOpen || !inventoryItem) return null;

  const entries = [...(inventoryItem.history || [])].reverse();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl bg-market-card border border-slate-800 rounded-xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <History className="h-5 w-5 text-market-blue" />
            <div>
              <h2 className="text-lg font-semibold text-market-text">
                {inventoryItem.productId?.name} — Inventory History
              </h2>
              <p className="text-xs text-market-muted">
                Latest stock additions, reservations, releases, and write-offs
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-market-muted hover:text-market-text hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 max-h-[70vh] overflow-y-auto">
          {entries.length === 0 ? (
            <p className="text-sm text-market-muted text-center py-8">
              No inventory movements recorded yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {entries.map((entry, idx) => {
                const isPositive = entry.quantityChange > 0;
                const isNegative = entry.quantityChange < 0;
                return (
                  <div
                    key={entry._id || idx}
                    className="rounded-lg bg-market-bg/80 border border-slate-800 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-800 text-market-blue">
                          {entry.type}
                        </span>
                        <span className="text-xs text-market-muted">
                          {entry.createdAt
                            ? new Date(entry.createdAt).toLocaleString('en-IN')
                            : 'Just now'}
                        </span>
                      </div>
                      <p className="text-xs text-market-text mt-1.5">
                        {entry.reason || 'Inventory updated'}
                      </p>
                    </div>

                    <div className="text-left sm:text-right font-mono">
                      <p
                        className={`text-sm font-semibold ${
                          isPositive
                            ? 'text-market-green'
                            : isNegative
                              ? 'text-market-red'
                              : 'text-market-muted'
                        }`}
                      >
                        {isPositive ? `+${entry.quantityChange}` : entry.quantityChange}
                      </p>
                      <p className="text-[11px] text-market-muted">
                        Avail: {entry.previousAvailable} → {entry.newAvailable}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
