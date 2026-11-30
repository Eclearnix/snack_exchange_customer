import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatINR } from '../../utils/currency';

function ChartTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;

  return (
    <div className="rounded-lg bg-market-bg border border-slate-700 px-3.5 py-2.5 shadow-xl text-xs">
      <p className="font-mono font-bold text-market-text text-sm">
        {formatINR(point.price)}
      </p>
      <p className="text-market-muted mt-0.5">{point.fullTime}</p>
      <p className="text-market-blue font-mono mt-1">{point.changeType}</p>
      {point.reason && (
        <p className="text-slate-300 mt-1 max-w-[220px] leading-snug">{point.reason}</p>
      )}
    </div>
  );
}

export default function PriceHistoryChart({
  history = [],
  minPrice = 25,
  maxPrice = 35,
  height = 240,
}) {
  if (!history.length) {
    return (
      <div
        className="flex items-center justify-center rounded-lg bg-market-bg/60 border border-slate-800 text-xs text-market-muted"
        style={{ height }}
      >
        No price movements recorded yet.
      </div>
    );
  }

  const chartData = history.map((entry) => {
    const dt = new Date(entry.createdAt);
    return {
      time: dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      fullTime: dt.toLocaleString('en-IN'),
      price: entry.newPrice,
      previousPrice: entry.previousPrice,
      changeType: entry.changeType,
      reason: entry.reason,
    };
  });

  const first = chartData[0].price;
  const last = chartData[chartData.length - 1].price;
  const strokeColor = last > first ? '#22C55E' : last < first ? '#EF4444' : '#3B82F6';
  const gradientId = `priceGrad-${strokeColor.replace('#', '')}`;

  const domainMin = Math.max(0, Math.floor(minPrice - 2));
  const domainMax = Math.ceil(maxPrice + 2);

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={strokeColor} stopOpacity={0.32} />
              <stop offset="95%" stopColor={strokeColor} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
          <XAxis
            dataKey="time"
            stroke="#64748B"
            tick={{ fill: '#94A3B8', fontSize: 11 }}
            tickLine={false}
          />
          <YAxis
            domain={[domainMin, domainMax]}
            stroke="#64748B"
            tick={{ fill: '#94A3B8', fontSize: 11 }}
            tickLine={false}
            tickFormatter={(v) => `₹${v}`}
          />
          <Tooltip content={<ChartTooltip />} />
          <ReferenceLine
            y={minPrice}
            stroke="#475569"
            strokeDasharray="4 4"
          />
          <ReferenceLine
            y={maxPrice}
            stroke="#475569"
            strokeDasharray="4 4"
          />
          <Area
            type="monotone"
            dataKey="price"
            stroke={strokeColor}
            strokeWidth={2.5}
            fill={`url(#${gradientId})`}
            activeDot={{ r: 5, strokeWidth: 0, fill: strokeColor }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
