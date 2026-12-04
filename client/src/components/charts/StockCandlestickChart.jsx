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
import { formatINR } from '../../utils/currency';

/**
 * Build OHLC candlestick + moving average + activity bars from PriceHistory entries.
 */
export const buildCandleSeries = (history = [], fallbackPrice = 25) => {
  const source =
    history.length >= 2
      ? history
      : [
          {
            previousPrice: fallbackPrice,
            newPrice: fallbackPrice,
            changeType: 'INITIAL',
            reason: 'Opening price',
            createdAt: new Date(Date.now() - 120000).toISOString(),
          },
          {
            previousPrice: fallbackPrice,
            newPrice: fallbackPrice,
            changeType: 'LIVE',
            reason: 'Current price',
            createdAt: new Date().toISOString(),
          },
        ];

  return source.map((entry, idx) => {
    const open = Number(entry.previousPrice ?? entry.newPrice ?? fallbackPrice);
    const close = Number(entry.newPrice ?? fallbackPrice);
    const isUp = close >= open;
    const bodyLow = Math.min(open, close);
    const bodyHigh = Math.max(open, close);
    const high = bodyHigh + (isUp ? 0.35 : 0.2);
    const low = Math.max(1, bodyLow - (isUp ? 0.2 : 0.35));

    const slice3 = source.slice(Math.max(0, idx - 2), idx + 1);
    const maFast =
      slice3.reduce((s, e) => s + Number(e.newPrice ?? fallbackPrice), 0) / slice3.length;

    const slice6 = source.slice(Math.max(0, idx - 5), idx + 1);
    const maSlow =
      slice6.reduce((s, e) => s + Number(e.newPrice ?? fallbackPrice), 0) / slice6.length;

    const delta = Math.abs(close - open);
    const volume = Math.max(2, Math.round(delta * 8 + (idx % 3) * 3 + 4));

    const dt = new Date(entry.createdAt || Date.now());
    return {
      time: dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      fullTime: dt.toLocaleString('en-IN'),
      open,
      close,
      high: Math.round(high * 100) / 100,
      low: Math.round(low * 100) / 100,
      candleRange: [low, high],
      isUp,
      maFast: Math.round(maFast * 100) / 100,
      maSlow: Math.round(maSlow * 100) / 100,
      volume,
      changeType: entry.changeType || 'MARKET',
      reason: entry.reason || '',
    };
  });
};

function CandlestickShape(props) {
  const { x, y, width, height, payload } = props;
  if (!payload || width <= 0 || height <= 0) return null;

  const { open, close, high, low, isUp } = payload;
  const totalSpan = Math.max(high - low, 0.001);
  const scaleY = (val) => y + ((high - val) / totalSpan) * height;

  const yOpen = scaleY(open);
  const yClose = scaleY(close);
  const bodyTop = Math.min(yOpen, yClose);
  const bodyHeight = Math.max(3, Math.abs(yClose - yOpen));
  const centerX = x + width / 2;
  const candleWidth = Math.max(5, Math.min(14, width * 0.65));
  const color = isUp ? '#22C55E' : '#EF4444';

  return (
    <g>
      <line x1={centerX} y1={y} x2={centerX} y2={y + height} stroke={color} strokeWidth={1.6} />
      <rect
        x={centerX - candleWidth / 2}
        y={bodyTop}
        width={candleWidth}
        height={bodyHeight}
        fill={color}
        rx={1}
      />
    </g>
  );
}

