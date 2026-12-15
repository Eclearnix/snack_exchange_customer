import { useCallback, useEffect, useMemo, useState } from 'react';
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
  Sparkles,
  Trash2,
  Wallet,
} from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import NewDayResetModal from '../../components/analytics/NewDayResetModal';
import { useSocket } from '../../hooks/useSocket';
import { useToast } from '../../hooks/useToast';
import { getCustomerAnalytics, resetDayAnalytics } from '../../services/analytics.service';
import { getBeverageColor } from '../../utils/beverageColors';
import { formatINR } from '../../utils/currency';
import { getPageCache, setPageCache } from '../../utils/pageCache';

function SpendTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const item = payload[0].payload;
  return (
    <div className="rounded-xl bg-white border border-[#E5E7EB] px-3.5 py-2.5 shadow-lg text-xs">
      <p className="font-bold text-[#113819]">{label}</p>
      <p className="text-[#4CBB17] font-mono font-bold mt-0.5">
        Spent: {formatINR(item.amount ?? item.spent ?? 0)}
      </p>
      <p className="text-[#6B7280] mt-0.5">
        {item.bottles} bottle{item.bottles === 1 ? '' : 's'}
      </p>
    </div>
  );
}

export default function CustomerAnalyticsPage() {
  const cachedAnalytics = useMemo(() => getPageCache('counter_analytics'), []);
  const { socket } = useSocket();
  const { showError, showSuccess } = useToast();
  const [data, setData] = useState(() => cachedAnalytics ?? null);
  const [loading, setLoading] = useState(() => !cachedAnalytics);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [droppingStats, setDroppingStats] = useState(false);

  const loadAnalytics = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const response = await getCustomerAnalytics();
      setData(response.data);
      setPageCache('counter_analytics', response.data);
    } catch (err) {
      if (!silent) showError(err.message, 'Failed to Load Insights');
    } finally {
      setLoading(false);
    }
  }, [showError]);

  const handleDropStats = useCallback(async () => {
    setDroppingStats(true);
    try {
      await resetDayAnalytics({ resetTanksToZero: false });
      setPageCache('counter_analytics', null);
      await loadAnalytics({ silent: false });
      showSuccess('Amount statistics and graph statistics have been cleared.');
    } catch (err) {
      showError(err.message, 'Failed to Drop Statistics');
    } finally {
      setDroppingStats(false);
    }
  }, [loadAnalytics, showError, showSuccess]);

  useEffect(() => {
    loadAnalytics({ silent: Boolean(cachedAnalytics) });
  }, [loadAnalytics, cachedAnalytics]);

  useEffect(() => {
    if (!socket) return undefined;
    const handleReset = () => loadAnalytics();
    socket.on('shopDataReset', handleReset);
    return () => socket.off('shopDataReset', handleReset);
  }, [socket, loadAnalytics]);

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
            onClick={handleDropStats}
            disabled={droppingStats}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-xs font-extrabold text-white shadow-sm cursor-pointer disabled:opacity-60"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{droppingStats ? 'Dropping...' : 'DROP'}</span>
          </button>
          <button
            type="button"
            onClick={() => setResetModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-xs font-bold text-market-red shadow-sm cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>New Day Reset</span>
          </button>
          <button
            type="button"
            onClick={() => loadAnalytics()}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-gray-50 border border-[#E5E7EB] text-xs font-semibold text-[#113819] shadow-sm cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#4CBB17] ${loading ? 'animate-spin' : ''}`} />
            Refresh Stats
          </button>
        </div>
      }
    >
      <div className="flex items-center justify-end gap-2 mb-4">
        <button
          type="button"
          onClick={() => loadAnalytics()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-gray-50 border border-[#E5E7EB] text-xs font-semibold text-[#113819] shadow-sm cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 text-[#4CBB17] ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
        <button
          type="button"
          onClick={handleDropStats}
          disabled={droppingStats}
          title="Delete amount statistics and graph statistics"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-xs font-extrabold tracking-wide text-white shadow-sm cursor-pointer disabled:opacity-60"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>{droppingStats ? 'DROPPING...' : 'DROP'}</span>
        </button>
      </div>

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
                <Wallet className="h-4 w-4 text-[#4CBB17]" />
              </div>
              <p className="text-2xl font-extrabold font-mono text-[#113819] mt-2">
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
              <p className="text-2xl font-extrabold font-mono text-[#113819] mt-2">
                {summary.totalBottles || 0}
              </p>
              <p className="text-[11px] text-[#6B7280] mt-1">
                Top pick: {highlights.favoriteDrinkName || 'No orders yet'}
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#6B7280]">Bills Issued</span>
                <Receipt className="h-4 w-4 text-[#4CBB17]" />
              </div>
              <p className="text-2xl font-extrabold font-mono text-[#113819] mt-2">
                {summary.totalOrders || 0}
              </p>
              <p className="text-[11px] text-[#6B7280] mt-1">
                {summary.completedOrders || 0} completed • {summary.cancelledOrders || 0} cancelled
              </p>
            </div>

            <div className="rounded-2xl bg-gradient-to-br from-[#4CBB17] to-[#4CBB17] text-[#113819] p-5 shadow-sm">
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
                className="rounded-2xl bg-white border border-[#E5E7EB] hover:border-[#4CBB17]/40 p-5 shadow-sm transition-all flex items-center justify-between gap-4"
              >
                <div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                    Lowest Price Right Now
                  </span>
                  <h3 className="text-lg font-extrabold text-[#113819] mt-2">
                    {highlights.bestValueDrink.name} — {formatINR(highlights.bestValueDrink.currentPrice)}
                  </h3>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    In stock now • Good deal to buy
                  </p>
                </div>
                <ArrowRight className="h-5 w-5 text-[#4CBB17] shrink-0" />
              </Link>
            )}

            {highlights.hottestDrink && (
              <Link
                to={`/customer/products/${highlights.hottestDrink._id}`}
                className="rounded-2xl bg-white border border-[#E5E7EB] hover:border-[#4CBB17]/40 p-5 shadow-sm transition-all flex items-center justify-between gap-4"
              >
                <div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                    <Flame className="h-3 w-3" />
                    Most Popular Drink
                  </span>
                  <h3 className="text-lg font-extrabold text-[#113819] mt-2">
                    {highlights.hottestDrink.name} — {highlights.hottestDrink.piecesSold} sold
                  </h3>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    {highlights.hottestDrink.isLowStock
                      ? 'Low stock = High demand'
                      : `Live price ${formatINR(highlights.hottestDrink.currentPrice)}`}
                  </p>
                </div>
                <ArrowRight className="h-5 w-5 text-[#4CBB17] shrink-0" />
              </Link>
            )}
          </div>

          {/* Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Favorite Drinks Chart */}
            <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm">
              <h2 className="text-base font-bold text-[#113819]">Top Billed Beverages</h2>
              <p className="text-xs text-[#6B7280] mb-4">
                Number of bottles billed per flavor (in each drink&apos;s color)
              </p>

              {favorites.length === 0 ? (
                <div className="h-56 flex flex-col items-center justify-center rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] text-xs text-[#6B7280]">
                  <p>No counter bills generated yet.</p>
                  <Link
                    to="/customer/dashboard"
                    className="mt-2 font-semibold text-[#4CBB17] hover:underline"
                  >
                    Open Counter Billing
                  </Link>
                </div>
              ) : (
                <div className="max-h-[340px] overflow-y-auto pr-1 scrollbar-thin">
                  <ResponsiveContainer width="100%" height={Math.max(240, favorites.length * 42)}>
                    <BarChart
                      data={favorites}
                      layout="vertical"
                      margin={{ top: 6, right: 20, left: 6, bottom: 6 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" horizontal={false} />
                      <XAxis
                        type="number"
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: '#6B7280' }}
                      />
                      <YAxis
                        type="category"
                        dataKey="productName"
                        width={165}
                        interval={0}
                        tick={{ fontSize: 11, fill: '#113819', fontWeight: 600 }}
                      />
                      <Tooltip content={<SpendTooltip />} />
                      <Bar dataKey="bottles" radius={[0, 8, 8, 0]} maxBarSize={26}>
                        {favorites.map((entry, idx) => (
                          <Cell
                            key={entry.productName}
                            fill={getBeverageColor(entry.productName, idx)}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Daily Spending Chart */}
            <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm">
              <h2 className="text-base font-bold text-[#113819]">Counter Sales by Day</h2>
              <p className="text-xs text-[#6B7280] mb-4">
                Total rupee amount billed across recent counter sessions
              </p>

              {timeline.length === 0 ? (
                <div className="h-56 flex items-center justify-center rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] text-xs text-[#6B7280]">
                  Billing history will appear here once you generate your first bill.
                </div>
              ) : (
                <div className="overflow-x-auto pb-1 scrollbar-thin">
                  <div style={{ minWidth: Math.max(420, timeline.length * 76) }}>
                    <ResponsiveContainer width="100%" height={240}>
                      <BarChart data={timeline} margin={{ top: 10, right: 12, left: -5, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                        <XAxis dataKey="label" interval={0} tick={{ fontSize: 11, fill: '#4B5563' }} />
                        <YAxis
                          tick={{ fontSize: 11, fill: '#6B7280' }}
                          tickFormatter={(v) => `₹${v}`}
                        />
                        <Tooltip content={<SpendTooltip />} />
                        <Bar dataKey="amount" fill="#4CBB17" radius={[8, 8, 0, 0]} maxBarSize={44} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Drink Breakdown Table */}
          {favorites.length > 0 && (
            <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm overflow-x-auto">
              <h2 className="text-base font-bold text-[#113819] mb-3">Your Beverage Breakdown</h2>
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
                    <tr key={item.productName} className="text-[#113819]">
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
                      <td className="py-3 pl-3 text-right font-mono font-bold text-[#4CBB17]">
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

      <NewDayResetModal
        open={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        onResetComplete={loadAnalytics}
      />
    </DashboardShell>
  );
}
