import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  YAxis,
} from 'recharts';

export default function TvSparkline({
  history = [],
  minPrice = 25,
  maxPrice = 35,
  currentPrice = 25,
}) {
  const rawPoints =
    history.length >= 2
      ? history
      : [
          { newPrice: currentPrice, createdAt: Date.now() - 60000 },
          { newPrice: currentPrice, createdAt: Date.now() },
        ];

  const data = rawPoints.map((pt, idx) => ({
    idx,
    price: pt.newPrice,
  }));

  return (
    <div className="w-full h-14 bg-[#070B12] border border-slate-800/80 rounded">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 6, right: 6, left: 6, bottom: 6 }}>
          <defs>
            <linearGradient id="tvSparkFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.35} />
              <stop offset="95%" stopColor="#38BDF8" stopOpacity={0.04} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#1E293B" strokeDasharray="2 2" />
          <YAxis hide domain={[Math.max(0, minPrice - 1), maxPrice + 1]} />
          <Area
            type="linear"
            dataKey="price"
            stroke="#38BDF8"
            strokeWidth={2}
            fill="url(#tvSparkFill)"
            dot={{ r: 2.5, fill: '#F97316', strokeWidth: 0 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
