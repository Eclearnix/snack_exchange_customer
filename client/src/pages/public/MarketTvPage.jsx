import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import StockCandlestickChart from '../../components/charts/StockCandlestickChart';
import OscillatorChart from '../../components/charts/OscillatorChart';
import {
  SimpleAllDrinksPriceChart,
  SimpleBottlesSoldChart,
  SimpleSelectedDrinkCard,
} from '../../components/charts/SimpleMarketBoardCharts';
import { useSocket } from '../../hooks/useSocket';
import { useToast } from '../../hooks/useToast';
import { getMarketOverview } from '../../services/pricing.service';
import { getBeverageColor } from '../../utils/beverageColors';
import { formatINR } from '../../utils/currency';

const REFRESH_INTERVAL_SEC = 30;

/**
 * Convert the multi-beverage combinedSeries into a composite Beverage Index OHLC history
 * so the main left chart displays real market-wide bullish/bearish candlesticks.
 */
const buildIndexHistory = (products = [], combinedSeries = []) => {
  if (!products.length || !combinedSeries.length) return [];

  let prevAvg = null;
  return combinedSeries.map((pt) => {
    let sum = 0;
    let count = 0;
    for (const p of products) {
      if (typeof pt[p.name] === 'number') {
        sum += pt[p.name];
        count += 1;
      }
    }
    const avg = count ? Math.round((sum / count) * 100) / 100 : 25;
    const open = prevAvg ?? avg;
    prevAvg = avg;
    return {
      previousPrice: open,
      newPrice: avg,
      createdAt: pt.timestamp || new Date().toISOString(),
      reason: 'Composite Beverage Index',
      changeType: 'BEV-IDX',
    };
  });
};

