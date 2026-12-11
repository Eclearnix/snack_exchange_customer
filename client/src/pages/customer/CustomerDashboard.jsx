import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Banknote,
  BellRing,
  Clock,
  CreditCard,
  QrCode,
  Receipt,
  RefreshCw,
  Search,
  Smartphone,
  Store,
  Trash2,
  Truck,
  Tv,
  Zap,
} from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import ProductCard from '../../components/products/ProductCard';
import OrderReceiptModal from '../../components/orders/OrderReceiptModal';
import NewDayResetModal from '../../components/analytics/NewDayResetModal';
import LiveTvQrModal from '../../components/common/LiveTvQrModal';
import { useSocket } from '../../hooks/useSocket';
import { useToast } from '../../hooks/useToast';
import {
  getProducts,
  updateSirenAlertDuration,
  updateTvSyncInterval,
} from '../../services/product.service';
import { createCustomerOrder } from '../../services/order.service';
import { formatINR } from '../../utils/currency';

export default function CustomerDashboard() {
  const navigate = useNavigate();
  const {
    socket,
    connected: socketConnected,
    tvSyncIntervalSec,
    sirenAlertDurationSec,
    refreshShopSettings,
  } = useSocket();
  const { showError, showInfo, showSuccess } = useToast();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [quantities, setQuantities] = useState({});
  const [paymentMethod, setPaymentMethod] = useState('counter_cash');
  const [fulfillmentMode, setFulfillmentMode] = useState('walk_in');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [submittingBill, setSubmittingBill] = useState(false);
  const [instantOrder, setInstantOrder] = useState(null);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [syncSecondsInput, setSyncSecondsInput] = useState(String(tvSyncIntervalSec || 30));
  const [savingSync, setSavingSync] = useState(false);
  const [sirenSecondsInput, setSirenSecondsInput] = useState(
    String(sirenAlertDurationSec || 5)
  );
  const [savingSirenTime, setSavingSirenTime] = useState(false);

  useEffect(() => {
    if (Number.isFinite(Number(tvSyncIntervalSec)) && Number(tvSyncIntervalSec) >= 5) {
      setSyncSecondsInput(String(tvSyncIntervalSec));
    }
  }, [tvSyncIntervalSec]);

  useEffect(() => {
    if (Number.isFinite(Number(sirenAlertDurationSec)) && Number(sirenAlertDurationSec) >= 2) {
      setSirenSecondsInput(String(sirenAlertDurationSec));
    }
  }, [sirenAlertDurationSec]);

  const fetchCatalogue = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
    }
    try {
      const prodRes = await getProducts();
      setProducts(prodRes.data.products || []);
    } catch (err) {
      if (!silent) {
        showError(err.message, 'Failed to Load Market');
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, [showError]);

  useEffect(() => {
    fetchCatalogue();
    if (socketConnected) return undefined;
    const fallbackPoll = setInterval(() => fetchCatalogue({ silent: true }), 5000);
    return () => clearInterval(fallbackPoll);
  }, [fetchCatalogue, socketConnected]);

  // Real-time Socket.IO market listeners
  useEffect(() => {
    if (!socket) return undefined;

    const handlePriceUpdated = (payload) => {
      setProducts((prev) =>
        prev.map((p) =>
          p._id === payload.productId
            ? {
                ...p,
                currentPrice: payload.newPrice,
                pricing: {
                  ...p.pricing,
                  demandState: payload.demandState || p.pricing?.demandState || 'NORMAL',
                  delta: payload.delta,
                  direction: payload.direction,
                  lastChangeType: payload.changeType,
                  lastChangedAt: payload.createdAt,
                },
              }
            : p
        )
      );
    };

    const handlePriceBreak = (payload) => {
      showInfo(
        `${payload.name}: ${formatINR(payload.previousPrice)} → ${formatINR(payload.newPrice)}`,
        'Price Break Alert'
      );
    };

    const handleInventoryUpdated = (payload) => {
      setProducts((prev) =>
        prev.map((p) =>
          p._id === payload.productId
            ? {
                ...p,
                stock: {
                  ...p.stock,
                  availableStock: payload.availableStock,
                  lowStockThreshold: payload.lowStockThreshold,
                  piecesSold: payload.piecesSold ?? p.stock?.piecesSold ?? 0,
                  inStock: payload.inStock,
                  isLowStock: payload.isLowStock,
                  isOutOfStock: payload.isOutOfStock,
                },
                pricing: {
                  ...p.pricing,
                  demandState:
                    payload.isLowStock || payload.isOutOfStock
                      ? 'HIGH'
                      : p.pricing?.demandState || 'NORMAL',
                },
              }
            : p
        )
      );
    };

    const handleDemandUpdated = (payload) => {
      setProducts((prev) =>
        prev.map((p) =>
          p._id === payload.productId
            ? {
                ...p,
                stock: {
                  ...p.stock,
                  piecesSold: payload.piecesSold ?? p.stock?.piecesSold ?? 0,
                },
                pricing: {
                  ...p.pricing,
                  demandState: payload.demandState,
                },
              }
            : p
        )
      );
    };

    const handleReset = () => {
      fetchCatalogue({ silent: true });
    };

    socket.on('priceUpdated', handlePriceUpdated);
    socket.on('priceBreakTriggered', handlePriceBreak);
    socket.on('inventoryUpdated', handleInventoryUpdated);
    socket.on('demandUpdated', handleDemandUpdated);
    socket.on('shopDataReset', handleReset);

    return () => {
      socket.off('priceUpdated', handlePriceUpdated);
      socket.off('priceBreakTriggered', handlePriceBreak);
      socket.off('inventoryUpdated', handleInventoryUpdated);
      socket.off('demandUpdated', handleDemandUpdated);
      socket.off('shopDataReset', handleReset);
    };
  }, [socket, showInfo, fetchCatalogue]);

  const handleQtyChange = useCallback((productId, nextQty) => {
    setQuantities((prev) => {
      if (!nextQty || nextQty <= 0) {
        if (!(productId in prev)) return prev;
        const copy = { ...prev };
        delete copy[productId];
        return copy;
      }
      return { ...prev, [productId]: nextQty };
    });
  }, []);

  const selectedItems = useMemo(() => {
    return products
      .map((product) => {
        const available = product.stock?.availableStock ?? 0;
        const rawQty = quantities[product._id] || 0;
        const quantity = Math.min(rawQty, available);
        if (quantity <= 0) return null;
        return {
          product,
          quantity,
          lineTotal: Math.round(product.currentPrice * quantity * 100) / 100,
        };
      })
      .filter(Boolean);
  }, [products, quantities]);

  const totalBottles = useMemo(
    () => selectedItems.reduce((sum, entry) => sum + entry.quantity, 0),
    [selectedItems]
  );

  const totalBillAmount = useMemo(
    () => selectedItems.reduce((sum, entry) => sum + entry.lineTotal, 0),
    [selectedItems]
  );

  const handleBuyNow = async () => {
    if (selectedItems.length === 0 || submittingBill) return;
    setSubmittingBill(true);
    try {
      const response = await createCustomerOrder({
        items: selectedItems.map(({ product, quantity }) => ({
          productId: product._id,
          quantity,
          expectedUnitPrice: product.currentPrice,
        })),
        paymentMethod,
        fulfillmentMode,
        customerName:
          customerName.trim() ||
          (fulfillmentMode === 'online_delivery' ? 'Online Delivery' : 'Walk-in Customer'),
        customerPhone: customerPhone.trim(),
      });
      setInstantOrder(response.data.order);
      setQuantities({});
      setCustomerName('');
      setCustomerPhone('');
      setPaymentMethod('counter_cash');
      setFulfillmentMode('walk_in');
      showSuccess(
        `Bill generated for ${totalBottles} bottle${totalBottles === 1 ? '' : 's'} (${formatINR(
          response.data.order.totalAmount
        )})!`,
        'Counter Bill Generated'
      );
      await fetchCatalogue({ silent: true });
    } catch (err) {
      showError(err.message, 'Billing Failed');
      await fetchCatalogue({ silent: true });
    } finally {
      setSubmittingBill(false);
    }
  };

  const handleSaveSyncTime = async (e) => {
    e.preventDefault();
    const parsed = Math.round(Number(syncSecondsInput));
    if (!Number.isFinite(parsed) || parsed < 5 || parsed > 3600) {
      showError('Please enter a sync time between 5 and 3600 seconds.', 'Invalid Sync Time');
      return;
    }

    setSavingSync(true);
    try {
      await updateTvSyncInterval({ tvSyncIntervalSec: parsed });
      await refreshShopSettings();
      showSuccess(`TV display sync time updated to ${parsed} seconds.`, 'Sync Time Updated');
    } catch (err) {
      showError(err.message || 'Unable to update sync time.', 'Update Failed');
    } finally {
      setSavingSync(false);
    }
  };

  const handleSaveSirenDuration = async (e) => {
    e.preventDefault();
    const parsed = Math.round(Number(sirenSecondsInput));
    if (!Number.isFinite(parsed) || parsed < 2 || parsed > 120) {
      showError(
        'Please enter a siren alert display time between 2 and 120 seconds.',
        'Invalid Siren Time'
      );
      return;
    }

    setSavingSirenTime(true);
    try {
      await updateSirenAlertDuration({ sirenAlertDurationSec: parsed });
      await refreshShopSettings();
      showSuccess(
        `Siren product spotlight duration updated to ${parsed} seconds.`,
        'Siren Timing Updated'
      );
    } catch (err) {
      showError(err.message || 'Unable to update siren display timing.', 'Update Failed');
    } finally {
      setSavingSirenTime(false);
    }
  };

  const categoryCounts = useMemo(() => {
    const counts = new Map();
    for (const p of products) {
      if (p.category) {
        counts.set(p.category, (counts.get(p.category) || 0) + 1);
      }
      if (p.parentCategory) {
        counts.set(p.parentCategory, (counts.get(p.parentCategory) || 0) + 1);
      }
    }
    return counts;
  }, [products]);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(products.map((p) => p.category).filter(Boolean)));
    if (products.some((p) => String(p.parentCategory || '').toLowerCase() === 'mrp items') && !unique.some((c) => c.toLowerCase() === 'mrp items')) {
      unique.push('MRP Items');
    }
    const sorted = unique.sort((a, b) => {
      const aSoda = a.trim().toLowerCase() === 'planet sodas';
      const bSoda = b.trim().toLowerCase() === 'planet sodas';
      if (aSoda && !bSoda) return -1;
      if (!aSoda && bSoda) return 1;
      return a.localeCompare(b);
    });
    return ['All', ...sorted];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    return products.filter((product) => {
      const matchesCategory =
        selectedCategory === 'All' ||
        String(product.category || '').toLowerCase() === selectedCategory.toLowerCase() ||
        (selectedCategory.toLowerCase() === 'mrp items' &&
          String(product.parentCategory || '').toLowerCase() === 'mrp items');
      const matchesSearch =
        !query ||
        `${product.name || ''} ${product.description || ''} ${product.sku || ''} ${product.category || ''}`
          .toLowerCase()
          .includes(query);
      return matchesCategory && matchesSearch;
    });
  }, [products, search, selectedCategory]);

  return (
    <DashboardShell
      title="Counter Billing"
      description="Select a category, increase product quantities requested by the customer, and click BUY NOW once to generate the bill."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <form
            onSubmit={handleSaveSyncTime}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white border border-[#E5E7EB] shadow-sm"
            title="Set how often the Public TV Display syncs (5–3600 seconds)"
          >
            <Clock className="h-3.5 w-3.5 text-[#6D3FE0] shrink-0" />
            <label
              htmlFor="counter-sync-seconds"
              className="text-xs font-semibold text-[#6B7280] whitespace-nowrap"
            >
              Sync Time
            </label>
            <input
              id="counter-sync-seconds"
              type="number"
              min={5}
              max={3600}
              step={1}
              value={syncSecondsInput}
              onChange={(e) => setSyncSecondsInput(e.target.value)}
              className="w-16 rounded-lg bg-[#F8F7FC] border border-[#E5E7EB] focus:border-[#6D3FE0] focus:bg-white focus:outline-none px-2 py-1 text-xs font-mono font-bold text-[#1E1B4B] text-center"
              aria-label="Sync time in seconds"
            />
            <span className="text-[11px] font-semibold text-[#6B7280]">sec</span>
            <button
              type="submit"
              disabled={savingSync}
              className="px-2.5 py-1 rounded-lg bg-[#6D3FE0] hover:bg-[#5B2BD6] text-white text-[11px] font-bold transition-colors disabled:opacity-60 cursor-pointer"
            >
              {savingSync ? '...' : 'Apply'}
            </button>
          </form>
          <form
            onSubmit={handleSaveSirenDuration}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white border border-[#E5E7EB] shadow-sm"
            title="Set how many seconds the siren price-break product spotlight stays on screen (2–120 seconds)"
          >
            <BellRing className="h-3.5 w-3.5 text-red-500 shrink-0" />
            <label
              htmlFor="counter-siren-seconds"
              className="text-xs font-semibold text-[#6B7280] whitespace-nowrap"
            >
              Siren Time
            </label>
            <input
              id="counter-siren-seconds"
              type="number"
              min={2}
              max={120}
              step={1}
              value={sirenSecondsInput}
              onChange={(e) => setSirenSecondsInput(e.target.value)}
              className="w-14 rounded-lg bg-[#F8F7FC] border border-[#E5E7EB] focus:border-[#6D3FE0] focus:bg-white focus:outline-none px-2 py-1 text-xs font-mono font-bold text-[#1E1B4B] text-center"
              aria-label="Siren alert duration in seconds"
            />
            <span className="text-[11px] font-semibold text-[#6B7280]">sec</span>
            <button
              type="submit"
              disabled={savingSirenTime}
              className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold transition-colors disabled:opacity-60 cursor-pointer"
            >
              {savingSirenTime ? '...' : 'Apply'}
            </button>
          </form>
          <button
            type="button"
            onClick={() => setResetModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-xs font-bold text-market-red shadow-sm cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            New Day Reset
          </button>
          <Link
            to="/tv"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-gray-50 border border-[#E5E7EB] text-xs font-semibold text-[#1E1B4B] shadow-sm"
          >
            <Tv className="h-3.5 w-3.5 text-[#6D3FE0]" />
            Public TV Display
          </Link>
          <button
            type="button"
            onClick={() => setQrModalOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#F3EEFF] hover:bg-[#E9DFFF] border border-[#6D3FE0]/25 text-xs font-bold text-[#5B2BD6] shadow-sm cursor-pointer"
          >
            <QrCode className="h-3.5 w-3.5 text-[#6D3FE0]" />
            Live TV QR
          </button>
          <button
            type="button"
            onClick={() => fetchCatalogue()}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-gray-50 border border-[#E5E7EB] text-xs font-semibold text-[#1E1B4B] shadow-sm cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#6D3FE0] ${loading ? 'animate-spin' : ''}`} />
            Refresh Market
          </button>
        </div>
      }
    >
      {/* Sticky Fixed Search & Category Filter */}
      <div className="sticky top-0 z-20 bg-[#F8F7FC]/95 backdrop-blur-sm py-3 -mx-1 px-1 border-b border-[#E5E7EB]/60 space-y-3 mb-5">
        <div className="relative">
          <Search className="h-4 w-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products, SKU, or category..."
            className="w-full rounded-xl bg-white border border-[#E5E7EB] focus:border-[#6D3FE0] focus:ring-2 focus:ring-[#6D3FE0]/15 focus:outline-none pl-10 pr-4 py-2.5 text-sm text-[#1E1B4B] placeholder:text-gray-400 shadow-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {categories.map((category) => {
            const count =
              category === 'All' ? products.length : (categoryCounts.get(category) ?? 0);
            return (
              <button
                key={category}
                type="button"
                onClick={() => setSelectedCategory(category)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap border transition-colors cursor-pointer ${
                  selectedCategory === category
                    ? 'bg-[#6D3FE0] text-white border-[#6D3FE0] shadow-sm'
                    : 'bg-white text-[#1E1B4B] border-[#E5E7EB] hover:border-[#6D3FE0]/40'
                }`}
              >
                {category} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Content States */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((skeleton) => (
            <div
              key={skeleton}
              className="h-72 rounded-2xl bg-white border border-[#E5E7EB] animate-pulse"
            />
          ))}
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-10 text-center shadow-sm">
          <p className="text-base font-bold text-[#1E1B4B]">No beverages found</p>
          <p className="text-sm text-[#6B7280] mt-1">
            Try clearing your search filter or check back once stock is active.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5">
          {filteredProducts.map((product) => (
            <ProductCard
              key={product._id}
              product={product}
              qty={quantities[product._id] || 0}
              onChangeQty={handleQtyChange}
            />
          ))}
        </div>
      )}

      {/* Sticky Counter BUY NOW Bar */}
      <div className="sticky bottom-3 z-30 mt-4">
        <div
          className={`rounded-2xl border-2 px-4 sm:px-6 py-4 shadow-xl backdrop-blur-md transition-all flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 ${
            selectedItems.length > 0
              ? 'bg-white/95 border-[#6D3FE0]/45'
              : 'bg-white/90 border-[#E5E7EB]'
          }`}
        >
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <Receipt className="h-4 w-4 text-[#6D3FE0] shrink-0" />
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#1E1B4B]">
                Counter Order Summary
              </span>
              {totalBottles > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-[#F3EEFF] text-[#6D3FE0] text-[11px] font-mono font-bold">
                  {totalBottles} {totalBottles === 1 ? 'Bottle' : 'Bottles'}
                </span>
              )}
            </div>

            {selectedItems.length === 0 ? (
              <p className="text-xs text-[#6B7280] mt-1">
                Tap <strong>+</strong> on any product card above to set the customer&apos;s quantities, choose Walk-in or Online Delivery + Payment Method, then click <strong>BUY NOW</strong>.
              </p>
            ) : (
              <div className="space-y-2.5 mt-2">
                <div className="flex flex-wrap items-center gap-2">
                  {selectedItems.map(({ product, quantity, lineTotal }) => (
                    <span
                      key={product._id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F8F7FC] border border-[#E5E7EB] text-xs font-semibold text-[#1E1B4B]"
                    >
                      <span>
                        {product.name} × <strong className="font-mono text-[#6D3FE0]">{quantity}</strong>
                      </span>
                      <span className="text-[11px] font-mono text-[#6B7280]">
                        ({formatINR(lineTotal)})
                      </span>
                    </span>
                  ))}
                </div>

                {/* Counter POS Mode (Walk-in / Online Delivery), Payment Method & Customer */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <div className="inline-flex rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] p-0.5">
                    {[
                      { key: 'walk_in', label: 'Walk-in', icon: Store },
                      { key: 'online_delivery', label: 'Online Delivery', icon: Truck },
                    ].map((m) => {
                      const Icon = m.icon;
                      return (
                        <button
                          key={m.key}
                          type="button"
                          onClick={() => setFulfillmentMode(m.key)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                            fulfillmentMode === m.key
                              ? 'bg-[#6D3FE0] text-white'
                              : 'text-[#6B7280]'
                          }`}
                        >
                          <Icon className="h-3 w-3" />
                          <span>{m.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="inline-flex rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] p-0.5">
                    {[
                      { key: 'counter_cash', label: 'Cash', icon: Banknote },
                      { key: 'upi', label: 'UPI', icon: Smartphone },
                      { key: 'card', label: 'Card', icon: CreditCard },
                    ].map((p) => {
                      const Icon = p.icon;
                      return (
                        <button
                          key={p.key}
                          type="button"
                          onClick={() => setPaymentMethod(p.key)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                            paymentMethod === p.key
                              ? 'bg-[#1E1B4B] text-white'
                              : 'text-[#6B7280]'
                          }`}
                        >
                          <Icon className="h-3 w-3" />
                          <span>{p.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder={
                      fulfillmentMode === 'online_delivery'
                        ? 'Delivery customer name'
                        : 'Customer name (optional)'
                    }
                    className="h-8 rounded-lg bg-[#FAFAFC] border border-[#E5E7EB] px-2.5 text-xs text-[#1E1B4B] w-40"
                  />
                  <input
                    type="text"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="Phone (optional)"
                    className="h-8 rounded-lg bg-[#FAFAFC] border border-[#E5E7EB] px-2.5 text-xs text-[#1E1B4B] w-32"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-4 shrink-0">
            {selectedItems.length > 0 && (
              <button
                type="button"
                disabled={submittingBill}
                onClick={() => setQuantities({})}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white hover:bg-red-50 border border-[#E5E7EB] hover:border-red-200 text-xs font-semibold text-[#6B7280] hover:text-red-600 cursor-pointer disabled:opacity-45"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear
              </button>
            )}

            <div className="text-right">
              <span className="block text-[10px] uppercase tracking-wider font-semibold text-[#6B7280]">
                Total Bill
              </span>
              <span className="text-2xl font-extrabold font-mono text-[#1E1B4B]">
                {formatINR(totalBillAmount)}
              </span>
            </div>

            <button
              type="button"
              disabled={selectedItems.length === 0 || submittingBill}
              onClick={handleBuyNow}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-[#6D3FE0] to-[#5B2BD6] hover:brightness-95 text-sm font-extrabold text-white shadow-lg shadow-[#5B2BD6]/25 transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Zap className="h-4 w-4" />
              {submittingBill ? 'Generating Bill...' : 'BUY NOW — Generate Bill'}
            </button>
          </div>
        </div>
      </div>

      {/* Instant Counter Bill Modal */}
      <OrderReceiptModal
        isOpen={Boolean(instantOrder)}
        order={instantOrder}
        onClose={() => setInstantOrder(null)}
        footerAction={
          <button
            type="button"
            onClick={() => {
              setInstantOrder(null);
              navigate('/customer/orders');
            }}
            className="px-4 py-2 rounded-xl bg-white hover:bg-gray-50 border border-[#E5E7EB] text-xs font-semibold text-[#1E1B4B] cursor-pointer"
          >
            View All Bills
          </button>
        }
      />

      <NewDayResetModal
        open={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        onResetComplete={async () => {
          setQuantities({});
          await fetchCatalogue({ silent: false });
        }}
      />

      <LiveTvQrModal isOpen={qrModalOpen} onClose={() => setQrModalOpen(false)} />
    </DashboardShell>
  );
}
