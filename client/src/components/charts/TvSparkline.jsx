import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  YAxis,
} from 'recharts';

function CustomTickDot({ cx, cy, payload }) {
  if (cx === undefined || cy === undefined) return null;
  const fill =
    payload.stepDir === 'up'
      ? '#16A34A'
      : payload.stepDir === 'down'
        ? '#EF4444'
        : '#6D3FE0';
  return <circle cx={cx} cy={cy} r={3} fill={fill} stroke="#FFFFFF" strokeWidth={1.2} />;
}

export default function TvSparkline({
  history = [],
  currentPrice = 25,
  direction = 'neutral',
  heightClass = 'h-20',
}) {
  const rawPoints =
    history.length >= 2
      ? history
      : [
          { previousPrice: currentPrice, newPrice: currentPrice, createdAt: Date.now() - 60000 },
          { previousPrice: currentPrice, newPrice: currentPrice, createdAt: Date.now() },
        ];

  const data = rawPoints.map((pt, idx) => {
    const prev = pt.previousPrice ?? pt.newPrice;
    const stepDir = pt.newPrice > prev ? 'up' : pt.newPrice < prev ? 'down' : 'neutral';
    return {
      idx,
      price: pt.newPrice,
      stepDir,
    };
  });

  const first = data[0].price;
  const last = data[data.length - 1].price;
  const trend =
    direction === 'up' || last > first
      ? 'up'
      : direction === 'down' || last < first
        ? 'down'
        : 'neutral';

  const strokeColor =
    trend === 'up' ? '#16A34A' : trend === 'down' ? '#EF4444' : '#6D3FE0';
  const fillId = `tvSpark-${trend}-${Math.round(first)}`;

  const prices = data.map((d) => d.price);
  const minVal = Math.min(...prices);
  const maxVal = Math.max(...prices);
  const pad = Math.max(0.5, (maxVal - minVal) * 0.25);

  return (
    <div className={`w-full ${heightClass} bg-[#FAFAFC] border border-[#E5E7EB] rounded-xl px-1`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 8, bottom: 8 }}>
          <defs>
            <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={strokeColor} stopOpacity={0.32} />
              <stop offset="95%" stopColor={strokeColor} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#E5E7EB" strokeDasharray="3 3" vertical={false} />
          <YAxis hide domain={[minVal - pad, maxVal + pad]} />
          <ReferenceLine y={first} stroke="#94A3B8" strokeDasharray="3 3" />
          <Area
            type="linear"
            dataKey="price"
            stroke={strokeColor}
            strokeWidth={2.5}
            fill={`url(#${fillId})`}
            dot={<CustomTickDot />}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