export default function MarketTvPage() {
  const navigate = useNavigate();
  const { socket, connected: socketConnected } = useSocket();
  const { showError, showInfo } = useToast();
  const [overview, setOverview] = useState(null);
  const [selectedId, setSelectedId] = useState('');
  const [viewMode, setViewMode] = useState('simple');
  const [loading, setLoading] = useState(true);
  const [countdown, setCountdown] = useState(REFRESH_INTERVAL_SEC);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const loadMarket = useCallback(async () => {
    try {
      const response = await getMarketOverview(40);
      const data = response.data;
      setOverview(data);
      setSelectedId((curr) =>
        curr && data?.products?.some((p) => p._id === curr)
          ? curr
          : data?.products?.[0]?._id || ''
      );
    } catch (err) {
      showError(err.message, 'TV Feed Error');
    } finally {
      setLoading(false);
      setCountdown(REFRESH_INTERVAL_SEC);
    }
  }, [showError]);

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

  // Real-time Socket.IO market updates
  useEffect(() => {
    if (!socket) return undefined;

    const handlePriceUpdated = (payload) => {
      setOverview((prev) => {
        if (!prev) return prev;

        const nextProducts = (prev.products || []).map((p) => {
          if (p._id !== payload.productId) return p;
          const nextHist = [
            ...(p.history || []),
            {
              _id: `tv-${Date.now()}`,
              previousPrice: payload.previousPrice,
              newPrice: payload.newPrice,
              changeType: payload.changeType,
              reason: payload.reason,
              createdAt: payload.createdAt || new Date().toISOString(),
            },
          ].slice(-30);

          return {
            ...p,
            currentPrice: payload.newPrice,
            delta: payload.delta,
            direction: payload.direction,
            demandState: payload.demandState || p.demandState,
            history: nextHist,
          };
        });

        const lastPoint = prev.combinedSeries?.[prev.combinedSeries.length - 1] || {};
        const dt = new Date(payload.createdAt || Date.now());
        const nextPoint = {
          ...lastPoint,
          timestamp: dt.toISOString(),
          time: dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
          fullTime: dt.toLocaleString('en-IN'),
          [payload.name]: payload.newPrice,
        };

        const movementEntry = {
          _id: `mov-${Date.now()}`,
          productId: payload.productId,
          productName: payload.name,
          previousPrice: payload.previousPrice,
          newPrice: payload.newPrice,
          delta: payload.delta,
          changeType: payload.changeType,
          reason: payload.reason,
          createdAt: payload.createdAt || new Date().toISOString(),
        };

        return {
          ...prev,
          products: nextProducts,
          combinedSeries: [...(prev.combinedSeries || []), nextPoint].slice(-45),
          recentMovements: [movementEntry, ...(prev.recentMovements || [])].slice(0, 12),
        };
      });
    };

    const handlePriceBreak = (payload) => {
      showInfo(
        `${payload.name}: ${formatINR(payload.previousPrice)} → ${formatINR(payload.newPrice)}`,
        'Price Break Alert'
      );
    };

    const handleInventoryUpdated = (payload) => {
      setOverview((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          products: (prev.products || []).map((p) =>
            p._id === payload.productId
              ? {
                  ...p,
                  availableStock: payload.availableStock,
                  piecesSold: payload.piecesSold ?? p.piecesSold ?? 0,
                  isLowStock: payload.isLowStock || payload.isOutOfStock,
                  demandState:
                    payload.isLowStock || payload.isOutOfStock ? 'HIGH' : p.demandState,
                }
              : p
          ),
        };
      });
    };

    const handleDemandUpdated = (payload) => {
      setOverview((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          products: (prev.products || []).map((p) =>
            p._id === payload.productId
              ? {
                  ...p,
                  demandState: payload.demandState,
                  piecesSold: payload.piecesSold ?? p.piecesSold ?? 0,
                }
              : p
          ),
        };
      });
    };

    socket.on('priceUpdated', handlePriceUpdated);
    socket.on('priceBreakTriggered', handlePriceBreak);
    socket.on('inventoryUpdated', handleInventoryUpdated);
    socket.on('demandUpdated', handleDemandUpdated);

    return () => {
      socket.off('priceUpdated', handlePriceUpdated);
      socket.off('priceBreakTriggered', handlePriceBreak);
      socket.off('inventoryUpdated', handleInventoryUpdated);
      socket.off('demandUpdated', handleDemandUpdated);
    };
  }, [socket, showInfo]);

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

  const focusedProduct =
    products.find((p) => p._id === selectedId) || products[0] || null;

  const indexHistory = useMemo(
    () => buildIndexHistory(products, combinedSeries),
    [products, combinedSeries]
  );

  const avgIndexPrice =
    products.length > 0
      ? Math.round(
          (products.reduce((s, p) => s + p.currentPrice, 0) / products.length) * 100
        ) / 100
      : 25;

  const sectorCards = useMemo(() => {
    if (recentMovements.length > 0) {
      return recentMovements.slice(0, 4).map((m) => {
        const movedUp = m.delta >= 0;
        return {
          id: m._id,
          headline: movedUp
            ? `${m.productName}: Price went up ₹${m.delta} → Now ${formatINR(m.newPrice)}`
            : `${m.productName}: Price dropped ₹${Math.abs(m.delta)} → Now ${formatINR(m.newPrice)} (Save!)`,
          subtext: movedUp
            ? 'More people are buying this drink'
            : 'Cheaper price right now — good time to buy',
          positive: movedUp,
        };
      });
    }

    return products.slice(0, 4).map((p) => ({
      id: p._id,
      headline: `${p.name} — Price Now: ${formatINR(p.currentPrice)}`,
      subtext: `${p.piecesSold ?? 0} sold • ${p.availableStock} left (${
        p.isLowStock || p.demandState === 'HIGH'
          ? 'Selling Fast'
          : p.demandState === 'LOW'
            ? 'Plenty Available'
            : 'Normal Buying'
      })`,
      positive: p.direction !== 'down',
    }));
  }, [recentMovements, products]);

  return (
    <div className="min-h-screen bg-[#070D17] text-slate-100 flex flex-col select-none">
      {/* Top Broadcast Header */}
      <header className="bg-[#0B121E] border-b border-slate-800 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (window.history.state?.idx > 0) {
                navigate(-1);
                return;
              }
              navigate('/');
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-slate-300" />
            Back
          </button>
          <span className="text-base sm:text-xl font-extrabold tracking-wide uppercase text-white">
            Beverage Sector Dashboard
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded border border-[#22C55E]/40 bg-[#22C55E]/10 text-[11px] font-bold uppercase tracking-wider text-[#22C55E]">
            <span
              className={`h-2 w-2 rounded-full ${
                socketConnected ? 'bg-[#22C55E] animate-pulse' : 'bg-amber-400'
              }`}
            />
            Market Open
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden sm:inline text-xs font-mono text-slate-400">
            Sync in <strong className="text-white">00:{String(countdown).padStart(2, '0')}</strong>
          </span>
          <button
            type="button"
            onClick={toggleFullscreen}
            title="Fullscreen TV Mode"
            className="p-1.5 rounded bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-slate-300 cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
          <Link
            to="/login"
            className="px-3.5 py-1.5 rounded bg-[#6D3FE0] hover:bg-[#5B2BD6] text-xs font-bold text-white"
          >
            Order on Mobile
          </Link>
        </div>
      </header>

      {/* Main Terminal Body */}
      <div className="flex-1 flex overflow-hidden">
        {/* Center + Right Workspace */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Sub-Title & Toolbar */}
          <div className="bg-[#0B121E] border-b border-slate-800 px-4 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <h2 className="text-sm sm:text-base font-bold tracking-wide text-slate-100">
                Snack Exchange Live Drink Prices &amp; Analytics
              </h2>
              <span className="hidden lg:inline text-[11px] font-medium px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                All prices in Indian Rupees (₹)
              </span>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto">
              {/* Simple vs Pro Stock Chart Mode Toggle */}
              <div className="inline-flex rounded-lg bg-slate-900 border border-slate-700 p-0.5 mr-1">
                <button
                  type="button"
                  onClick={() => setViewMode('simple')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                    viewMode === 'simple'
                      ? 'bg-[#22C55E] text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Easy View
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('pro')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                    viewMode === 'pro'
                      ? 'bg-[#6D3FE0] text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Stock Chart
                </button>
              </div>

              {products.map((p) => (
                <button
                  key={p._id}
                  type="button"
                  onClick={() => setSelectedId(p._id)}
                  className={`px-2.5 py-1 rounded text-[11px] font-bold transition-colors cursor-pointer ${
                    focusedProduct?._id === p._id
                      ? 'bg-[#6D3FE0] text-white'
                      : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>

          {loading && !overview ? (
            <div className="flex-1 flex items-center justify-center text-sm text-slate-400">
              Loading Beverage Sector Dashboard...
            </div>
          ) : (
            <div className="flex-1 grid grid-cols-1 xl:grid-cols-12 gap-2.5 p-2.5">
              {/* Left Primary Chart (6 cols) */}
              <div className="xl:col-span-6 min-h-[360px]">
                {viewMode === 'simple' ? (
                  <SimpleAllDrinksPriceChart
                    products={products}
                    combinedSeries={combinedSeries}
                    selectedId={focusedProduct?._id || ''}
                    onSelectProduct={setSelectedId}
                  />
                ) : (
                  <StockCandlestickChart
                    title="All Drinks Average Price"
                    history={indexHistory}
                    currentPrice={avgIndexPrice}
                    height={370}
                    showVolume
                  />
                )}
              </div>

              {/* Center Stacked Charts (3 cols) */}
              <div className="xl:col-span-3 flex flex-col gap-2.5">
                {viewMode === 'simple' ? (
                  <>
                    <div className="flex-1 min-h-[210px]">
                      <SimpleSelectedDrinkCard product={focusedProduct} />
                    </div>
                    <div className="flex-1 min-h-[180px]">
                      <SimpleBottlesSoldChart products={products} />
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex-1 min-h-[195px]">
                      <StockCandlestickChart
                        title={
                          focusedProduct
                            ? `${focusedProduct.name} — Live Price`
                            : 'Selected Drink'
                        }
                        history={focusedProduct?.history || []}
                        currentPrice={focusedProduct?.currentPrice || 25}
                        height={195}
                        showVolume={false}
                        accentColor={getBeverageColor(focusedProduct?.name)}
                      />
                    </div>
                    <div className="flex-1 min-h-[175px]">
                      <OscillatorChart
                        products={products}
                        combinedSeries={combinedSeries}
                        height={160}
                      />
                    </div>
                  </>
                )}
              </div>

              {/* Right Watch List + Stock Watch Sidebar (3 cols) */}
              <div className="xl:col-span-3 flex flex-col gap-2.5">
                {/* Watch List */}
                <div className="bg-[#0B1320] border border-slate-800/90 rounded-lg p-3 flex-1">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2 mb-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-100">
                      Today&apos;s Drink Prices
                    </h3>
                    <span className="text-[10px] font-medium text-slate-400">TAP TO VIEW</span>
                  </div>

                  <div className="grid grid-cols-12 text-[10px] font-semibold uppercase text-slate-400 pb-1.5">
                    <span className="col-span-5">Drink</span>
                    <span className="col-span-3 text-right">Price</span>
                    <span className="col-span-4 text-right">Status</span>
                  </div>

                  <div className="divide-y divide-slate-800/70">
                    {products.map((p, idx) => {
                      const isUp = p.direction === 'up';
                      const isDown = p.direction === 'down';
                      const bevColor = getBeverageColor(p.name, idx);
                      const delta = Number(p.delta || 0);
                      const color = isUp
                        ? 'text-[#22C55E]'
                        : isDown
                          ? 'text-[#EF4444]'
                          : 'text-slate-200';
                      const isSelected = focusedProduct?._id === p._id;

                      return (
                        <button
                          key={p._id}
                          type="button"
                          onClick={() => setSelectedId(p._id)}
                          className={`w-full grid grid-cols-12 items-center py-2.5 px-1.5 rounded text-left transition-colors cursor-pointer ${
                            isSelected ? 'bg-slate-800/75' : 'hover:bg-slate-800/40'
                          }`}
                        >
                          <div className="col-span-5 flex items-center gap-2 min-w-0">
                            <span
                              className="h-2.5 w-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: bevColor }}
                            />
                            <p className="text-xs font-bold text-white truncate">
                              {p.name}
                            </p>
                          </div>
                          <span className={`col-span-3 text-right font-mono text-sm font-extrabold ${color}`}>
                            {formatINR(p.currentPrice)}
                          </span>
                          <span className={`col-span-4 text-right text-[11px] font-bold ${color}`}>
                            {delta > 0
                              ? `▲ Up ₹${delta}`
                              : delta < 0
                                ? `▼ Save ₹${Math.abs(delta)}`
                                : 'Normal'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Stock & Demand Watch */}
                <div className="bg-[#0B1320] border border-slate-800/90 rounded-lg p-3">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2 mb-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-100">
                      Bottles Left in Shop
                    </h3>
                    <span className="text-[10px] font-medium text-slate-400">STOCK</span>
                  </div>

                  <div className="divide-y divide-slate-800/70">
                    {products.map((p) => {
                      const effectiveDemand =
                        p.isLowStock || p.availableStock === 0 ? 'HIGH' : p.demandState;
                      const demandColor =
                        effectiveDemand === 'HIGH'
                          ? 'text-[#22C55E]'
                          : effectiveDemand === 'LOW'
                            ? 'text-[#EF4444]'
                            : 'text-sky-400';
                      const demandLabel = p.availableStock === 0
                        ? 'Sold Out'
                        : p.isLowStock
                          ? 'Few Left (Selling Fast)'
                          : effectiveDemand === 'HIGH'
                            ? 'Selling Fast'
                            : effectiveDemand === 'LOW'
                              ? 'Plenty Left'
                              : 'Normal';

                      return (
                        <div
                          key={p._id}
                          className="grid grid-cols-12 items-center py-2 text-xs"
                        >
                          <div className="col-span-5 min-w-0">
                            <p className="font-semibold text-slate-200 truncate">
                              {p.name}
                            </p>
                            <p className="text-[10px] text-slate-400">
                              {p.piecesSold ?? 0} sold
                            </p>
                          </div>
                          <span className="col-span-2 text-right font-mono font-bold text-white">
                            {p.availableStock}
                          </span>
                          <span className={`col-span-5 text-right text-[11px] font-bold ${demandColor}`}>
                            {demandLabel}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Bottom Live Price Alerts Strip */}
          <footer className="bg-[#0B121E] border-t border-slate-800 px-3 py-2.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2 px-1">
              Latest Price Changes &amp; Deals
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
              {sectorCards.map((card) => (
                <div
                  key={card.id}
                  className="rounded bg-[#0F1928] border border-slate-800 px-3 py-2 border-l-2"
                  style={{
                    borderLeftColor: card.positive ? '#22C55E' : '#EF4444',
                  }}
                >
                  <p className="text-[11px] font-extrabold tracking-wide text-white truncate">
                    {card.headline}
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5 truncate">
                    {card.subtext}
                  </p>
                </div>
              ))}
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}
