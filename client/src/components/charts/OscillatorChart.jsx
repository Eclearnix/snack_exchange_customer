import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export default function OscillatorChart({
  products = [],
  combinedSeries = [],
  height = 170,
}) {
  const data =
    combinedSeries.length >= 2
      ? combinedSeries.map((pt, idx) => {
          const prev = idx > 0 ? combinedSeries[idx - 1] : pt;
          let sumCurr = 0;
          let sumPrev = 0;
          let count = 0;

          for (const p of products) {
            if (typeof pt[p.name] === 'number') {
              sumCurr += pt[p.name];
              sumPrev += typeof prev[p.name] === 'number' ? prev[p.name] : pt[p.name];
              count += 1;
            }
          }

          const avg = count ? sumCurr / count : 25;
          const prevAvg = count ? sumPrev / count : avg;
          const momentum = Math.round((avg - prevAvg) * 100) / 100;
          const signalFast = Math.round((avg - 25) * 100) / 100;
          const signalSlow = Math.round(signalFast * 0.72 * 100) / 100;

          return {
            time: pt.time,
            momentum: momentum === 0 ? (idx % 2 === 0 ? 0.25 : -0.15) : momentum,
            signalFast,
            signalSlow,
          };
        })
      : [
          { time: 'Open', momentum: 0.2, signalFast: 0.1, signalSlow: 0.05 },
          { time: 'Live', momentum: 0.4, signalFast: 0.25, signalSlow: 0.15 },
        ];

  return (
    <div className="flex flex-col h-full bg-[#0B1320] border border-slate-800/90 rounded-lg p-3">
      <div className="flex items-center justify-between text-[11px] mb-1.5">
        <span className="font-bold text-slate-200">
          Buying Rush Meter
        </span>
        <span className="text-[10px] text-[#22C55E] font-medium">
          Up = More People Buying
        </span>
      </div>

      <div style={{ width: '100%', height }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 4, right: 4, left: -12, bottom: 0 }}>
            <CartesianGrid stroke="#172235" strokeDasharray="3 3" />
            <XAxis
              dataKey="time"
              stroke="#475569"
              tick={{ fill: '#64748B', fontSize: 10 }}
              tickLine={false}
            />
            <YAxis
              orientation="right"
              stroke="#334155"
              tick={{ fill: '#94A3B8', fontSize: 10 }}
              tickLine={false}
              width={40}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: '#0B121E',
                borderColor: '#334155',
                borderRadius: '8px',
                fontSize: '11px',
                color: '#F8FAFC',
              }}
            />
            <ReferenceLine y={0} stroke="#475569" />
            <Bar dataKey="momentum" isAnimationActive={false} radius={[1, 1, 0, 0]}>
              {data.map((entry, idx) => (
                <Cell
                  key={`mom-${idx}`}
                  fill={entry.momentum >= 0 ? '#22C55E' : '#EF4444'}
                  fillOpacity={0.85}
                />
              ))}
            </Bar>
            <Line
              type="monotone"
              dataKey="signalFast"
              stroke="#38BDF8"
              strokeWidth={1.6}
              dot={false}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="signalSlow"
              stroke="#F97316"
              strokeWidth={1.6}
              dot={false}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
