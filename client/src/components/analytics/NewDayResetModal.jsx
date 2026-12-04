import { useState } from 'react';
import { RotateCcw, Trash2, X } from 'lucide-react';
import { resetDayAnalytics } from '../../services/analytics.service';
import { useToast } from '../../hooks/useToast';

/**
 * Shared confirmation modal for clearing daily sales, orders, and analytics history.
 */
export default function NewDayResetModal({ open, onClose, onResetComplete }) {
  const { showError, showSuccess } = useToast();
  const [resetTanksToZero, setResetTanksToZero] = useState(false);
  const [resettingDay, setResettingDay] = useState(false);

  if (!open) return null;

  const handleClose = () => {
    if (resettingDay) return;
    setResetTanksToZero(false);
    onClose?.();
  };

  const handleConfirm = async () => {
    setResettingDay(true);
    try {
      await resetDayAnalytics({ resetTanksToZero });
      setResetTanksToZero(false);
      onClose?.();
      showSuccess('All sales, bills, and analytics cleared for the new day.', 'New Day Reset');
      await onResetComplete?.();
    } catch (err) {
      showError(err.message, 'Reset Failed');
    } finally {
      setResettingDay(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#1E1B4B]/45 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white border border-[#E5E7EB] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E7EB] bg-[#FAFAFC]">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-red-50 text-market-red border border-red-200 flex items-center justify-center">
              <RotateCcw className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#1E1B4B]">
                Start New Day (Clear All Data)
              </h3>
              <p className="text-[11px] text-[#6B7280]">
                Resets sales, bills &amp; analytics to zero for today
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={resettingDay}
            onClick={handleClose}
            className="p-1.5 rounded-lg text-[#6B7280] hover:bg-gray-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-xl bg-red-50/70 border border-red-200 p-3.5 text-xs text-[#1E1B4B] space-y-1.5">
            <p className="font-bold text-market-red">This will permanently delete:</p>
            <ul className="list-disc pl-4 space-y-1 text-[#4B5563]">
              <li>All past bills, orders, and counter revenue totals</li>
              <li>All price movement charts &amp; analytics history</li>
              <li>Yesterday&apos;s Served, Held, Wasted, and Spoiled counters</li>
            </ul>
            <p className="pt-1 text-[11px] text-[#6B7280]">
              Your drinks menu, photos, price rules, and accounts remain intact, and drink
              prices reset to their starting rate.
            </p>
          </div>

          <label className="flex items-center gap-2.5 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] p-3 text-xs font-semibold text-[#1E1B4B] cursor-pointer">
            <input
              type="checkbox"
              checked={resetTanksToZero}
              onChange={(e) => setResetTanksToZero(e.target.checked)}
              className="h-4 w-4 rounded accent-[#EF4444] cursor-pointer"
            />
            <span>Also empty all remaining soda tanks to 0 L (refill from scratch)</span>
          </label>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E5E7EB]">
            <button
              type="button"
              disabled={resettingDay}
              onClick={handleClose}
              className="px-4 py-2 rounded-xl border border-[#E5E7EB] text-xs font-semibold text-[#6B7280] hover:text-[#1E1B4B] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={resettingDay}
              onClick={handleConfirm}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-market-red hover:brightness-95 text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-60"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{resettingDay ? 'Clearing Data...' : 'Yes, Clear All & Start New Day'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
