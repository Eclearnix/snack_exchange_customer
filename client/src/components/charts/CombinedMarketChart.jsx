import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatINR } from '../../utils/currency';

const PRODUCT_COLORS = {
  Mango: '#F59E0B',
  Orange: '#F97316',
  Grapes: '#A855F7',
  Pineapple: '#22C55E',
};

const FALLBACK_PALETTE = ['#3B82F6', '#06B6D4', '#EC4899', '#84CC16'];

const getLineColor = (name, index) => {
  return PRODUCT_COLORS[name] || FALLBACK_PALETTE[index % FALLBACK_PALETTE.length];
};

function CombinedTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const fullTime = payload[0]?.payload?.fullTime;

  return (
    <div className="rounded-lg bg-market-bg border border-slate-700 px-3.5 py-2.5 shadow-2xl text-xs min-w-[170px]">
      <p className="text-[11px] text-market-muted mb-2">{fullTime}</p>
      <div className="space-y-1">
        {payload.map((entry) => (
          <div key={entry.dataKey} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-market-text font-medium">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color }}
              />
              {entry.dataKey}
            </span>
            <span className="font-mono font-bold text-market-text">
              {formatINR(entry.value)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function CombinedMarketChart({
  products = [],
  combinedSeries = [],
  height = 320,
}) {
  if (!products.length || !combinedSeries.length) {
    return (
      <div
        className="flex items-center justify-center rounded-lg bg-market-bg/60 border border-slate-800 text-sm text-market-muted"
        style={{ height }}
      >
        Waiting for market price quotes...
      </div>
    );
  }

  const allMins = products.map((p) => p.minPrice ?? 25);
  const allMaxs = products.map((p) => p.maxPrice ?? 35);
  const globalMin = Math.min(...allMins);
  const globalMax = Math.max(...allMaxs);

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={combinedSeries} margin={{ top: 10, right: 16, left: -8, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
          <XAxis
            dataKey="time"
            stroke="#64748B"
            tick={{ fill: '#94A3B8', fontSize: 11 }}
            tickLine={false}
          />
          <YAxis
            domain={[Math.max(0, Math.floor(globalMin - 2)), Math.ceil(globalMax + 2)]}
            stroke="#64748B"
            tick={{ fill: '#94A3B8', fontSize: 11 }}
            tickLine={false}
            tickFormatter={(v) => `₹${v}`}
          />
          <Tooltip content={<CombinedTooltip />} />
          <Legend
            wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
            iconType="circle"
          />
          <ReferenceLine y={globalMin} stroke="#334155" strokeDasharray="4 4" />
          <ReferenceLine y={globalMax} stroke="#334155" strokeDasharray="4 4" />
          {products.map((product, index) => {
            const color = getLineColor(product.name, index);
            return (
              <Line
                key={product._id}
                type="monotone"
                dataKey={product.name}
                stroke={color}
                strokeWidth={2.75}
                dot={{ r: 2.5, fill: color }}
                activeDot={{ r: 5, strokeWidth: 0, fill: color }}
                isAnimationActive={false}
              />
            );
          })}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
