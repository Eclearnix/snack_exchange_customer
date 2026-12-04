import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  CupSoda,
  Flame,
  Receipt,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import { useSocket } from '../../hooks/useSocket';
import { useToast } from '../../hooks/useToast';
import { getCustomerAnalytics, resetDayAnalytics } from '../../services/analytics.service';
import { getBeverageColor } from '../../utils/beverageColors';
import { formatINR } from '../../utils/currency';

function SpendTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const item = payload[0].payload;
  return (
    <div className="rounded-xl bg-white border border-[#E5E7EB] px-3.5 py-2.5 shadow-lg text-xs">
      <p className="font-bold text-[#1E1B4B]">{label}</p>
      <p className="text-[#6D3FE0] font-mono font-bold mt-0.5">
        Spent: {formatINR(item.amount ?? item.spent ?? 0)}
      </p>
      <p className="text-[#6B7280] mt-0.5">
        {item.bottles} bottle{item.bottles === 1 ? '' : 's'}
      </p>
    </div>
  );
}

export default function CustomerAnalyticsPage() {
  const { socket } = useSocket();
  const { showError, showSuccess } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetTanksToZero, setResetTanksToZero] = useState(false);
  const [resettingDay, setResettingDay] = useState(false);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const response = await getCustomerAnalytics();
      setData(response.data);
    } catch (err) {
      showError(err.message, 'Failed to Load Insights');
    } finally {
      setLoading(false);
    }
  }, [showError]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  useEffect(() => {
    if (!socket) return undefined;
    const handleReset = () => loadAnalytics();
    socket.on('shopDataReset', handleReset);
    return () => socket.off('shopDataReset', handleReset);
  }, [socket, loadAnalytics]);

  const handleConfirmResetNewDay = async () => {
    setResettingDay(true);
    try {
      await resetDayAnalytics({ resetTanksToZero });
      setResetModalOpen(false);
      setResetTanksToZero(false);
      showSuccess('All sales, bills, and analytics cleared for the new day.', 'New Day Reset');
      await loadAnalytics();
    } catch (err) {
      showError(err.message, 'Reset Failed');
    } finally {
      setResettingDay(false);
    }
  };

  const summary = data?.summary || {};
  const favorites = data?.favoriteBeverages || [];
  const timeline = data?.spendingTimeline || [];
  const highlights = data?.highlights || {};

  return (
    <DashboardShell
      title="Counter Sales & Drink Insights"
      description="Track total counter billings, top-selling beverages, and live pricing deals."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={resettingDay}
            onClick={() => {
              setResetTanksToZero(false);
              setResetModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-xs font-bold text-market-red shadow-sm cursor-pointer disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>New Day Reset</span>
          </button>
          <button
            type="button"
            onClick={loadAnalytics}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-gray-50 border border-[#E5E7EB] text-xs font-semibold text-[#1E1B4B] shadow-sm cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#6D3FE0] ${loading ? 'animate-spin' : ''}`} />
            Refresh Stats
          </button>
        </div>
      }
    >
      {loading && !data ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((item) => (
            <div key={item} className="h-28 rounded-2xl bg-white border border-[#E5E7EB] animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {/* KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#6B7280]">Total Billed</span>
                <Wallet className="h-4 w-4 text-[#6D3FE0]" />
              </div>
              <p className="text-2xl font-extrabold font-mono text-[#1E1B4B] mt-2">
                {formatINR(summary.totalSpent || 0)}
              </p>
              <p className="text-[11px] text-[#6B7280] mt-1">
                Average bill: {formatINR(summary.avgOrderValue || 0)}
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#6B7280]">Drinks Bought</span>
                <CupSoda className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="text-2xl font-extrabold font-mono text-[#1E1B4B] mt-2">
                {summary.totalBottles || 0}
              </p>
              <p className="text-[11px] text-[#6B7280] mt-1">
                Top pick: {highlights.favoriteDrinkName || 'No orders yet'}
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#6B7280]">Bills Issued</span>
                <Receipt className="h-4 w-4 text-[#6D3FE0]" />
              </div>
              <p className="text-2xl font-extrabold font-mono text-[#1E1B4B] mt-2">
                {summary.totalOrders || 0}
              </p>
              <p className="text-[11px] text-[#6B7280] mt-1">
                {summary.completedOrders || 0} completed • {summary.cancelledOrders || 0} cancelled
              </p>
            </div>

            <div className="rounded-2xl bg-gradient-to-br from-[#6D3FE0] to-[#5B2BD6] text-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white/85">Open Counter Orders</span>
                <Sparkles className="h-4 w-4 text-white" />
              </div>
              <p className="text-2xl font-extrabold font-mono mt-2">
                {summary.pendingCollectionOrders || 0}
              </p>
              <Link
                to="/customer/orders"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-white/90 hover:text-white mt-1"
              >
                Open Bill History
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </div>

          {/* Live Smart Market Deals */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {highlights.bestValueDrink && (
              <Link
                to={`/customer/products/${highlights.bestValueDrink._id}`}
                className="rounded-2xl bg-white border border-[#E5E7EB] hover:border-[#6D3FE0]/40 p-5 shadow-sm transition-all flex items-center justify-between gap-4"
              >
                <div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                    Lowest Price Right Now
                  </span>
                  <h3 className="text-lg font-extrabold text-[#1E1B4B] mt-2">
                    {highlights.bestValueDrink.name} — {formatINR(highlights.bestValueDrink.currentPrice)}
                  </h3>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    In stock now • Good deal to buy
                  </p>
                </div>
                <ArrowRight className="h-5 w-5 text-[#6D3FE0] shrink-0" />
              </Link>
            )}

            {highlights.hottestDrink && (
              <Link
                to={`/customer/products/${highlights.hottestDrink._id}`}
                className="rounded-2xl bg-white border border-[#E5E7EB] hover:border-[#6D3FE0]/40 p-5 shadow-sm transition-all flex items-center justify-between gap-4"
              >
                <div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                    <Flame className="h-3 w-3" />
                    Most Popular Drink
                  </span>
                  <h3 className="text-lg font-extrabold text-[#1E1B4B] mt-2">
                    {highlights.hottestDrink.name} — {highlights.hottestDrink.piecesSold} sold
                  </h3>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    {highlights.hottestDrink.isLowStock
                      ? 'Low stock = High demand'
                      : `Live price ${formatINR(highlights.hottestDrink.currentPrice)}`}
                  </p>
                </div>
                <ArrowRight className="h-5 w-5 text-[#6D3FE0] shrink-0" />
              </Link>
            )}
          </div>

          {/* Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Favorite Drinks Chart */}
            <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm">
              <h2 className="text-base font-bold text-[#1E1B4B]">Top Billed Beverages</h2>
              <p className="text-xs text-[#6B7280] mb-4">
                Number of bottles billed per flavor (in each drink&apos;s color)
              </p>

              {favorites.length === 0 ? (
                <div className="h-56 flex flex-col items-center justify-center rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] text-xs text-[#6B7280]">
                  <p>No counter bills generated yet.</p>
                  <Link
                    to="/customer/dashboard"
                    className="mt-2 font-semibold text-[#6D3FE0] hover:underline"
                  >
                    Open Counter Billing
                  </Link>
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={favorites} margin={{ top: 10, right: 12, left: -10, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="productName" tick={{ fontSize: 12, fill: '#4B5563' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#6B7280' }} />
                    <Tooltip content={<SpendTooltip />} />
                    <Bar dataKey="bottles" radius={[8, 8, 0, 0]} maxBarSize={52}>
                      {favorites.map((entry, idx) => (
                        <Cell
                          key={entry.productName}
                          fill={getBeverageColor(entry.productName, idx)}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>

            {/* Daily Spending Chart */}
            <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm">
              <h2 className="text-base font-bold text-[#1E1B4B]">Counter Sales by Day</h2>
              <p className="text-xs text-[#6B7280] mb-4">
                Total rupee amount billed across recent counter sessions
              </p>

              {timeline.length === 0 ? (
                <div className="h-56 flex items-center justify-center rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] text-xs text-[#6B7280]">
                  Billing history will appear here once you generate your first bill.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={timeline} margin={{ top: 10, right: 12, left: -5, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#4B5563' }} />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#6B7280' }}
                      tickFormatter={(v) => `₹${v}`}
                    />
                    <Tooltip content={<SpendTooltip />} />
                    <Bar dataKey="amount" fill="#6D3FE0" radius={[8, 8, 0, 0]} maxBarSize={44} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Drink Breakdown Table */}
          {favorites.length > 0 && (
            <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm overflow-x-auto">
              <h2 className="text-base font-bold text-[#1E1B4B] mb-3">Your Beverage Breakdown</h2>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5E7EB] text-[#6B7280] uppercase">
                    <th className="py-2.5 pr-4">Drink</th>
                    <th className="py-2.5 px-3 text-right">Bottles Bought</th>
                    <th className="py-2.5 px-3 text-right">Average Paid</th>
                    <th className="py-2.5 pl-3 text-right">Total Spent</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {favorites.map((item, idx) => (
                    <tr key={item.productName} className="text-[#1E1B4B]">
                      <td className="py-3 pr-4 font-semibold flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: getBeverageColor(item.productName, idx) }}
                        />
                        {item.productName}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold">{item.bottles}</td>
                      <td className="py-3 px-3 text-right font-mono">
                        {formatINR(item.avgUnitPrice)}
                      </td>
                      <td className="py-3 pl-3 text-right font-mono font-bold text-[#6D3FE0]">
                        {formatINR(item.spent)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {resetModalOpen && (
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
                onClick={() => setResetModalOpen(false)}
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
                  onClick={() => setResetModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#E5E7EB] text-xs font-semibold text-[#6B7280] hover:text-[#1E1B4B] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={resettingDay}
                  onClick={handleConfirmResetNewDay}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-market-red hover:brightness-95 text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-60"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{resettingDay ? 'Clearing Data...' : 'Yes, Clear All & Start New Day'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