function CandleTooltip({ active, payload, isDay = false }) {
  if (!active || !payload?.length) return null;
  const d = payload[0]?.payload;
  if (!d) return null;
  const diff = Math.round((d.close - d.open) * 100) / 100;

  return (
    <div
      className={`rounded-lg border px-3 py-2 text-[11px] shadow-2xl ${
        isDay
          ? 'bg-white border-slate-200 text-slate-900'
          : 'bg-[#0B121E]/95 border-slate-700 text-slate-100'
      }`}
    >
      <p className={`mb-1 ${isDay ? 'text-slate-500' : 'text-slate-400'}`}>{d.fullTime}</p>
      <div className="flex items-center justify-between gap-4 font-mono">
        <span>Before: {formatINR(d.open)}</span>
        <span
          className={
            d.isUp
              ? isDay
                ? 'text-emerald-600 font-bold'
                : 'text-[#22C55E] font-bold'
              : isDay
                ? 'text-red-600 font-bold'
                : 'text-[#EF4444] font-bold'
          }
        >
          After: {formatINR(d.close)}
        </span>
      </div>
      <p
        className={`mt-0.5 font-semibold ${
          d.isUp
            ? isDay
              ? 'text-emerald-600'
              : 'text-[#22C55E]'
            : isDay
              ? 'text-red-600'
              : 'text-[#EF4444]'
        }`}
      >
        {diff > 0 ? `▲ Went Up +₹${diff}` : diff < 0 ? `▼ Dropped -₹${Math.abs(diff)}` : 'No Change'}
      </p>
      {d.reason && <p className={`mt-1 max-w-[200px] ${isDay ? 'text-sky-600' : 'text-sky-300'}`}>{d.reason}</p>}
    </div>
  );
}

