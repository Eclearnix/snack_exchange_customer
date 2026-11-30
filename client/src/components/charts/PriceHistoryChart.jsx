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
  const isUp = point.price > point.previousPrice;
  const isDown = point.price < point.previousPrice;

  return (
    <div className="rounded-xl bg-white border border-[#E5E7EB] px-3.5 py-2.5 shadow-xl text-xs">
      <div className="flex items-center justify-between gap-4">
        <p className="font-mono font-extrabold text-[#1E1B4B] text-sm">
          {formatINR(point.price)}
        </p>
        <span
          className={`font-semibold ${
            isUp ? 'text-emerald-600' : isDown ? 'text-market-red' : 'text-[#6B7280]'
          }`}
        >
          {isUp
            ? `▲ Went Up ₹${point.price - point.previousPrice}`
            : isDown
              ? `▼ Dropped ₹${point.previousPrice - point.price}`
              : 'No Change'}
        </span>
      </div>
      <p className="text-[#6B7280] mt-0.5">{point.fullTime}</p>
      {point.reason && (
        <p className="text-[#374151] mt-1 max-w-[220px] leading-snug">{point.reason}</p>
      )}
    </div>
  );
}

function StockTickDot({ cx, cy, payload }) {
  if (cx === undefined || cy === undefined) return null;
  const fill =
    payload.stepDir === 'up'
      ? '#16A34A'
      : payload.stepDir === 'down'
        ? '#EF4444'
        : '#6D3FE0';
  return <circle cx={cx} cy={cy} r={3.5} fill={fill} stroke="#FFFFFF" strokeWidth={1.5} />;
}

export default function PriceHistoryChart({
  history = [],
  height = 240,
}) {
  if (!history.length) {
    return (
      <div
        className="flex items-center justify-center rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] text-xs text-[#6B7280]"
        style={{ height }}
      >
        Price updates will appear here as drinks are bought.
      </div>
    );
  }

  const chartData = history.map((entry) => {
    const dt = new Date(entry.createdAt);
    const prev = entry.previousPrice ?? entry.newPrice;
    return {
      time: dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      fullTime: dt.toLocaleString('en-IN'),
      price: entry.newPrice,
      previousPrice: prev,
      stepDir: entry.newPrice > prev ? 'up' : entry.newPrice < prev ? 'down' : 'neutral',
      reason: entry.reason,
    };
  });

  const first = chartData[0].price;
  const last = chartData[chartData.length - 1].price;
  const latestPoint = chartData[chartData.length - 1];
  const isNetUp = last > first || (last === first && latestPoint.stepDir === 'up');
  const isNetDown = last < first || (last === first && latestPoint.stepDir === 'down');

  const strokeColor = isNetUp ? '#16A34A' : isNetDown ? '#EF4444' : '#6D3FE0';
  const gradientId = `priceGrad-${strokeColor.replace('#', '')}`;

  const prices = chartData.map((d) => d.price);
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  const pad = Math.max(1, Math.ceil((high - low) * 0.2));
  const netDelta = Math.round((last - first) * 100) / 100;

  return (
    <div className="space-y-3">
      {/* Simple Plain-Language Price Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-[#F8F7FC] border border-[#E5E7EB] rounded-xl px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-4">
          <span className="text-[#6B7280]">
            Started at <strong className="font-mono text-[#1E1B4B]">{formatINR(first)}</strong>
          </span>
          <span className="text-[#6B7280]">
            Lowest <strong className="font-mono text-emerald-600">{formatINR(low)}</strong>
          </span>
          <span className="text-[#6B7280]">
            Highest <strong className="font-mono text-market-red">{formatINR(high)}</strong>
          </span>
          <span className="text-[#6B7280]">
            Price Now <strong className="font-mono text-[#1E1B4B]">{formatINR(last)}</strong>
          </span>
        </div>

        <span
          className={`font-bold px-2.5 py-0.5 rounded-full ${
            netDelta > 0
              ? 'bg-emerald-50 text-emerald-700'
              : netDelta < 0
                ? 'bg-red-50 text-red-700'
                : 'bg-[#F3EEFF] text-[#6D3FE0]'
          }`}
        >
          {netDelta > 0
            ? `▲ Up ₹${netDelta} overall`
            : netDelta < 0
              ? `▼ Down ₹${Math.abs(netDelta)} (Cheaper!)`
              : 'Same Price'}
        </span>
      </div>

      <div style={{ width: '100%', height }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 10, right: 14, left: -10, bottom: 0 }}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={strokeColor} stopOpacity={0.3} />
                <stop offset="95%" stopColor={strokeColor} stopOpacity={0.03} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
            <XAxis
              dataKey="time"
              stroke="#9CA3AF"
              tick={{ fill: '#6B7280', fontSize: 11 }}
              tickLine={false}
            />
            <YAxis
              domain={[Math.max(0, low - pad), high + pad]}
              stroke="#9CA3AF"
              tick={{ fill: '#6B7280', fontSize: 11 }}
              tickLine={false}
              tickFormatter={(v) => `₹${v}`}
            />
            <Tooltip
              content={<ChartTooltip />}
              cursor={{ stroke: '#6D3FE0', strokeWidth: 1, strokeDasharray: '4 4' }}
            />
            <ReferenceLine y={first} stroke="#94A3B8" strokeDasharray="4 4" />
            <Area
              type="linear"
              dataKey="price"
              stroke={strokeColor}
              strokeWidth={2.5}
              fill={`url(#${gradientId})`}
              dot={<StockTickDot />}
              activeDot={{ r: 5.5, strokeWidth: 2, stroke: '#FFFFFF', fill: strokeColor }}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <p className="text-[11px] text-[#6B7280] flex flex-wrap items-center gap-4">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#16A34A]" />
          Green = Price went up
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#EF4444]" />
          Red = Price dropped (Save money!)
        </span>
      </p>
    </div>
  );
}
