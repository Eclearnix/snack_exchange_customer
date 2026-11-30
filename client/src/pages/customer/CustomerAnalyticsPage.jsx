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
  Sparkles,
  Wallet,
} from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import { getCustomerAnalytics } from '../../services/analytics.service';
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
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await getCustomerAnalytics();
      setData(response.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const summary = data?.summary || {};
  const favorites = data?.favoriteBeverages || [];
  const timeline = data?.spendingTimeline || [];
  const highlights = data?.highlights || {};

  return (
    <DashboardShell
      title="My Spending & Drink Insights"
      description="Track how much you spend, your favorite beverages, and the best live prices."
      actions={
        <button
          type="button"
          onClick={loadAnalytics}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-gray-50 border border-[#E5E7EB] text-xs font-semibold text-[#1E1B4B] shadow-sm cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 text-[#6D3FE0] ${loading ? 'animate-spin' : ''}`} />
          Refresh Stats
        </button>
      }
    >
      {error && (
        <div className="mb-5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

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
                <span className="text-xs font-semibold text-[#6B7280]">Total Spent</span>
                <Wallet className="h-4 w-4 text-[#6D3FE0]" />
              </div>
              <p className="text-2xl font-extrabold font-mono text-[#1E1B4B] mt-2">
                {formatINR(summary.totalSpent || 0)}
              </p>
              <p className="text-[11px] text-[#6B7280] mt-1">
                Avg {formatINR(summary.avgOrderValue || 0)} per order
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
                <span className="text-xs font-semibold text-[#6B7280]">Orders Placed</span>
                <Receipt className="h-4 w-4 text-[#6D3FE0]" />
              </div>
              <p className="text-2xl font-extrabold font-mono text-[#1E1B4B] mt-2">
                {summary.totalOrders || 0}
              </p>
              <p className="text-[11px] text-[#6B7280] mt-1">
                {summary.completedOrders || 0} picked up • {summary.cancelledOrders || 0} cancelled
              </p>
            </div>

            <div className="rounded-2xl bg-gradient-to-br from-[#6D3FE0] to-[#5B2BD6] text-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white/85">Waiting for Pickup</span>
                <Sparkles className="h-4 w-4 text-white" />
              </div>
              <p className="text-2xl font-extrabold font-mono mt-2">
                {summary.pendingCollectionOrders || 0}
              </p>
              <Link
                to="/customer/orders"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-white/90 hover:text-white mt-1"
              >
                Open Pickup Bills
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
                    {highlights.bestValueDrink.availableStock} bottles left • Good deal to buy now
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
                      ? `Low stock (${highlights.hottestDrink.availableStock} left) = High demand`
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
              <h2 className="text-base font-bold text-[#1E1B4B]">Drinks You Buy Most</h2>
              <p className="text-xs text-[#6B7280] mb-4">
                Number of bottles ordered per flavor (in each drink&apos;s color)
              </p>

              {favorites.length === 0 ? (
                <div className="h-56 flex flex-col items-center justify-center rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] text-xs text-[#6B7280]">
                  <p>You have not ordered any drinks yet.</p>
                  <Link
                    to="/customer/dashboard"
                    className="mt-2 font-semibold text-[#6D3FE0] hover:underline"
                  >
                    Explore Beverage Market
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
              <h2 className="text-base font-bold text-[#1E1B4B]">Your Spending by Day</h2>
              <p className="text-xs text-[#6B7280] mb-4">
                Total rupee amount spent across your recent market visits
              </p>

              {timeline.length === 0 ? (
                <div className="h-56 flex items-center justify-center rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] text-xs text-[#6B7280]">
                  Spending history will appear here once you place your first order.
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
    </DashboardShell>
  );
}
