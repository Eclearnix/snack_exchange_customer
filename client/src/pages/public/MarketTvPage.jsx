import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  Play,
  QrCode,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import StockCandlestickChart from '../../components/charts/StockCandlestickChart';
import OscillatorChart from '../../components/charts/OscillatorChart';
import ProductImage from '../../components/products/ProductImage';
import LiveTvQrModal, { LiveTvQrBadge } from '../../components/common/LiveTvQrModal';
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
import {
  isSirenAudioUnlocked,
  playLoudSiren,
  stopLoudSiren,
  unlockSirenAudio,
} from '../../utils/sirenAudio';

const DEFAULT_REFRESH_INTERVAL_SEC = 30;
const SPOTLIGHT_INTERVAL_SEC = 6;
const DEFAULT_SIREN_SPOTLIGHT_SEC = 5;

export default function MarketTvPage() {
  const navigate = useNavigate();
  const { socket, connected: socketConnected } = useSocket();
  const { showError, showInfo } = useToast();
  const [overview, setOverview] = useState(null);
  const [selectedId, setSelectedId] = useState('');
  const [viewMode, setViewMode] = useState('simple');
  const [autoRotate, setAutoRotate] = useState(true);
  const [spotlightSec, setSpotlightSec] = useState(SPOTLIGHT_INTERVAL_SEC);
  const [loading, setLoading] = useState(true);
  const syncIntervalRef = useRef(DEFAULT_REFRESH_INTERVAL_SEC);
  const sirenDurationRef = useRef(DEFAULT_SIREN_SPOTLIGHT_SEC);
  const [countdown, setCountdown] = useState(DEFAULT_REFRESH_INTERVAL_SEC);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [priceBreakAlert, setPriceBreakAlert] = useState(null);
  const [alertCountdownSec, setAlertCountdownSec] = useState(DEFAULT_SIREN_SPOTLIGHT_SEC);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [audioUnlocked, setAudioUnlocked] = useState(() => isSirenAudioUnlocked());
  const soundEnabledRef = useRef(true);
  const seenBreakKeysRef = useRef(new Set());
  const initialPollDoneRef = useRef(false);
  const alertTimerRef = useRef(null);
  const isFetchingRef = useRef(false);
  const hasLoadedOverviewRef = useRef(false);
  const consecutiveErrorsRef = useRef(0);
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('tvTheme') || 'night';
    } catch {
      return 'night';
    }
  });
  const isDay = theme === 'day';

  const toggleTheme = () => {
    setTheme((prev) => {
      const next = prev === 'day' ? 'night' : 'day';
      try {
        localStorage.setItem('tvTheme', next);
      } catch {
        // ignore storage restrictions
      }
      return next;
    });
  };

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  // Unlock browser Web Audio on the first interaction anywhere on TV page
  useEffect(() => {
    const handleUnlock = async () => {
      const ok = await unlockSirenAudio();
      if (ok) setAudioUnlocked(true);
    };

    window.addEventListener('pointerdown', handleUnlock, { passive: true });
    window.addEventListener('keydown', handleUnlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
      clearTimeout(alertTimerRef.current);
      stopLoudSiren();
    };
  }, []);

  const dismissPriceBreakAlert = useCallback(() => {
    clearTimeout(alertTimerRef.current);
    stopLoudSiren();
    setPriceBreakAlert(null);
    setAlertCountdownSec(sirenDurationRef.current);
  }, []);

  const triggerPriceBreakAlarm = useCallback(
    (payload) => {
      if (!payload) return;
      const key = `${payload.productId || payload.name}-${Math.floor(
        new Date(payload.createdAt || Date.now()).getTime() / 5000
      )}`;
      seenBreakKeysRef.current.add(key);

      if (payload.productId) {
        setSelectedId(payload.productId);
        setSpotlightSec(SPOTLIGHT_INTERVAL_SEC);
      }

      const activeSirenSec = sirenDurationRef.current;
      const activeSirenMs = activeSirenSec * 1000;

      setAlertCountdownSec(activeSirenSec);
      setPriceBreakAlert({
        productId: payload.productId,
        name: payload.name || payload.productName || 'Drink',
        previousPrice: payload.previousPrice,
        newPrice: payload.newPrice,
        delta: payload.delta,
        reason: payload.reason || 'Special Price Break!',
      });

      clearTimeout(alertTimerRef.current);
      if (soundEnabledRef.current) {
        playLoudSiren(activeSirenMs);
      }

      alertTimerRef.current = setTimeout(() => {
        stopLoudSiren();
        setPriceBreakAlert(null);
        setAlertCountdownSec(sirenDurationRef.current);
      }, activeSirenMs);

      showInfo(
        `${payload.name || payload.productName}: ${formatINR(payload.previousPrice)} → ${formatINR(payload.newPrice)}`,
        'Price Break Alert'
      );
    },
    [showInfo]
  );

  useEffect(() => {
    if (!priceBreakAlert) return undefined;
    const intervalId = setInterval(() => {
      setAlertCountdownSec((prev) => Math.max(1, prev - 1));
    }, 1000);
    return () => clearInterval(intervalId);
  }, [priceBreakAlert]);

  const handleToggleSound = async () => {
    const unlocked = await unlockSirenAudio();
    if (unlocked) setAudioUnlocked(true);

    if (!audioUnlocked && soundEnabled) {
      return;
    }

    setSoundEnabled((prev) => {
      const next = !prev;
      if (!next) {
        stopLoudSiren();
      }
      return next;
    });
  };

  const loadMarket = useCallback(async () => {
    if (isFetchingRef.current) {
      return;
    }
    isFetchingRef.current = true;
    try {
      const response = await getMarketOverview(40);
      const rawData = response.data;
      const sodaProducts = (rawData?.products || []).filter(
        (p) =>
          p?.pricingMode !== 'fixed_pos' &&
          String(p?.category || '').trim().toLowerCase() === 'planet sodas'
      );
      const sodaIdSet = new Set(sodaProducts.map((p) => String(p._id)));
      const data = {
        ...rawData,
        products: sodaProducts,
        recentMovements: (rawData?.recentMovements || []).filter((m) =>
          sodaIdSet.has(String(m.productId))
        ),
      };
      hasLoadedOverviewRef.current = true;
      consecutiveErrorsRef.current = 0;
      const nextSyncSec = Number(data?.syncIntervalSec);
      if (Number.isFinite(nextSyncSec) && nextSyncSec >= 5) {
        syncIntervalRef.current = nextSyncSec;
      }
      const nextSirenSec = Number(data?.sirenAlertDurationSec);
      if (Number.isFinite(nextSirenSec) && nextSirenSec >= 2) {
        sirenDurationRef.current = nextSirenSec;
      }
      setOverview(data);
      setSelectedId((curr) =>
        curr && data?.products?.some((p) => p._id === curr)
          ? curr
          : data?.products?.[0]?._id || ''
      );

      const breakMovements = (data?.recentMovements || []).filter(
        (m) => m.changeType === 'MANUAL_PRICE_BREAK' || m.changeType === 'AUTO_PRICE_BREAK'
      );

      if (!initialPollDoneRef.current) {
        initialPollDoneRef.current = true;
        breakMovements.forEach((m) => {
          const key = `${m.productId}-${Math.floor(new Date(m.createdAt || 0).getTime() / 5000)}`;
          seenBreakKeysRef.current.add(key);
          if (m._id) seenBreakKeysRef.current.add(String(m._id));
        });
      } else {
        const freshBreak = breakMovements.find((m) => {
          const timeKey = `${m.productId}-${Math.floor(new Date(m.createdAt || 0).getTime() / 5000)}`;
          return !seenBreakKeysRef.current.has(String(m._id)) && !seenBreakKeysRef.current.has(timeKey);
        });
        if (freshBreak) {
          seenBreakKeysRef.current.add(String(freshBreak._id));
          triggerPriceBreakAlarm({
            productId: String(freshBreak.productId),
            name: freshBreak.productName,
            previousPrice: freshBreak.previousPrice,
            newPrice: freshBreak.newPrice,
            delta: freshBreak.delta,
            reason: freshBreak.reason,
            createdAt: freshBreak.createdAt,
          });
        }
      }
    } catch (err) {
      consecutiveErrorsRef.current += 1;
      if (!hasLoadedOverviewRef.current || consecutiveErrorsRef.current >= 2) {
        showError(err.message, 'TV Feed Error');
      }
    } finally {
      isFetchingRef.current = false;
      setLoading(false);
      setCountdown(syncIntervalRef.current);
    }
  }, [showError, triggerPriceBreakAlarm]);

  useEffect(() => {
    loadMarket();
    const secTimer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          loadMarket();
          return syncIntervalRef.current;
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
      triggerPriceBreakAlarm(payload);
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

    const handleShopSettingsUpdated = (payload) => {
      const nextSyncSec = Number(payload?.tvSyncIntervalSec);
      if (Number.isFinite(nextSyncSec) && nextSyncSec >= 5) {
        syncIntervalRef.current = nextSyncSec;
        setCountdown(nextSyncSec);
      }
      const nextSirenSec = Number(payload?.sirenAlertDurationSec);
      if (Number.isFinite(nextSirenSec) && nextSirenSec >= 2) {
        sirenDurationRef.current = nextSirenSec;
      }
    };

    socket.on('priceUpdated', handlePriceUpdated);
    socket.on('priceBreakTriggered', handlePriceBreak);
    socket.on('inventoryUpdated', handleInventoryUpdated);
    socket.on('demandUpdated', handleDemandUpdated);
    socket.on('shopSettingsUpdated', handleShopSettingsUpdated);

    return () => {
      socket.off('priceUpdated', handlePriceUpdated);
      socket.off('priceBreakTriggered', handlePriceBreak);
      socket.off('inventoryUpdated', handleInventoryUpdated);
      socket.off('demandUpdated', handleDemandUpdated);
      socket.off('shopSettingsUpdated', handleShopSettingsUpdated);
    };
  }, [socket, triggerPriceBreakAlarm]);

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
  const displayedProducts = focusedProduct ? [focusedProduct] : [];

  // Auto-cycle spotlight product: Mango -> Orange -> Grapes -> Pineapple -> ...
  useEffect(() => {
    if (!autoRotate || Boolean(priceBreakAlert) || products.length <= 1) {
      return undefined;
    }

    const timer = setInterval(() => {
      setSpotlightSec((prev) => {
        if (prev <= 1) {
          setSelectedId((curr) => {
            const idx = products.findIndex((p) => p._id === curr);
            const nextIdx = idx >= 0 ? (idx + 1) % products.length : 0;
            return products[nextIdx]?._id || '';
          });
          return SPOTLIGHT_INTERVAL_SEC;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [autoRotate, priceBreakAlert, products]);

  const handleManualSelect = (productId) => {
    setSelectedId(productId);
    setSpotlightSec(SPOTLIGHT_INTERVAL_SEC);
  };

  const sectorCards = useMemo(() => {
    if (!focusedProduct) return [];

    const focusedMovements = recentMovements.filter(
      (m) =>
        String(m.productId) === String(focusedProduct._id) ||
        m.productName === focusedProduct.name
    );

    if (focusedMovements.length > 0) {
      return focusedMovements.slice(0, 4).map((m) => {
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

    return [
      {
        id: focusedProduct._id,
        headline: `${focusedProduct.name} — Price Now: ${formatINR(focusedProduct.currentPrice)}`,
        subtext: `${focusedProduct.piecesSold ?? 0} sold • ${
          focusedProduct.availableStock === 0
            ? 'Out of Stock'
            : focusedProduct.isLowStock || focusedProduct.demandState === 'HIGH'
              ? 'Selling Fast'
              : focusedProduct.demandState === 'LOW'
                ? 'Plenty Available'
                : 'Normal Buying'
        }`,
        positive: focusedProduct.direction !== 'down',
      },
    ];
  }, [recentMovements, focusedProduct]);

  const isAlarmActive = Boolean(priceBreakAlert);

  const alertedProduct = useMemo(() => {
    if (!priceBreakAlert) return null;
    const matched =
      products.find(
        (p) =>
          (priceBreakAlert.productId && String(p._id) === String(priceBreakAlert.productId)) ||
          (priceBreakAlert.name && p.name === priceBreakAlert.name)
      ) || focusedProduct;

    if (!matched) {
      return {
        _id: priceBreakAlert.productId || 'alert-product',
        name: priceBreakAlert.name || 'Beverage',
        category: 'Beverage',
        currentPrice: priceBreakAlert.newPrice ?? 0,
        delta: priceBreakAlert.delta ?? 0,
        minPrice: priceBreakAlert.newPrice ?? 0,
        maxPrice: priceBreakAlert.previousPrice ?? priceBreakAlert.newPrice ?? 0,
        availableStock: 0,
        piecesSold: 0,
        demandState: 'LOW',
        history: [],
      };
    }

    return {
      ...matched,
      currentPrice: priceBreakAlert.newPrice ?? matched.currentPrice,
      delta: priceBreakAlert.delta ?? matched.delta,
    };
  }, [priceBreakAlert, products, focusedProduct]);

  return (
    <div
      className={`min-h-screen lg:h-screen lg:overflow-hidden flex flex-col select-none transition-colors duration-200 relative ${
        isAlarmActive
          ? 'animate-siren-bg text-white'
          : isDay
            ? 'bg-white text-slate-900'
            : 'bg-[#070D17] text-slate-100'
      }`}
    >
      {/* Full-Screen Red Flickering Emergency Overlay when Price Break triggers */}
      {isAlarmActive && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-40 animate-siren-overlay"
        />
      )}

      {/* Large-Screen 5-Second Siren Spotlight Overlay (Product Image + Analytics) */}
      {priceBreakAlert && alertedProduct && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${alertedProduct.name} Price Break Siren Spotlight`}
          className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-slate-950/92 backdrop-blur-md text-white"
        >
          {/* Flashing Siren Header */}
          <div className="shrink-0 bg-red-600 border-b-2 border-red-300 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shadow-xl">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center justify-center h-9 w-9 rounded-full bg-white text-red-600 animate-bounce shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs sm:text-base font-black uppercase tracking-wider">
                  PRICE BREAK ALERT — SIREN ACTIVE
                </p>
                <p className="text-xs sm:text-sm font-bold text-red-50">
                  {alertedProduct.name} dropped from{' '}
                  <span className="line-through opacity-80">
                    {formatINR(priceBreakAlert.previousPrice)}
                  </span>{' '}
                  to{' '}
                  <span className="px-2 py-0.5 rounded bg-white text-red-700 font-extrabold font-mono">
                    {formatINR(priceBreakAlert.newPrice)}
                  </span>
                  {priceBreakAlert.reason ? ` • ${priceBreakAlert.reason}` : ''}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/35 border border-white/25 text-xs sm:text-sm font-mono font-bold text-white">
                TV resumes in{' '}
                <span className="text-amber-300 font-black">{alertCountdownSec}s</span>
              </span>
              <button
                type="button"
                onClick={dismissPriceBreakAlert}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/30 text-xs font-bold text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
                Back to TV
              </button>
            </div>
          </div>

          {/* Large Split Spotlight Body: Product Image (Left) + Analytics Details & Chart (Right) */}
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 sm:p-6 overflow-hidden">
            {/* Left Large Product Hero Image */}
            <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border-2 border-red-400/70 bg-[#0F1928] shadow-2xl min-h-[260px] lg:min-h-0 flex flex-col">
              <ProductImage
                src={alertedProduct.image}
                alt={alertedProduct.name}
                variant="banner"
                className="w-full h-full min-h-0 object-cover object-center flex-1"
              />

              <div className="absolute top-4 left-4 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-red-600 text-white text-xs sm:text-sm font-black uppercase tracking-wider shadow-lg animate-pulse">
                <span
                  className="h-2.5 w-2.5 rounded-full border border-white"
                  style={{ backgroundColor: getBeverageColor(alertedProduct.name) }}
                />
                Price Break Spotlight
              </div>

              <span
                className={`absolute top-4 right-4 inline-flex items-center px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-bold border shadow-md backdrop-blur-md ${
                  alertedProduct.availableStock === 0
                    ? 'bg-red-600/95 text-white border-red-300'
                    : alertedProduct.isLowStock
                      ? 'bg-amber-500/95 text-slate-950 border-amber-200'
                      : 'bg-emerald-600/95 text-white border-emerald-300'
                }`}
              >
                {alertedProduct.availableStock === 0
                  ? 'Out of Stock'
                  : alertedProduct.isLowStock
                    ? 'Low Stock'
                    : 'In Stock'}
              </span>

              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-5 py-4 flex items-end justify-between gap-4">
                <div>
                  <p className="text-xs uppercase tracking-widest text-red-300 font-bold">
                    {alertedProduct.category}
                  </p>
                  <h2 className="text-3xl sm:text-4xl font-black text-white tracking-tight">
                    {alertedProduct.name}
                  </h2>
                </div>
                <div className="text-right shrink-0">
                  <span className="block text-xs line-through text-slate-300 font-mono">
                    {formatINR(priceBreakAlert.previousPrice)}
                  </span>
                  <span className="text-3xl sm:text-4xl font-black font-mono text-emerald-400">
                    {formatINR(priceBreakAlert.newPrice)}
                  </span>
                </div>
              </div>
            </div>

            {/* Right Product Analytics Details & Live Price Trend */}
            <div className="lg:col-span-6 flex flex-col gap-3 min-h-0">
              {/* Highlighted Price Break & KPI Summary */}
              <div className="shrink-0 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-xl bg-[#0B1320] border border-red-500/40 p-3">
                  <span className="block text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                    Offer Price
                  </span>
                  <span className="text-xl sm:text-2xl font-black font-mono text-emerald-400">
                    {formatINR(priceBreakAlert.newPrice)}
                  </span>
                  <span className="block text-[11px] font-bold text-red-400 mt-0.5">
                    {Number(priceBreakAlert.delta || 0) < 0
                      ? `▼ Save ${formatINR(Math.abs(priceBreakAlert.delta))}`
                      : `Now Live`}
                  </span>
                </div>

                <div className="rounded-xl bg-[#0B1320] border border-slate-800 p-3">
                  <span className="block text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                    Bottles Sold
                  </span>
                  <span className="text-xl sm:text-2xl font-black font-mono text-white">
                    {alertedProduct.piecesSold ?? 0}
                  </span>
                  <span className="block text-[11px] text-slate-400 mt-0.5">Today&apos;s volume</span>
                </div>

                <div className="rounded-xl bg-[#0B1320] border border-slate-800 p-3">
                  <span className="block text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                    Stock Left
                  </span>
                  <span className="text-xl sm:text-2xl font-black font-mono text-white">
                    {alertedProduct.availableStock ?? 0}
                  </span>
                  <span className="block text-[11px] text-slate-400 mt-0.5">Ready at counter</span>
                </div>

                <div className="rounded-xl bg-[#0B1320] border border-slate-800 p-3">
                  <span className="block text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                    Demand &amp; Range
                  </span>
                  <span className="text-lg sm:text-xl font-black uppercase text-amber-300">
                    {alertedProduct.demandState || 'NORMAL'}
                  </span>
                  <span className="block text-[11px] font-mono text-slate-400 mt-0.5">
                    {formatINR(alertedProduct.minPrice ?? priceBreakAlert.newPrice)}–
                    {formatINR(alertedProduct.maxPrice ?? priceBreakAlert.previousPrice)}
                  </span>
                </div>
              </div>

              {/* Product Live Price Analytics Chart */}
              <div className="flex-1 min-h-[220px]">
                <SimpleAllDrinksPriceChart
                  products={[alertedProduct]}
                  combinedSeries={combinedSeries}
                  selectedId={alertedProduct._id || ''}
                  isDay={false}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Top Broadcast Header */}
      <header
        className={`relative z-30 shrink-0 border-b px-4 py-2 flex flex-wrap items-center justify-between gap-3 transition-colors ${
          isDay ? 'bg-white/95 border-slate-200' : 'bg-[#0B121E]/95 border-slate-800'
        }`}
      >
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
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-semibold transition-colors cursor-pointer ${
              isDay
                ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                : 'bg-slate-800/90 hover:bg-slate-700 border-slate-700 text-slate-200'
            }`}
          >
            <ArrowLeft className={`h-3.5 w-3.5 ${isDay ? 'text-slate-600' : 'text-slate-300'}`} />
            Back
          </button>
          <span
            className={`text-base sm:text-xl font-extrabold tracking-wide uppercase ${
              isDay ? 'text-slate-900' : 'text-white'
            }`}
          >
            Beverage Sector Dashboard
          </span>
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded border text-[11px] font-bold uppercase tracking-wider ${
              isDay
                ? 'border-emerald-500/40 bg-emerald-50 text-emerald-700'
                : 'border-[#22C55E]/40 bg-[#22C55E]/10 text-[#22C55E]'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                socketConnected
                  ? isDay
                    ? 'bg-emerald-600 animate-pulse'
                    : 'bg-[#22C55E] animate-pulse'
                  : 'bg-amber-500'
              }`}
            />
            Market Open
          </span>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3">
          <span className={`hidden sm:inline text-xs font-mono ${isDay ? 'text-slate-500' : 'text-slate-400'}`}>
            Sync in{' '}
            <strong className={isDay ? 'text-slate-900' : 'text-white'}>
              {String(Math.floor(countdown / 60)).padStart(2, '0')}:
              {String(countdown % 60).padStart(2, '0')}
            </strong>
          </span>

          {/* Day / Night Mode Toggle */}
          <div
            className={`inline-flex rounded-lg border p-0.5 ${
              isDay
                ? 'bg-slate-100 border-slate-200'
                : 'bg-slate-900 border-slate-700'
            }`}
            role="group"
            aria-label="Theme mode"
          >
            <button
              type="button"
              onClick={() => !isDay && toggleTheme()}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                isDay
                  ? 'bg-white text-amber-600 shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Day Mode (Bright White)"
            >
              <Sun className="h-3.5 w-3.5" />
              Day
            </button>
            <button
              type="button"
              onClick={() => isDay && toggleTheme()}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                !isDay
                  ? 'bg-[#7CE08A] text-[#113819]'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Night Mode (Dark)"
            >
              <Moon className="h-3.5 w-3.5" />
              Night
            </button>
          </div>

          <button
            type="button"
            onClick={handleToggleSound}
            title={
              !soundEnabled
                ? 'Enable Siren Sound'
                : audioUnlocked
                  ? 'Mute Siren Sound'
                  : 'Click to Enable Loud Siren Audio'
            }
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
              !soundEnabled
                ? isDay
                  ? 'bg-slate-100 border-slate-200 text-slate-500'
                  : 'bg-slate-800/80 border-slate-700 text-slate-400'
                : audioUnlocked
                  ? isDay
                    ? 'bg-red-50 border-red-200 text-red-600'
                    : 'bg-red-500/15 border-red-500/35 text-red-400'
                  : isDay
                    ? 'bg-amber-50 border-amber-300 text-amber-700 animate-pulse'
                    : 'bg-amber-500/15 border-amber-500/40 text-amber-300 animate-pulse'
            }`}
          >
            {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">
              {!soundEnabled ? 'Muted' : audioUnlocked ? 'Siren Ready' : 'Enable Siren'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setQrModalOpen(true)}
            title="Show Large Live TV QR Code for Mobile"
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
              isDay
                ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                : 'bg-slate-800/80 hover:bg-slate-700 border-slate-700 text-slate-200'
            }`}
          >
            <QrCode className="h-3.5 w-3.5 text-[#7CE08A]" />
            <span className="hidden md:inline">Mobile QR</span>
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            title="Fullscreen TV Mode"
            className={`p-1.5 rounded border cursor-pointer transition-colors ${
              isDay
                ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                : 'bg-slate-800/80 hover:bg-slate-700 border-slate-700 text-slate-300'
            }`}
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Main Terminal Body */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Center + Right Workspace */}
        <div className="flex-1 min-h-0 flex flex-col min-w-0">
          {/* Sub-Title & Toolbar */}
          <div
            className={`shrink-0 border-b px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 transition-colors ${
              isDay ? 'bg-slate-50/70 border-slate-200' : 'bg-[#0B121E] border-slate-800'
            }`}
          >
            <div className="flex items-center gap-3">
              <h2
                className={`text-sm sm:text-base font-bold tracking-wide ${
                  isDay ? 'text-slate-900' : 'text-slate-100'
                }`}
              >
                Snack Exchange Live Drink Prices &amp; Analytics
              </h2>
              <span
                className={`hidden lg:inline text-[11px] font-medium px-2 py-0.5 rounded ${
                  isDay ? 'bg-white border border-slate-200 text-slate-600' : 'bg-slate-800 text-slate-300'
                }`}
              >
                All prices in Indian Rupees (₹)
              </span>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto">
              {/* Simple vs Pro Stock Chart Mode Toggle */}
              <div
                className={`inline-flex rounded-lg border p-0.5 mr-1 ${
                  isDay ? 'bg-slate-100 border-slate-200' : 'bg-slate-900 border-slate-700'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setViewMode('simple')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                    viewMode === 'simple'
                      ? 'bg-[#22C55E] text-white'
                      : isDay
                        ? 'text-slate-600 hover:text-slate-900'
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
                      ? 'bg-[#7CE08A] text-[#113819]'
                      : isDay
                        ? 'text-slate-600 hover:text-slate-900'
                        : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Stock Chart
                </button>
              </div>

              {/* Auto-Rotate Spotlight Control */}
              <button
                type="button"
                onClick={() => {
                  setAutoRotate((prev) => !prev);
                  setSpotlightSec(SPOTLIGHT_INTERVAL_SEC);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                  autoRotate
                    ? isDay
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-emerald-500/15 border-emerald-500/40 text-[#22C55E]'
                    : isDay
                      ? 'bg-white border-slate-200 text-slate-600'
                      : 'bg-slate-800 border-slate-700 text-slate-300'
                }`}
                title={autoRotate ? 'Pause auto-switch' : 'Resume auto-switch'}
              >
                {autoRotate ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                {autoRotate ? `Auto ${spotlightSec}s` : 'Paused'}
              </button>

              {products.map((p) => (
                <button
                  key={p._id}
                  type="button"
                  onClick={() => handleManualSelect(p._id)}
                  className={`px-2.5 py-1 rounded text-[11px] font-bold transition-colors cursor-pointer ${
                    focusedProduct?._id === p._id
                      ? 'bg-[#7CE08A] text-[#113819]'
                      : isDay
                        ? 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                        : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>

          {loading && !overview ? (
            <div className={`flex-1 flex items-center justify-center text-sm ${isDay ? 'text-slate-500' : 'text-slate-400'}`}>
              Loading Beverage Sector Dashboard...
            </div>
          ) : (
            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2.5 p-2.5 lg:overflow-hidden">
              {/* LEFT PANEL (7 cols): Product Analytics, Graphs & Other Details */}
              <div className="lg:col-span-7 flex flex-col gap-2 min-h-0">
                {/* Top Analytics & Graphs Row */}
                <div className="flex-[1.35] min-h-0 grid grid-cols-1 md:grid-cols-12 gap-2">
                  <div className="md:col-span-7 h-full min-h-[240px] lg:min-h-0">
                    {viewMode === 'simple' ? (
                      <SimpleAllDrinksPriceChart
                        products={products}
                        combinedSeries={combinedSeries}
                        selectedId={focusedProduct?._id || ''}
                        onSelectProduct={handleManualSelect}
                        isDay={isDay}
                      />
                    ) : (
                      <StockCandlestickChart
                        title={
                          focusedProduct
                            ? `${focusedProduct.name} — Detailed Price Bars`
                            : 'Selected Drink'
                        }
                        history={focusedProduct?.history || []}
                        currentPrice={focusedProduct?.currentPrice || 25}
                        height="auto"
                        showVolume
                        accentColor={getBeverageColor(focusedProduct?.name)}
                        isDay={isDay}
                      />
                    )}
                  </div>

                  <div className="md:col-span-5 flex flex-col gap-2 h-full min-h-0">
                    {viewMode === 'simple' ? (
                      <>
                        <div className="flex-1 min-h-[140px] lg:min-h-0">
                          <SimpleSelectedDrinkCard product={focusedProduct} isDay={isDay} />
                        </div>
                        <div className="flex-1 min-h-[130px] lg:min-h-0">
                          <SimpleBottlesSoldChart
                            products={products}
                            selectedId={focusedProduct?._id || ''}
                            isDay={isDay}
                          />
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="flex-1 min-h-[140px] lg:min-h-0">
                          <StockCandlestickChart
                            title={
                              focusedProduct
                                ? `${focusedProduct.name} — Live Price`
                                : 'Selected Drink'
                            }
                            history={focusedProduct?.history || []}
                            currentPrice={focusedProduct?.currentPrice || 25}
                            height="auto"
                            showVolume={false}
                            accentColor={getBeverageColor(focusedProduct?.name)}
                            isDay={isDay}
                          />
                        </div>
                        <div className="flex-1 min-h-[130px] lg:min-h-0">
                          <OscillatorChart
                            products={displayedProducts}
                            combinedSeries={combinedSeries}
                            height="auto"
                            isDay={isDay}
                          />
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Bottom Details Row: All Drinks Prices & Demand Tables */}
                <div className="flex-[0.65] min-h-0 grid grid-cols-1 md:grid-cols-2 gap-2">
                  {/* All Drinks Live Price Table */}
                  <div
                    className={`border rounded-lg p-2.5 flex flex-col min-h-0 overflow-hidden transition-colors ${
                      isDay
                        ? 'bg-white border-slate-200 shadow-sm'
                        : 'bg-[#0B1320] border-slate-800/90'
                    }`}
                  >
                    <div
                      className={`flex items-center justify-between border-b pb-1.5 mb-1.5 shrink-0 ${
                        isDay ? 'border-slate-200' : 'border-slate-800'
                      }`}
                    >
                      <h3
                        className={`text-[11px] font-bold uppercase tracking-wider ${
                          isDay ? 'text-slate-900' : 'text-slate-100'
                        }`}
                      >
                        Today&apos;s Drink Prices
                      </h3>
                      <span className={`text-[10px] font-bold ${isDay ? 'text-emerald-600' : 'text-[#22C55E]'}`}>
                        LIVE NOW
                      </span>
                    </div>

                    <div className={`grid grid-cols-12 text-[9px] font-semibold uppercase pb-1 shrink-0 ${isDay ? 'text-slate-500' : 'text-slate-400'}`}>
                      <span className="col-span-5">Drink</span>
                      <span className="col-span-3 text-right">Price</span>
                      <span className="col-span-4 text-right">Status</span>
                    </div>

                    <div className="flex-1 min-h-0 flex flex-col justify-around space-y-0.5 overflow-hidden">
                      {products.map((p) => {
                        const isActive = focusedProduct?._id === p._id;
                        const isUp = p.direction === 'up';
                        const isDown = p.direction === 'down';
                        const bevColor = getBeverageColor(p.name);
                        const delta = Number(p.delta || 0);
                        const color = isUp
                          ? isDay
                            ? 'text-emerald-600'
                            : 'text-[#22C55E]'
                          : isDown
                            ? isDay
                              ? 'text-red-600'
                              : 'text-[#EF4444]'
                            : isDay
                              ? 'text-slate-800'
                              : 'text-slate-200';

                        return (
                          <button
                            key={p._id}
                            type="button"
                            onClick={() => handleManualSelect(p._id)}
                            className={`w-full grid grid-cols-12 items-center py-1 px-2 rounded text-left transition-colors cursor-pointer ${
                              isActive
                                ? isDay
                                  ? 'bg-slate-100 border border-slate-300'
                                  : 'bg-slate-800/60 border border-slate-700/70'
                                : isDay
                                  ? 'border border-transparent hover:bg-slate-50'
                                  : 'border border-transparent hover:bg-slate-800/35'
                            }`}
                          >
                            <div className="col-span-5 flex items-center gap-1.5 min-w-0">
                              <span
                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: bevColor }}
                              />
                              <p
                                className={`text-xs truncate ${
                                  isActive
                                    ? isDay
                                      ? 'font-extrabold text-slate-900'
                                      : 'font-extrabold text-white'
                                    : isDay
                                      ? 'font-bold text-slate-700'
                                      : 'font-bold text-slate-200'
                                }`}
                              >
                                {p.name}
                              </p>
                            </div>
                            <span className={`col-span-3 text-right font-mono text-xs font-extrabold ${color}`}>
                              {formatINR(p.currentPrice)}
                            </span>
                            <span className={`col-span-4 text-right text-[10px] font-bold ${color}`}>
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

                  {/* All Drinks Sales & Demand Stats */}
                  <div
                    className={`border rounded-lg p-2.5 flex flex-col min-h-0 overflow-hidden transition-colors ${
                      isDay
                        ? 'bg-white border-slate-200 shadow-sm'
                        : 'bg-[#0B1320] border-slate-800/90'
                    }`}
                  >
                    <div
                      className={`flex items-center justify-between border-b pb-1.5 mb-1.5 shrink-0 ${
                        isDay ? 'border-slate-200' : 'border-slate-800'
                      }`}
                    >
                      <h3
                        className={`text-[11px] font-bold uppercase tracking-wider ${
                          isDay ? 'text-slate-900' : 'text-slate-100'
                        }`}
                      >
                        Demand &amp; Sales
                      </h3>
                      <span className={`text-[10px] font-medium ${isDay ? 'text-slate-500' : 'text-slate-400'}`}>
                        ALL DRINKS
                      </span>
                    </div>

                    <div className={`grid grid-cols-12 text-[9px] font-semibold uppercase pb-1 shrink-0 ${isDay ? 'text-slate-500' : 'text-slate-400'}`}>
                      <span className="col-span-5">Drink</span>
                      <span className="col-span-3 text-right">Stock</span>
                      <span className="col-span-4 text-right">Demand</span>
                    </div>

                    <div className="flex-1 min-h-0 flex flex-col justify-around space-y-0.5 overflow-hidden">
                      {products.map((p) => {
                        const isActive = focusedProduct?._id === p._id;
                        const bevColor = getBeverageColor(p.name);
                        const effectiveDemand =
                          p.isLowStock || p.availableStock === 0 ? 'HIGH' : p.demandState;
                        const demandColor =
                          effectiveDemand === 'HIGH'
                            ? isDay
                              ? 'text-emerald-600'
                              : 'text-[#22C55E]'
                            : effectiveDemand === 'LOW'
                              ? isDay
                                ? 'text-red-600'
                                : 'text-[#EF4444]'
                              : isDay
                                ? 'text-sky-600'
                                : 'text-sky-400';
                        const demandLabel = p.availableStock === 0
                          ? 'Out of Stock'
                          : p.isLowStock
                            ? 'Selling Fast'
                            : effectiveDemand === 'HIGH'
                              ? 'Selling Fast'
                              : effectiveDemand === 'LOW'
                                ? 'Best Value'
                                : 'Steady';
                        const availabilityLabel = p.availableStock === 0
                          ? 'Out'
                          : p.isLowStock
                            ? 'Low'
                            : 'In Stock';

                        return (
                          <button
                            key={p._id}
                            type="button"
                            onClick={() => handleManualSelect(p._id)}
                            className={`w-full grid grid-cols-12 items-center py-1 px-2 rounded text-left text-xs transition-colors cursor-pointer ${
                              isActive
                                ? isDay
                                  ? 'bg-slate-100 border border-slate-300'
                                  : 'bg-slate-800/60 border border-slate-700/70'
                                : isDay
                                  ? 'border border-transparent hover:bg-slate-50'
                                  : 'border border-transparent hover:bg-slate-800/35'
                            }`}
                          >
                            <div className="col-span-5 flex items-center gap-1.5 min-w-0">
                              <span
                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: bevColor }}
                              />
                              <p
                                className={`text-xs truncate ${
                                  isActive
                                    ? isDay
                                      ? 'font-bold text-slate-900'
                                      : 'font-bold text-white'
                                    : isDay
                                      ? 'font-semibold text-slate-700'
                                      : 'font-semibold text-slate-200'
                                }`}
                              >
                                {p.name}
                              </p>
                              <span className={`text-[9px] font-mono shrink-0 ${isDay ? 'text-slate-400' : 'text-slate-500'}`}>
                                ({p.piecesSold ?? 0})
                              </span>
                            </div>
                            <span className={`col-span-3 text-right text-[10px] font-semibold ${isDay ? 'text-slate-700' : 'text-slate-300'}`}>
                              {availabilityLabel}
                            </span>
                            <span className={`col-span-4 text-right text-[10px] font-bold ${demandColor}`}>
                              {demandLabel}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* RIGHT PANEL (5 cols): Full-Height Dynamic Product Image Synced With Live Analytics */}
              <div className="lg:col-span-5 flex flex-col min-h-[300px] lg:min-h-0">
                {focusedProduct && (
                  <div
                    key={focusedProduct._id}
                    className={`flex-1 min-h-0 flex flex-col overflow-hidden rounded-xl border transition-all duration-300 ${
                      isDay
                        ? 'bg-white border-slate-200 shadow-sm'
                        : 'bg-[#0B1320] border-slate-800/90'
                    }`}
                  >
                    {/* Hero Image Area filling most of the right panel */}
                    <div
                      className={`relative flex-1 min-h-[220px] lg:min-h-0 overflow-hidden ${
                        isDay ? 'bg-slate-50' : 'bg-[#0F1928]'
                      }`}
                    >
                      <ProductImage
                        src={focusedProduct.image}
                        alt={focusedProduct.name}
                        variant="banner"
                        className="w-full h-full object-cover object-center"
                      />

                      <div className="absolute top-3 left-3 inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-extrabold backdrop-blur-md shadow-sm bg-black/65 text-white border border-white/20">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: getBeverageColor(focusedProduct.name) }}
                        />
                        <span>
                          LIVE ({Math.max(1, products.findIndex((p) => p._id === focusedProduct._id) + 1)}/{products.length})
                        </span>
                        {autoRotate && (
                          <span className="text-[10px] font-mono text-emerald-300">
                            • {spotlightSec}s
                          </span>
                        )}
                      </div>

                      <span
                        className={`absolute top-3 right-3 inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border shadow-sm backdrop-blur-md ${
                          focusedProduct.availableStock === 0
                            ? 'bg-red-600/90 text-white border-red-400/50'
                            : focusedProduct.isLowStock
                              ? 'bg-amber-500/90 text-slate-950 border-amber-300/60'
                              : 'bg-emerald-600/90 text-white border-emerald-400/50'
                        }`}
                      >
                        {focusedProduct.availableStock === 0
                          ? 'Out of Stock'
                          : focusedProduct.isLowStock
                            ? 'Low Stock'
                            : 'In Stock'}
                      </span>

                      {/* Subtle Rotation Dots Indicator */}
                      {products.length > 1 && (
                        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/15">
                          {products.map((p) => {
                            const active = p._id === focusedProduct._id;
                            return (
                              <button
                                key={p._id}
                                type="button"
                                onClick={() => handleManualSelect(p._id)}
                                title={p.name}
                                className={`h-2 rounded-full transition-all cursor-pointer ${
                                  active ? 'w-6 bg-white' : 'w-2 bg-white/45 hover:bg-white/75'
                                }`}
                              />
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Clean Synced Drink Info Footer */}
                    <div
                      className={`shrink-0 px-4 py-2.5 border-t flex flex-wrap items-center justify-between gap-3 ${
                        isDay ? 'bg-white border-slate-200' : 'bg-[#0B1320] border-slate-800'
                      }`}
                    >
                      <div className="min-w-0">
                        <h3 className={`text-xl xl:text-2xl font-extrabold truncate ${isDay ? 'text-slate-900' : 'text-white'}`}>
                          {focusedProduct.name}
                        </h3>
                        <p className={`text-xs ${isDay ? 'text-slate-500' : 'text-slate-400'}`}>
                          {focusedProduct.category} • {focusedProduct.piecesSold ?? 0} sold
                        </p>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="flex items-center gap-2">
                          <span className={`text-2xl xl:text-3xl font-extrabold font-mono ${isDay ? 'text-slate-900' : 'text-white'}`}>
                            {formatINR(focusedProduct.currentPrice)}
                          </span>
                          {(() => {
                            const delta = Number(focusedProduct.delta || 0);
                            return (
                              <span
                                className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                                  delta > 0
                                    ? isDay
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : 'bg-emerald-500/15 text-[#22C55E]'
                                    : delta < 0
                                      ? isDay
                                        ? 'bg-red-50 text-red-600'
                                        : 'bg-red-500/15 text-[#EF4444]'
                                      : isDay
                                        ? 'bg-slate-100 text-slate-600'
                                        : 'bg-slate-800 text-slate-300'
                                }`}
                              >
                                {delta > 0
                                  ? `▲ Up ₹${delta}`
                                  : delta < 0
                                    ? `▼ Save ₹${Math.abs(delta)}!`
                                    : 'Normal Price'}
                              </span>
                            );
                          })()}
                        </div>

                        <LiveTvQrBadge
                          onOpenModal={() => setQrModalOpen(true)}
                          isDay={isDay}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Compact Bottom Live Price Alerts Strip (focused product only) */}
          <footer
            className={`shrink-0 border-t px-3 py-1.5 transition-colors ${
              isDay ? 'bg-slate-50/70 border-slate-200' : 'bg-[#0B121E] border-slate-800'
            }`}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">
              {sectorCards.map((card) => (
                <div
                  key={card.id}
                  className={`rounded border px-2.5 py-1 border-l-2 transition-colors ${
                    isDay
                      ? 'bg-white border-slate-200 shadow-xs'
                      : 'bg-[#0F1928] border-slate-800'
                  }`}
                  style={{
                    borderLeftColor: card.positive ? '#22C55E' : '#EF4444',
                  }}
                >
                  <p className={`text-[11px] font-extrabold tracking-wide truncate ${isDay ? 'text-slate-900' : 'text-white'}`}>
                    {card.headline}
                  </p>
                  <p className={`text-[10px] truncate ${isDay ? 'text-slate-500' : 'text-slate-400'}`}>
                    {card.subtext}
                  </p>
                </div>
              ))}
            </div>
          </footer>
        </div>
      </div>

      <LiveTvQrModal isOpen={qrModalOpen} onClose={() => setQrModalOpen(false)} />
    </div>
  );
}