export default function StockCandlestickChart({
  title,
  history = [],
  currentPrice = 25,
  height = 280,
  showVolume = true,
  accentColor = '#38BDF8',
  isDay = false,
}) {
  const data = buildCandleSeries(history, currentPrice);
  const lows = data.map((d) => d.low);
  const highs = data.map((d) => d.high);
  const minVal = Math.min(...lows);
  const maxVal = Math.max(...highs);
  const pad = Math.max(0.8, (maxVal - minVal) * 0.2);

  const latest = data[data.length - 1];
  const first = data[0];
  const netDelta = Math.round((latest.close - first.open) * 100) / 100;
  const isPositive = netDelta >= 0;

  const isAutoHeight = height === 'auto';
  const mainHeight = isAutoHeight ? undefined : showVolume ? Math.round(height * 0.68) : height;
  const volHeight = isAutoHeight ? undefined : showVolume ? Math.max(56, height - mainHeight - 18) : 0;

  return (
    <div
      className={`flex flex-col h-full min-h-0 border rounded-lg p-3 transition-colors ${
        isDay ? 'bg-white border-slate-200 shadow-sm' : 'bg-[#0B1320] border-slate-800/90'
      }`}
    >
      {/* Plain-Language + Stock Price Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] mb-1.5 shrink-0">
        <div className="flex flex-wrap items-center gap-3">
          <span className={`inline-flex items-center gap-1.5 font-bold text-xs ${isDay ? 'text-slate-900' : 'text-slate-100'}`}>
            <span
              className="h-2.5 w-2.5 rounded-full shrink-0"
              style={{ backgroundColor: accentColor }}
            />
            {title}
          </span>
          <span className={`font-mono ${isDay ? 'text-slate-500' : 'text-slate-400'}`}>
            Start <strong className={isDay ? 'text-slate-900' : 'text-slate-200'}>{formatINR(first.open)}</strong>
          </span>
          <span className={`font-mono ${isDay ? 'text-slate-500' : 'text-slate-400'}`}>
            Low <strong className={isDay ? 'text-emerald-600' : 'text-[#22C55E]'}>{formatINR(Math.min(...data.map((d) => d.close)))}</strong>
          </span>
          <span className={`font-mono ${isDay ? 'text-slate-500' : 'text-slate-400'}`}>
            High <strong className={isDay ? 'text-red-600' : 'text-[#EF4444]'}>{formatINR(Math.max(...data.map((d) => d.close)))}</strong>
          </span>
        </div>

        <div className="flex items-center gap-2 font-mono">
          <span className={`text-xs font-extrabold ${isDay ? 'text-slate-900' : 'text-white'}`}>
            Now: {formatINR(latest.close)}
          </span>
          <span
            className={`px-2 py-0.5 rounded font-bold ${
              netDelta > 0
                ? isDay
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-[#22C55E]/15 text-[#22C55E]'
                : netDelta < 0
                  ? isDay
                    ? 'bg-red-50 text-red-600'
                    : 'bg-[#EF4444]/15 text-[#EF4444]'
                  : isDay
                    ? 'bg-slate-100 text-slate-600'
                    : 'bg-slate-800 text-slate-300'
            }`}
          >
            {netDelta > 0
              ? `▲ +₹${netDelta}`
              : netDelta < 0
                ? `▼ -₹${Math.abs(netDelta)}`
                : 'Same'}
          </span>
        </div>
      </div>

      {/* Candlestick + Trend Line Pane */}
      <div
        className={isAutoHeight ? 'w-full flex-[2] min-h-[110px]' : ''}
        style={isAutoHeight ? undefined : { width: '100%', height: mainHeight }}
      >
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 6, right: 4, left: -12, bottom: 0 }}>
            <CartesianGrid stroke={isDay ? '#E2E8F0' : '#172235'} strokeDasharray="3 3" />
            <XAxis
              dataKey="time"
              hide={showVolume}
              stroke={isDay ? '#CBD5E1' : '#475569'}
              tick={{ fill: isDay ? '#475569' : '#64748B', fontSize: 10 }}
              tickLine={false}
            />
            <YAxis
              orientation="right"
              domain={[Math.max(0, minVal - pad), maxVal + pad]}
              stroke={isDay ? '#CBD5E1' : '#334155'}
              tick={{ fill: isDay ? '#475569' : '#94A3B8', fontSize: 10 }}
              tickLine={false}
              tickFormatter={(v) => `₹${v.toFixed(0)}`}
              width={44}
            />
            <Tooltip content={<CandleTooltip isDay={isDay} />} />
            <ReferenceLine
              y={latest.close}
              stroke={isPositive ? '#22C55E' : '#EF4444'}
              strokeDasharray="3 3"
            />
            <Bar
              dataKey="candleRange"
              shape={<CandlestickShape />}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="maFast"
              stroke={accentColor}
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="maSlow"
              stroke="#F59E0B"
              strokeWidth={1.4}
              dot={false}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Activity Bars Sub-Pane */}
      {showVolume && (
        <div
          className={`border-t pt-1 ${isAutoHeight ? 'w-full flex-1 min-h-[48px]' : ''} ${
            isDay ? 'border-slate-200' : 'border-slate-800/80'
          }`}
          style={isAutoHeight ? undefined : { width: '100%', height: volHeight }}
        >
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 2, right: 4, left: -12, bottom: 0 }}>
              <CartesianGrid stroke={isDay ? '#E2E8F0' : '#152031'} vertical={false} />
              <XAxis
                dataKey="time"
                stroke={isDay ? '#CBD5E1' : '#475569'}
                tick={{ fill: isDay ? '#475569' : '#64748B', fontSize: 10 }}
                tickLine={false}
              />
              <YAxis orientation="right" hide width={44} />
              <Bar dataKey="volume" isAnimationActive={false} radius={[1, 1, 0, 0]}>
                {data.map((entry, idx) => (
                  <Cell
                    key={`vol-${idx}`}
                    fill={entry.isUp ? '#22C55E' : '#EF4444'}
                    fillOpacity={0.78}
                  />
                ))}
              </Bar>
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Simple Guide for Everyone */}
      <div className={`mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px] ${isDay ? 'text-slate-500' : 'text-slate-400'}`}>
        <span>
          <strong className={isDay ? 'text-emerald-600' : 'text-[#22C55E]'}>Green Bar</strong> = Price Went Up
          <span className={`mx-2 ${isDay ? 'text-slate-300' : 'text-slate-600'}`}>•</span>
          <strong className={isDay ? 'text-red-600' : 'text-[#EF4444]'}>Red Bar</strong> = Price Dropped (Cheaper)
        </span>
        <span>Line = Average Trend</span>
      </div>
    </div>
  );
}
