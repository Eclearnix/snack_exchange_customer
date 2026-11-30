import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CupSoda,
  LineChart as LineChartIcon,
  Maximize2,
  Minimize2,
  Smartphone,
} from 'lucide-react';
import CombinedMarketChart from '../../components/charts/CombinedMarketChart';
import TvSparkline from '../../components/charts/TvSparkline';
import { getMarketOverview } from '../../services/pricing.service';
import { formatINR } from '../../utils/currency';

const REFRESH_INTERVAL_SEC = 10;

export default function MarketTvPage() {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [countdown, setCountdown] = useState(REFRESH_INTERVAL_SEC);
  const [showCombinedChart, setShowCombinedChart] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const loadMarket = useCallback(async () => {
    try {
      const response = await getMarketOverview(40);
      setOverview(response.data);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
      setCountdown(REFRESH_INTERVAL_SEC);
    }
  }, []);

  useEffect(() => {
    loadMarket();
    const secTimer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          loadMarket();
          return REFRESH_INTERVAL_SEC;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(secTimer);
  }, [loadMarket]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen?.();
    } else {
      await document.exitFullscreen?.();
    }
  };

  const products = overview?.products || [];
  const combinedSeries = overview?.combinedSeries || [];
  const recentMovements = overview?.recentMovements || [];

  const formattedCountdown = `00:${String(countdown).padStart(2, '0')}`;
  const midpoint = Math.ceil(products.length / 2);
  const leftColumn = products.slice(0, midpoint);
  const rightColumn = products.slice(midpoint);

  const tickerItems =
    recentMovements.length > 0
      ? recentMovements.map(
          (m) =>
            `${m.productName} ${m.delta > 0 ? '▲' : m.delta < 0 ? '▼' : '•'} ${formatINR(m.newPrice)} (${m.reason})`
        )
      : products.map(
          (p) =>
            `${p.name} trading at ${formatINR(p.currentPrice)} (${p.availableStock} bottles in stock • ${p.demandState} DEMAND)`
        );

  const renderBoardColumn = (columnItems) => (
    <div className="flex flex-col divide-y divide-slate-800/90">
      {/* Column Header Bar */}
      <div className="grid grid-cols-12 items-center bg-[#38BDF8] text-slate-950 font-bold text-xs sm:text-sm tracking-wider uppercase px-4 py-2">
        <div className="col-span-5">Item Name</div>
        <div className="col-span-4 text-center">Price</div>
        <div className="col-span-3 text-right pr-2">Chart</div>
      </div>

      {/* Beverage Rows */}
      {columnItems.map((product, idx) => {
        const isUp = product.direction === 'up';
        const isDown = product.direction === 'down';
        const rowBg = idx % 2 === 0 ? 'bg-[#090D14]' : 'bg-[#0E141F]';
        const priceColor = isUp
          ? 'text-market-green'
          : isDown
            ? 'text-market-red'
            : 'text-market-text';

        return (
          <div
            key={product._id}
            className={`grid grid-cols-12 items-center gap-2 px-4 py-4 ${rowBg} min-h-[96px]`}
          >
            {/* Item Name */}
            <div className="col-span-5 pr-2">
              <p className="text-base sm:text-xl font-semibold text-market-text tracking-tight">
                {product.name}
              </p>
              <p className="text-[11px] font-mono text-market-muted mt-0.5">
                {product.availableStock > 0
                  ? `${product.availableStock} left • ${product.demandState}`
                  : 'OUT OF STOCK'}
              </p>
            </div>

            {/* Price & Delta */}
            <div className={`col-span-4 flex items-center justify-center gap-2 font-mono ${priceColor}`}>
              <span className="text-lg sm:text-2xl font-bold">
                {formatINR(product.currentPrice)}
              </span>
              <span className="inline-flex items-center gap-0.5 text-xs sm:text-sm font-semibold">
                {isUp ? '▲' : isDown ? '▼' : ''}
                {formatINR(Math.abs(product.delta || 0))}
              </span>
            </div>

            {/* Mini Sparkline Chart */}
            <div className="col-span-3">
              <TvSparkline
                history={product.history || []}
                minPrice={product.minPrice}
                maxPrice={product.maxPrice}
                currentPrice={product.currentPrice}
              />
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#05070B] text-market-text flex flex-col justify-between select-none">
      {/* Top Broadcast Header */}
      <header className="bg-[#0B1018] border-b border-slate-800 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
        {/* Left Brand */}
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-slate-900 border border-slate-700 flex items-center justify-center">
            <CupSoda className="h-6 w-6 text-sky-400" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold leading-tight text-white">
              Snack Exchange
            </h1>
            <p className="text-xs text-slate-300 leading-tight">
              Beverage &amp; Refreshment Market
            </p>
          </div>
        </div>

        {/* Center Countdown Banner */}
        <div className="flex items-center gap-3 bg-[#38BDF8] text-slate-950 px-5 py-1.5 rounded-md shadow-lg">
          <span className="text-xs sm:text-sm font-extrabold tracking-wider uppercase">
            Price Change
          </span>
          <span className="bg-[#05070B] text-white font-mono text-lg sm:text-xl font-bold px-2.5 py-0.5 rounded">
            {formattedCountdown}
          </span>
        </div>

        {/* Right Mobile URL & Quick Controls */}
        <div className="flex items-center gap-3">
          <div className="hidden md:flex items-center gap-2 text-right">
            <div>
              <p className="text-[11px] text-slate-300 leading-tight">Order on your mobile at</p>
              <p className="text-xs font-mono font-semibold text-white">
                {typeof window !== 'undefined' ? window.location.host : 'localhost:5173'}
              </p>
            </div>
            <Smartphone className="h-6 w-6 text-slate-200" />
          </div>

          <button
            type="button"
            onClick={() => setShowCombinedChart((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-xs font-medium cursor-pointer ${
              showCombinedChart
                ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
            }`}
          >
            <LineChartIcon className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {showCombinedChart ? 'Hide Overall' : 'Overall Chart'}
            </span>
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            title="Toggle TV Fullscreen"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-slate-900 border border-slate-700 text-xs text-slate-300 hover:text-white cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>

          <Link
            to="/login"
            className="px-3 py-1.5 rounded bg-market-blue hover:bg-blue-500 text-xs font-semibold text-white"
          >
            Order
          </Link>
        </div>
      </header>

      {/* Main Trading Board */}
      <main className="flex-1 flex flex-col">
        {error && (
          <div className="m-4 rounded-lg bg-market-red/10 border border-market-red/30 p-3 text-xs text-red-300">
            {error}
          </div>
        )}

        {loading && !overview ? (
          <div className="flex-1 flex items-center justify-center text-sm text-market-muted">
            Loading Snack Exchange TV Board...
          </div>
        ) : (
          <>
            {/* 2-Column Drink Exchange Style Board */}
            <div className="grid grid-cols-1 lg:grid-cols-2 lg:divide-x divide-slate-800 border-b border-slate-800">
              {renderBoardColumn(leftColumn)}
              {renderBoardColumn(rightColumn.length > 0 ? rightColumn : [])}
            </div>

            {/* Optional Single Overall Multi-Beverage Chart */}
            {showCombinedChart && (
              <div className="bg-[#090D14] border-b border-slate-800 p-4 sm:p-6">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-sky-400">
                    Overall Multi-Beverage Market Chart
                  </h2>
                  <span className="text-xs font-mono text-market-muted">
                    All Active Beverages Combined
                  </span>
                </div>
                <CombinedMarketChart
                  products={products}
                  combinedSeries={combinedSeries}
                  height={240}
                />
              </div>
            )}
          </>
        )}
      </main>

      {/* Bottom SXN Scrolling Ticker */}
      <footer className="bg-white text-slate-950 border-t-2 border-sky-400 flex items-center overflow-hidden h-10">
        <div className="bg-[#0B1018] text-sky-400 font-black italic tracking-tighter px-4 h-full flex items-center text-lg border-r-2 border-sky-400 shrink-0 z-10">
          SXN
        </div>
        <div className="flex-1 overflow-hidden">
          <div className="animate-tv-ticker text-sm font-semibold tracking-tight py-2">
            {[...tickerItems, ...tickerItems].map((text, idx) => (
              <span key={idx} className="mx-6">
                {text}
                <span className="ml-6 text-slate-400">|</span>
              </span>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}
