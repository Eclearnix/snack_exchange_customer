import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowDownRight, ArrowUpRight, Flame, Minus, Sparkles } from 'lucide-react';
import { getBeverageColor } from '../../utils/beverageColors';
import { formatINR } from '../../utils/currency';

function SimpleMultiTooltip({ active, payload, isDay = false }) {
  if (!active || !payload?.length) return null;
  const fullTime = payload[0]?.payload?.fullTime || payload[0]?.payload?.time;

  return (
    <div
      className={`rounded-xl border px-3.5 py-2.5 shadow-2xl text-xs min-w-[190px] ${
        isDay
          ? 'bg-white border-slate-200 text-slate-900'
          : 'bg-[#0F172A] border-slate-700 text-slate-100'
      }`}
    >
      <p className={`text-[11px] mb-2 ${isDay ? 'text-slate-500' : 'text-slate-400'}`}>
        Time: {fullTime}
      </p>
      <div className="space-y-1.5">
        {payload.map((entry) => (
          <div key={entry.dataKey} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 font-semibold">
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ backgroundColor: entry.color }}
              />
              {entry.dataKey}
            </span>
            <span className={`font-mono font-bold ${isDay ? 'text-slate-900' : 'text-white'}`}>
              {formatINR(entry.value)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function SimpleSingleTooltip({ active, payload, isDay = false }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  const diff = Math.round((point.price - point.previousPrice) * 100) / 100;

  return (
    <div
      className={`rounded-xl border px-3 py-2 shadow-2xl text-xs ${
        isDay
          ? 'bg-white border-slate-200 text-slate-900'
          : 'bg-[#0F172A] border-slate-700 text-slate-100'
      }`}
    >
      <p className={`text-sm font-extrabold font-mono ${isDay ? 'text-slate-900' : 'text-white'}`}>
        Price: {formatINR(point.price)}
      </p>
      <p
        className={`text-[11px] font-bold mt-0.5 ${
          diff > 0
            ? isDay
              ? 'text-emerald-600'
              : 'text-[#4CBB17]'
            : diff < 0
              ? isDay
                ? 'text-red-600'
                : 'text-[#EF4444]'
              : isDay
                ? 'text-slate-600'
                : 'text-slate-300'
        }`}
      >
        {diff > 0
          ? `Went up by ₹${diff}`
          : diff < 0
            ? `Cheaper by ₹${Math.abs(diff)} (Save!)`
            : 'No change'}
      </p>
      <p className={`text-[10px] mt-0.5 ${isDay ? 'text-slate-500' : 'text-slate-400'}`}>
        {point.fullTime || point.time}
      </p>
    </div>
  );
}

function PopularityTooltip({ active, payload, isDay = false }) {
  if (!active || !payload?.length) return null;
  const item = payload[0].payload;

  return (
    <div
      className={`rounded-xl border px-3.5 py-2.5 shadow-2xl text-xs ${
        isDay
          ? 'bg-white border-slate-200 text-slate-900'
          : 'bg-[#0F172A] border-slate-700 text-slate-100'
      }`}
    >
      <p className={`font-bold ${isDay ? 'text-slate-900' : 'text-white'}`}>{item.name}</p>
      <p className={`mt-1 ${isDay ? 'text-slate-600' : 'text-slate-300'}`}>
        Sold: <strong className={isDay ? 'text-slate-900' : 'text-white'}>{item.piecesSold} bottles</strong>
      </p>
      <p className={isDay ? 'text-slate-600' : 'text-slate-300'}>
        Availability: <strong className={isDay ? 'text-slate-900' : 'text-white'}>{item.stockStatus}</strong>
      </p>
      <p className={isDay ? 'text-slate-600' : 'text-slate-300'}>
        Price Now: <strong className={isDay ? 'text-slate-900' : 'text-white'}>{formatINR(item.currentPrice)}</strong>
      </p>
    </div>
  );
}

/**
 * Large beginner-friendly chart showing ONLY the currently active spotlight drink
 * (hiding other drinks' lines and stats while this drink is live).
 */
export function SimpleAllDrinksPriceChart({
  products = [],
  combinedSeries = [],
  selectedId = '',
  onSelectProduct,
  isDay = false,
}) {
  const activeIndex = Math.max(
    0,
    products.findIndex((p) => p._id === selectedId)
  );
  const activeProduct = products[activeIndex] || products[0] || null;
  const visibleProducts = activeProduct ? [activeProduct] : [];

  const numericValues = [];
  for (const pt of combinedSeries) {
    for (const p of visibleProducts) {
      if (typeof pt[p.name] === 'number') {
        numericValues.push(pt[p.name]);
      }
    }
  }
  const minVal = numericValues.length ? Math.min(...numericValues) : activeProduct?.minPrice ?? 25;
  const maxVal = numericValues.length ? Math.max(...numericValues) : activeProduct?.maxPrice ?? 35;
  const pad = Math.max(1, Math.ceil((maxVal - minVal) * 0.25));

  return (
    <div
      className={`border rounded-lg p-3 flex flex-col gap-2 h-full min-h-0 transition-colors ${
        isDay ? 'bg-white border-slate-200 shadow-sm' : 'bg-[#0B1320] border-slate-800/90'
      }`}
    >
      {/* Header + Plain Summary */}
      <div
        className={`flex flex-wrap items-start justify-between gap-2 pb-2 border-b shrink-0 ${
          isDay ? 'border-slate-200' : 'border-slate-800'
        }`}
      >
        <div>
          <h3 className={`text-sm sm:text-base font-extrabold ${isDay ? 'text-slate-900' : 'text-white'}`}>
            {activeProduct
              ? `${activeProduct.name} — Live Price Over Time (in ₹ Rupees)`
              : 'Live Drink Price Over Time (in ₹ Rupees)'}
          </h3>
          <p className={`text-xs mt-0.5 ${isDay ? 'text-slate-500' : 'text-slate-400'}`}>
            {activeProduct
              ? `Showing analytics for ${activeProduct.name} only (${activeIndex + 1} of ${products.length})`
              : 'Waiting for drink price history...'}
          </p>
        </div>

        <div className="flex items-center gap-2 text-[11px] font-semibold">
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border ${
              isDay
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : 'bg-emerald-500/10 border-emerald-500/30 text-[#4CBB17]'
            }`}
          >
            <ArrowUpRight className="h-3.5 w-3.5" />
            Going Up = Price Higher
          </span>
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border ${
              isDay
                ? 'bg-red-50 border-red-200 text-red-600'
                : 'bg-red-500/10 border-red-500/30 text-[#EF4444]'
            }`}
          >
            <ArrowDownRight className="h-3.5 w-3.5" />
            Going Down = Cheaper!
          </span>
        </div>
      </div>

      {/* Focused Live Drink Spotlight Banner (hides other products while this drink is live) */}
      {activeProduct && (
        <div className="shrink-0">
          {(() => {
            const bevColor = getBeverageColor(activeProduct.name, activeIndex);
            const delta = Number(activeProduct.delta || 0);

            return (
              <button
                type="button"
                onClick={() => onSelectProduct?.(activeProduct._id)}
                className={`w-full rounded-lg px-3.5 py-2 text-left border flex flex-wrap items-center justify-between gap-2 cursor-pointer transition-colors ${
                  isDay
                    ? 'border-slate-200 bg-slate-50 hover:bg-slate-100'
                    : 'border-white/25 bg-[#0F1928]'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className="h-3 w-3 rounded-full shrink-0"
                    style={{ backgroundColor: bevColor }}
                  />
                  <div>
                    <span className={`text-sm font-extrabold ${isDay ? 'text-slate-900' : 'text-white'}`}>
                      {activeProduct.name}
                    </span>
                    <p className={`text-[10px] ${isDay ? 'text-slate-500' : 'text-slate-400'}`}>
                      {activeProduct.category}
                    </p>
                  </div>
                </div>
                <div className="flex items-baseline gap-2.5">
                  <span className={`text-lg font-extrabold font-mono ${isDay ? 'text-slate-900' : 'text-white'}`}>
                    {formatINR(activeProduct.currentPrice)}
                  </span>
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                      delta > 0
                        ? isDay
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-emerald-500/15 text-[#4CBB17]'
                        : delta < 0
                          ? isDay
                            ? 'bg-red-50 text-red-600'
                            : 'bg-red-500/15 text-[#EF4444]'
                          : isDay
                            ? 'bg-slate-200 text-slate-700'
                            : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {delta > 0
                      ? `Up ₹${delta}`
                      : delta < 0
                        ? `Save ₹${Math.abs(delta)}!`
                        : 'Normal Price'}
                  </span>
                </div>
              </button>
            );
          })()}
        </div>
      )}

      {/* Simple Single-Drink Line Chart */}
      <div className="w-full flex-1 min-h-[120px]">
        {!visibleProducts.length || !combinedSeries.length ? (
          <div className={`h-full flex items-center justify-center text-xs ${isDay ? 'text-slate-500' : 'text-slate-400'}`}>
            Waiting for live price updates...
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={combinedSeries} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={isDay ? '#E2E8F0' : '#1E293B'} />
              <XAxis
                dataKey="time"
                stroke={isDay ? '#CBD5E1' : '#64748B'}
                tick={{ fill: isDay ? '#475569' : '#94A3B8', fontSize: 11 }}
                tickLine={false}
              />
              <YAxis
                domain={[Math.max(0, minVal - pad), maxVal + pad]}
                stroke={isDay ? '#CBD5E1' : '#64748B'}
                tick={{ fill: isDay ? '#475569' : '#94A3B8', fontSize: 11 }}
                tickLine={false}
                tickFormatter={(v) => `₹${v}`}
              />
              <Tooltip content={<SimpleMultiTooltip isDay={isDay} />} />
              <Legend
                wrapperStyle={{ fontSize: '12px', paddingTop: '6px', color: isDay ? '#0F172A' : '#E2E8F0' }}
                iconType="circle"
              />
              {visibleProducts.map((p) => (
                <Line
                  key={p._id}
                  type="monotone"
                  dataKey={p.name}
                  stroke={getBeverageColor(p.name, activeIndex)}
                  strokeWidth={3.5}
                  dot={{ r: 3.5 }}
                  activeDot={{ r: 5.5 }}
                  isAnimationActive={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}

/**
 * Simple focused drink card with big price, plain Min–Max meter, and 1 clean area curve.
 */
export function SimpleSelectedDrinkCard({ product, isDay = false }) {
  if (!product) {
    return (
      <div
        className={`border rounded-lg p-4 h-full flex items-center justify-center text-xs ${
          isDay
            ? 'bg-white border-slate-200 text-slate-500 shadow-sm'
            : 'bg-[#0B1320] border-slate-800/90 text-slate-400'
        }`}
      >
        Select a drink to view its price details.
      </div>
    );
  }

  const bevColor = getBeverageColor(product.name);
  const history = (product.history || []).slice(-20);
  const chartData = history.map((entry) => {
    const dt = new Date(entry.createdAt || Date.now());
    return {
      time: dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      fullTime: dt.toLocaleString('en-IN'),
      price: entry.newPrice,
      previousPrice: entry.previousPrice ?? entry.newPrice,
    };
  });

  if (chartData.length === 0) {
    chartData.push({
      time: 'Now',
      fullTime: new Date().toLocaleString('en-IN'),
      price: product.currentPrice,
      previousPrice: product.currentPrice,
    });
  }

  const delta = Number(product.delta || 0);
  const minP = Number(product.minPrice ?? 25);
  const maxP = Number(product.maxPrice ?? 35);
  const span = Math.max(maxP - minP, 1);
  const pctAlongRange = Math.min(100, Math.max(0, ((product.currentPrice - minP) / span) * 100));
  const atLowestPrice = product.currentPrice <= minP;

  const gradId = `simpleArea-${product._id || product.name}`;

  return (
    <div
      className={`border rounded-lg p-2.5 flex flex-col justify-between h-full min-h-0 overflow-hidden transition-colors ${
        isDay ? 'bg-white border-slate-200 shadow-sm' : 'bg-[#0B1320] border-slate-800/90'
      }`}
    >
      {/* Top Drink + Big Price */}
      <div className="shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="h-3 w-3 rounded-full shrink-0"
              style={{ backgroundColor: bevColor }}
            />
            <h3 className={`text-sm font-extrabold truncate ${isDay ? 'text-slate-900' : 'text-white'}`}>
              {product.name} — Price Now
            </h3>
          </div>
          {atLowestPrice && (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold shrink-0 ${
                isDay
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-emerald-500/15 border-emerald-500/30 text-[#4CBB17]'
              }`}
            >
              <Sparkles className="h-3 w-3" />
              Best Price
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-baseline justify-between gap-2 mt-1">
          <span className={`text-xl font-extrabold font-mono ${isDay ? 'text-slate-900' : 'text-white'}`}>
            {formatINR(product.currentPrice)}
          </span>
          <span
            className={`inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full ${
              delta > 0
                ? isDay
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-emerald-500/15 text-[#4CBB17]'
                : delta < 0
                  ? isDay
                    ? 'bg-red-50 text-red-600'
                    : 'bg-red-500/15 text-[#EF4444]'
                  : isDay
                    ? 'bg-slate-100 text-slate-600'
                    : 'bg-slate-800 text-slate-300'
            }`}
          >
            {delta > 0 ? (
              <>
                <ArrowUpRight className="h-3.5 w-3.5" />
                Up ₹{delta}
              </>
            ) : delta < 0 ? (
              <>
                <ArrowDownRight className="h-3.5 w-3.5" />
                Cheaper ₹{Math.abs(delta)}!
              </>
            ) : (
              <>
                <Minus className="h-3.5 w-3.5" />
                Steady Price
              </>
            )}
          </span>
        </div>

        {/* Simple Price Range Bar (Lowest to Highest) */}
        <div
          className={`mt-1.5 border rounded-md p-1.5 ${
            isDay ? 'bg-slate-50 border-slate-200' : 'bg-[#0F1928] border-slate-800'
          }`}
        >
          <div className={`flex justify-between text-[10px] mb-1 ${isDay ? 'text-slate-500' : 'text-slate-400'}`}>
            <span>Cheapest: <strong className={isDay ? 'text-slate-900' : 'text-white'}>{formatINR(minP)}</strong></span>
            <span>Highest: <strong className={isDay ? 'text-slate-900' : 'text-white'}>{formatINR(maxP)}</strong></span>
          </div>
          <div className={`h-2 w-full rounded-full overflow-hidden ${isDay ? 'bg-slate-200' : 'bg-slate-800'}`}>
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${Math.max(8, pctAlongRange)}%`, backgroundColor: bevColor }}
            />
          </div>
        </div>
      </div>

      {/* Clean Single Area Chart */}
      <div className="w-full flex-1 min-h-0 mt-1 overflow-hidden">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={bevColor} stopOpacity={isDay ? 0.28 : 0.35} />
                <stop offset="95%" stopColor={bevColor} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke={isDay ? '#E2E8F0' : '#1E293B'} />
            <XAxis dataKey="time" hide />
            <YAxis
              domain={[Math.max(0, minP - 1), maxP + 1]}
              stroke={isDay ? '#CBD5E1' : '#64748B'}
              tick={{ fill: isDay ? '#475569' : '#94A3B8', fontSize: 10 }}
              tickLine={false}
              tickFormatter={(v) => `₹${v}`}
            />
            <Tooltip content={<SimpleSingleTooltip isDay={isDay} />} />
            <ReferenceLine y={minP} stroke={isDay ? '#CBD5E1' : '#334155'} strokeDasharray="3 3" />
            <Area
              type="monotone"
              dataKey="price"
              stroke={bevColor}
              strokeWidth={2.5}
              fill={`url(#${gradId})`}
              dot={{ r: 2.5, fill: bevColor }}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/**
 * Simple horizontal bar chart replacing the technical MACD oscillator:
 * shows sales stats for ONLY the active spotlight drink when selected.
 */
export function SimpleBottlesSoldChart({ products = [], selectedId = '', isDay = false }) {
  const activeIndex = Math.max(
    0,
    products.findIndex((p) => p._id === selectedId)
  );
  const activeProduct = selectedId ? products[activeIndex] || null : null;
  const isBottleItem =
    activeProduct?.inventoryMode === 'soda_tank' ||
    /planet\s*sodas|mojitos/i.test(String(activeProduct?.category || '')) ||
    /soda|mojito|mocktail|water\s*bottle|campa|shake/i.test(String(activeProduct?.name || ''));
  const sourceList = activeProduct ? [activeProduct] : products;

  const data = sourceList.map((p) => ({
    name: p.name,
    piecesSold: p.piecesSold ?? 0,
    stockStatus:
      p.availableStock === 0
        ? 'Out of Stock'
        : p.isLowStock
          ? 'Low Stock (Few Left)'
          : 'In Stock',
    currentPrice: p.currentPrice ?? 25,
    color: getBeverageColor(p.name, activeIndex),
  }));

  return (
    <div
      className={`border rounded-lg p-2.5 flex flex-col justify-between h-full min-h-0 overflow-hidden transition-colors ${
        isDay ? 'bg-white border-slate-200 shadow-sm' : 'bg-[#0B1320] border-slate-800/90'
      }`}
    >
      <div className={`flex items-center justify-between gap-2 pb-1.5 border-b shrink-0 ${isDay ? 'border-slate-200' : 'border-slate-800'}`}>
        <div>
          <h3 className={`text-xs font-extrabold flex items-center gap-1.5 ${isDay ? 'text-slate-900' : 'text-white'}`}>
            <Flame className="h-3.5 w-3.5 text-amber-500" />
            {activeProduct
              ? `${activeProduct.name} — ${isBottleItem ? 'Bottles Sold' : 'Product Sold'}`
              : 'Most Popular Products (Sold)'}
          </h3>
          <p className={`text-[10px] mt-0.5 ${isDay ? 'text-slate-500' : 'text-slate-400'}`}>
            {activeProduct
              ? `${activeProduct.piecesSold ?? 0} ${isBottleItem ? 'bottles' : 'products'} sold so far`
              : 'Longer bar = More people are buying this item'}
          </p>
        </div>
      </div>

      <div className="w-full flex-1 min-h-0 mt-1 overflow-hidden">
        {data.length === 0 ? (
          <div className={`h-full flex items-center justify-center text-xs ${isDay ? 'text-slate-500' : 'text-slate-400'}`}>
            No sales data yet.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              layout="vertical"
              margin={{ top: 4, right: 20, left: 4, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke={isDay ? '#E2E8F0' : '#1E293B'} horizontal={false} />
              <XAxis
                type="number"
                allowDecimals={false}
                stroke={isDay ? '#CBD5E1' : '#64748B'}
                tick={{ fill: isDay ? '#475569' : '#94A3B8', fontSize: 10 }}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="name"
                width={64}
                stroke={isDay ? '#CBD5E1' : '#64748B'}
                tick={{ fill: isDay ? '#0F172A' : '#E2E8F0', fontSize: 11, fontWeight: 600 }}
                tickLine={false}
              />
              <Tooltip
                content={<PopularityTooltip isDay={isDay} />}
                cursor={{ fill: isDay ? 'rgba(15, 23, 42, 0.04)' : 'rgba(255,255,255,0.04)' }}
              />
              <Bar dataKey="piecesSold" radius={[0, 6, 6, 0]} maxBarSize={20} isAnimationActive={false}>
                {data.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
