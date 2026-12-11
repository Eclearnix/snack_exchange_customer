import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  History,
  Lock,
  PackagePlus,
  RefreshCw,
  RotateCcw,
  Sliders,
  Trash2,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import DashboardShell from '../../layouts/DashboardShell';
import ProductImage from '../../components/products/ProductImage';
import ProductCardBackground from '../../components/products/ProductCardBackground';
import { useSocket } from '../../hooks/useSocket';
import { useToast } from '../../hooks/useToast';
import {
  getCounterProductInventory,
  getManageableInventory,
  stockInCounterProduct,
  updateCounterProductInventory,
} from '../../services/product.service';
import { formatINR } from '../../utils/currency';

const SERVING_ML = 250;
const TANK_LITRES = 16;

const isSodaTankProduct = (product) =>
  product?.inventoryMode === 'soda_tank' ||
  String(product?.category || '').trim().toLowerCase() === 'planet sodas';

const getInvServingMl = (inv) =>
  Math.max(50, Math.round(Number(inv?.servingSizeMl || SERVING_ML)));

const getInvTankLitres = (inv) => {
  const n = Number(inv?.tankCapacityLitres);
  return Number.isFinite(n) && n >= 0.25 ? n : TANK_LITRES;
};

const getFullTankServings = (tankLitres, servingMl = SERVING_ML) =>
  Math.max(1, Math.round((Number(tankLitres) * 1000) / Number(servingMl)));

const litresToServings = (litres, servingMl = SERVING_ML) => {
  const n = Number(litres);
  if (!Number.isFinite(n) || n < 0) return -1;
  const totalMl = n * 1000;
  const servings = Math.round(totalMl / servingMl);
  return Math.abs(servings * servingMl - totalMl) < 0.01 ? servings : -1;
};

const formatVolume = (servings, servingMl = SERVING_ML) => {
  const count = Math.max(0, Number(servings) || 0);
  if (count === 0) return '0 L';
  const totalMl = count * servingMl;
  if (totalMl < 1000) return `${totalMl} ml`;
  const l = totalMl / 1000;
  return `${Number(l.toFixed(2))} L`;
};

const ACTION_COPY = {
  damaged: {
    title: 'Record Wasted Soda',
    label: 'Wasted Soda (Litres)',
    placeholder: 'e.g. 0.5',
    defaultReason: 'Spilled or wasted at counter',
    confirmLabel: 'Save Wasted',
  },
  expired: {
    title: 'Record Spoiled Soda',
    label: 'Spoiled Soda (Litres)',
    placeholder: 'e.g. 1',
    defaultReason: 'Expired or spoiled batch',
    confirmLabel: 'Save Spoiled',
  },
  adjust: {
    title: 'Fix Current Tank Amount',
    label: 'Exact Soda in Tank (Litres)',
    placeholder: 'e.g. 12',
    defaultReason: 'Manual tank reading correction',
    confirmLabel: 'Save Amount',
  },
  threshold: {
    title: 'Set Low Soda Alert',
    label: 'Alert Threshold (Litres)',
    placeholder: 'e.g. 2.5',
    defaultReason: 'Updated low soda alert threshold',
    confirmLabel: 'Save Alert',
  },
  capacity: {
    title: 'Increase / Set Tank Capacity',
    label: 'Full Tank Capacity (Litres)',
    placeholder: 'e.g. 20',
    defaultReason: 'Updated soda tank capacity',
    confirmLabel: 'Save Tank Size',
  },
};

export default function CounterStockPage() {
  const { socket, connected, allowCounterProductManipulation } = useSocket();
  const { showError, showSuccess } = useToast();

  const [items, setItems] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [refillLitres, setRefillLitres] = useState({});
  const [stockInType, setStockInType] = useState({});
  const [stockInReason, setStockInReason] = useState({});

  const [actionModal, setActionModal] = useState(null);
  const [modalLitres, setModalLitres] = useState('');
  const [modalReason, setModalReason] = useState('');

  const [historyTarget, setHistoryTarget] = useState(null);
  const [historyItems, setHistoryItems] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const loadInventory = useCallback(
    async ({ silent = false } = {}) => {
      if (!allowCounterProductManipulation) {
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      try {
        const res = await getManageableInventory();
        setItems((res.data?.items || []).filter((inv) => inv.productId));
      } catch (err) {
        if (!silent) {
          showError(err.message, 'Failed to Load Soda Stock');
        }
      } finally {
        setLoading(false);
      }
    },
    [allowCounterProductManipulation, showError]
  );

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  useEffect(() => {
    if (!socket || !allowCounterProductManipulation) return undefined;
    const handleSync = () => loadInventory({ silent: true });
    socket.on('inventoryUpdated', handleSync);
    socket.on('newOrder', handleSync);
    socket.on('orderStatusUpdated', handleSync);
    socket.on('shopDataReset', handleSync);
    return () => {
      socket.off('inventoryUpdated', handleSync);
      socket.off('newOrder', handleSync);
      socket.off('orderStatusUpdated', handleSync);
      socket.off('shopDataReset', handleSync);
    };
  }, [socket, allowCounterProductManipulation, loadInventory]);

  useEffect(() => {
    if (connected || !allowCounterProductManipulation) return undefined;
    const timer = setInterval(() => {
      loadInventory({ silent: true });
    }, 4000);
    return () => clearInterval(timer);
  }, [connected, allowCounterProductManipulation, loadInventory]);

  const summary = useMemo(() => {
    let availableMl = 0;
    let reservedMl = 0;
    let soldMl = 0;
    let lowCount = 0;

    for (const inv of items) {
      const ml = getInvServingMl(inv);
      availableMl += (inv.availableStock || 0) * ml;
      reservedMl += (inv.reservedStock || 0) * ml;
      soldMl += (inv.soldStock || 0) * ml;
      if ((inv.availableStock || 0) <= (inv.lowStockThreshold ?? 10)) {
        lowCount += 1;
      }
    }

    const fmtMl = (totalMl) => {
      if (totalMl <= 0) return '0 L';
      if (totalMl < 1000) return `${totalMl} ml`;
      return `${Number((totalMl / 1000).toFixed(2))} L`;
    };

    return {
      availableLabel: fmtMl(availableMl),
      reservedLabel: fmtMl(reservedMl),
      soldLabel: fmtMl(soldMl),
      lowCount,
    };
  }, [items]);

  const categories = useMemo(() => {
    const unique = Array.from(
      new Set(items.map((inv) => inv.productId?.category).filter(Boolean))
    );
    const sorted = unique.sort((a, b) => {
      const aSoda = a.trim().toLowerCase() === 'planet sodas';
      const bSoda = b.trim().toLowerCase() === 'planet sodas';
      if (aSoda && !bSoda) return -1;
      if (!aSoda && bSoda) return 1;
      return a.localeCompare(b);
    });
    return ['All', ...sorted];
  }, [items]);

  const filteredItems = useMemo(() => {
    if (selectedCategory === 'All') return items;
    return items.filter(
      (inv) =>
        String(inv.productId?.category || '').toLowerCase() === selectedCategory.toLowerCase() ||
        (selectedCategory.toLowerCase() === 'mrp items' &&
          String(inv.productId?.parentCategory || '').toLowerCase() === 'mrp items')
    );
  }, [items, selectedCategory]);

  const submitRefill = async (productId, productName, qtyAmount, typeOverride) => {
    const invItem = items.find((i) => i.productId?._id === productId);
    const isSodaTank = isSodaTankProduct(invItem?.productId);

    if (isSodaTank) {
      const servingMl = getInvServingMl(invItem);
      const tankLitres = getInvTankLitres(invItem);
      const fullServings = getFullTankServings(tankLitres, servingMl);
      const currentAvailable = invItem?.availableStock || 0;
      const remainingServings = Math.max(0, fullServings - currentAvailable);

      if (!Number.isInteger(qtyAmount) || qtyAmount < 1) {
        showError(
          `Please enter Litres in steps of ${servingMl / 1000} L (${servingMl} ml).`,
          'Invalid Volume'
        );
        return;
      }

      if (invItem && qtyAmount > remainingServings) {
        showError(
          remainingServings === 0
            ? `${productName} tank is already full (${tankLitres} L limit). Increase Tank Size first to add more soda.`
            : `Cannot add ${formatVolume(qtyAmount, servingMl)}. Tank limit is ${tankLitres} L (only ${formatVolume(remainingServings, servingMl)} space left). Increase Tank Size first to exceed ${tankLitres} L.`,
          'Tank Limit Reached'
        );
        return;
      }
    } else if (!Number.isInteger(qtyAmount) || qtyAmount < 1) {
      showError('Please enter a whole positive unit count (e.g. 10).', 'Invalid Quantity');
      return;
    }

    setSubmitting(true);
    try {
      await stockInCounterProduct({
        productId,
        quantity: qtyAmount,
        type: typeOverride || stockInType[productId] || 'STOCK_IN',
        reason:
          stockInReason[productId]?.trim() ||
          (isSodaTank ? 'Counter soda tank refill' : 'Counter unit stock refill'),
      });
      showSuccess(
        isSodaTank
          ? `Added ${formatVolume(qtyAmount, getInvServingMl(invItem))} to ${productName}.`
          : `Added ${qtyAmount} pcs to ${productName}.`
      );
      setRefillLitres((prev) => ({ ...prev, [productId]: '' }));
      setStockInReason((prev) => ({ ...prev, [productId]: '' }));
      await loadInventory({ silent: true });
    } catch (err) {
      showError(err.message, 'Refill Failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenAction = (inv, mode) => {
    const isSodaTank = isSodaTankProduct(inv.productId);
    const servingMl = getInvServingMl(inv);
    const tankLitres = getInvTankLitres(inv);
    setActionModal({ inv, mode, isSodaTank });
    if (!isSodaTank) {
      if (mode === 'adjust') setModalLitres(String(inv.availableStock || 0));
      else if (mode === 'threshold') setModalLitres(String(inv.lowStockThreshold ?? 5));
      else setModalLitres('1');
      setModalReason('');
      return;
    }
    if (mode === 'adjust') {
      setModalLitres(String(Number(((inv.availableStock * servingMl) / 1000).toFixed(2))));
    } else if (mode === 'threshold') {
      setModalLitres(String(Number(((inv.lowStockThreshold * servingMl) / 1000).toFixed(2))));
    } else if (mode === 'capacity') {
      setModalLitres(String(tankLitres));
    } else {
      setModalLitres(String(Number((servingMl / 1000).toFixed(2))));
    }
    setModalReason('');
  };

  const handleSubmitAction = async (e) => {
    e.preventDefault();
    if (!actionModal) return;

    const { inv, mode, isSodaTank = true } = actionModal;
    const servingMl = getInvServingMl(inv);
    const tankLitres = getInvTankLitres(inv);
    const fullServings = getFullTankServings(tankLitres, servingMl);
    const qty = isSodaTank ? litresToServings(modalLitres, servingMl) : Math.round(Number(modalLitres));
    const pid = inv.productId._id;

    if (
      !Number.isInteger(qty) ||
      ((mode === 'damaged' || mode === 'expired' || mode === 'capacity') && qty < 1) ||
      qty < 0
    ) {
      showError(
        isSodaTank
          ? `Please enter Litres in ${servingMl / 1000} L (${servingMl} ml) steps.`
          : 'Please enter a valid whole unit count.',
        'Invalid Quantity'
      );
      return;
    }

    if (isSodaTank && mode === 'adjust' && qty > fullServings) {
      showError(
        `Cannot set tank above ${tankLitres} L limit. Increase Tank Size first.`,
        'Tank Limit Exceeded'
      );
      return;
    }

    if (isSodaTank && mode === 'capacity' && qty < (inv.availableStock || 0)) {
      showError(
        `Tank size cannot be less than soda currently in tank (${formatVolume(inv.availableStock, servingMl)}).`,
        'Invalid Tank Size'
      );
      return;
    }

    const copy = ACTION_COPY[mode];
    const payload = {
      action: mode,
      reason: modalReason.trim() || copy.defaultReason,
      ...(mode === 'adjust'
        ? { availableStock: qty }
        : mode === 'threshold'
          ? { lowStockThreshold: qty }
          : mode === 'capacity'
            ? { tankCapacityLitres: Number(modalLitres), servingSizeMl: servingMl }
            : { quantity: qty }),
    };

    setSubmitting(true);
    try {
      await updateCounterProductInventory(pid, payload);
      showSuccess(`${inv.productId.name} updated.`);
      setActionModal(null);
      await loadInventory({ silent: true });
    } catch (err) {
      showError(err.message, 'Update Failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetZero = async (inv) => {
    setSubmitting(true);
    try {
      await updateCounterProductInventory(inv.productId._id, {
        action: 'adjust',
        availableStock: 0,
        reason: 'Reset tank reading to 0 L at counter',
      });
      showSuccess(`${inv.productId.name} tank reset to 0 L.`);
      await loadInventory({ silent: true });
    } catch (err) {
      showError(err.message, 'Reset Failed');
    } finally {
      setSubmitting(false);
    }
  };

  const openHistory = async (inv) => {
    const pid = inv.productId._id;
    setHistoryTarget(inv.productId);
    setHistoryLoading(true);
    setHistoryItems([]);
    try {
      const res = await getCounterProductInventory(pid);
      setHistoryItems([...(res.data?.inventory?.history || [])].reverse());
    } catch (err) {
      showError(err.message, 'Failed to Load History');
    } finally {
      setHistoryLoading(false);
    }
  };

  if (!allowCounterProductManipulation) {
    return (
      <DashboardShell
        title="Soda Stock"
        description="Shop Owner controls access to refill soda tanks."
      >
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-10 text-center max-w-lg mx-auto shadow-sm">
          <div className="h-12 w-12 rounded-2xl bg-[#F3EEFF] text-[#6D3FE0] flex items-center justify-center mx-auto mb-3">
            <Lock className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-extrabold text-[#1E1B4B]">Soda Stock Access Is OFF</h2>
          <p className="text-xs text-[#6B7280] mt-1.5 leading-relaxed">
            Ask the Main Shop Owner to enable <strong>Counter Drinks: ON</strong> so you can
            refill soda tanks and manage drinks here.
          </p>
          <Link
            to="/customer/dashboard"
            className="mt-5 inline-flex items-center justify-center px-4 py-2 rounded-xl bg-[#6D3FE0] hover:bg-[#5B2BD6] text-white text-xs font-bold"
          >
            Back to Counter Billing
          </Link>
        </div>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell
      title="Soda Stock & Refill"
      description="Refill soda tanks (Litres), record wasted/spoiled amounts, or adjust tank readings."
      actions={
        <button
          type="button"
          onClick={() => loadInventory({ silent: true })}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E5E7EB] hover:border-[#6D3FE0] text-xs font-bold text-[#1E1B4B] cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5 text-[#6D3FE0]" />
          <span>Refresh Stock</span>
        </button>
      }
    >
      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-4 shadow-sm">
          <p className="text-xs font-semibold text-[#6B7280]">Total Soda Left</p>
          <p className="text-2xl font-extrabold font-mono text-[#1E1B4B] mt-1">
            {summary.availableLabel}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-4 shadow-sm">
          <p className="text-xs font-semibold text-[#6B7280]">Held</p>
          <p className="text-2xl font-extrabold font-mono text-amber-600 mt-1">
            {summary.reservedLabel}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-4 shadow-sm">
          <p className="text-xs font-semibold text-[#6B7280]">Served</p>
          <p className="text-2xl font-extrabold font-mono text-[#22C55E] mt-1">
            {summary.soldLabel}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-4 shadow-sm">
          <p className="text-xs font-semibold text-[#6B7280]">Low Warnings</p>
          <p className="text-2xl font-extrabold font-mono text-[#EF4444] mt-1">
            {summary.lowCount}
          </p>
        </div>
      </div>

      {/* Category Filter Tabs */}
      {categories.length > 1 && (
        <div className="mb-5 flex flex-wrap items-center gap-2">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                selectedCategory === cat
                  ? 'bg-[#6D3FE0] text-white border-[#6D3FE0]'
                  : 'bg-white text-[#1E1B4B] border-[#E5E7EB]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {[1, 2].map((i) => (
            <div key={i} className="h-64 rounded-2xl bg-white border border-[#E5E7EB] animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {filteredItems.map((inv) => {
            const product = inv.productId;
            const pid = product._id;
            const isSodaTank = isSodaTankProduct(product);
            const servingMl = getInvServingMl(inv);
            const tankLitres = getInvTankLitres(inv);
            const fullTankServings = getFullTankServings(tankLitres, servingMl);
            const available = inv.availableStock || 0;
            const threshold = inv.lowStockThreshold ?? 10;
            const isOut = available === 0;
            const isLow = available <= threshold;
            const fillRatio = Math.min(100, Math.round((available / fullTankServings) * 100));
            const topUpServings = Math.max(0, fullTankServings - available);
            const oneLitreServings = litresToServings(1, servingMl);
            const fourLitreServings = litresToServings(4, servingMl);

            return (
              <div
                key={inv._id || pid}
                className={`relative overflow-hidden rounded-2xl bg-white border p-5 shadow-sm flex flex-col gap-4 ${
                  isOut ? 'border-red-300' : isLow ? 'border-amber-300' : 'border-[#E5E7EB]'
                }`}
              >
                <ProductCardBackground src={product.image} alt={product.name} />

                {/* Header */}
                <div className="relative z-10 flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <ProductImage src={product.image} alt={product.name} className="h-12 w-12" />
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-extrabold text-[#1E1B4B]">{product.name}</h3>
                        <span className="text-xs font-mono font-bold text-[#6D3FE0]">
                          {formatINR(product.currentPrice)}
                          {isSodaTank ? ` / ${servingMl} ml` : ''}
                        </span>
                      </div>
                      <p className="text-xs text-[#6B7280]">
                        {product.category} • Low Warning:{' '}
                        <strong className="font-mono text-[#1E1B4B]">
                          {isSodaTank ? formatVolume(threshold, servingMl) : `${threshold} pcs`}
                        </strong>
                      </p>
                    </div>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border ${
                      isOut
                        ? 'bg-red-50 text-[#EF4444] border-red-200'
                        : isLow
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    }`}
                  >
                    {isLow && <AlertTriangle className="h-3 w-3" />}
                    <span>
                      {isSodaTank
                        ? isOut
                          ? 'Tank Empty!'
                          : isLow
                            ? `Running Low (${formatVolume(available, servingMl)})`
                            : `${formatVolume(available, servingMl)} Left`
                        : isOut
                          ? 'Out of Stock!'
                          : isLow
                            ? `Low Stock (${available} pcs)`
                            : `${available} pcs Left`}
                    </span>
                  </span>
                </div>

                {/* 5-Column Stats */}
                <div className="relative z-10 grid grid-cols-5 gap-2 text-center rounded-xl bg-white/90 border border-[#E5E7EB] p-3">
                  <div>
                    <span className="block text-[10px] font-bold uppercase text-[#6B7280]">
                      {isSodaTank ? 'In Tank' : 'In Stock'}
                    </span>
                    <span className="text-sm font-extrabold font-mono text-[#1E1B4B]">
                      {isSodaTank ? formatVolume(available, servingMl) : `${available} pcs`}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] font-bold uppercase text-[#6B7280]">
                      {isSodaTank ? 'Served' : 'Sold'}
                    </span>
                    <span className="text-sm font-extrabold font-mono text-[#22C55E]">
                      {isSodaTank ? formatVolume(inv.soldStock, servingMl) : `${inv.soldStock} pcs`}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] font-bold uppercase text-[#6B7280]">
                      Held
                    </span>
                    <span className="text-sm font-extrabold font-mono text-amber-600">
                      {isSodaTank
                        ? formatVolume(inv.reservedStock, servingMl)
                        : `${inv.reservedStock} pcs`}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] font-bold uppercase text-[#6B7280]">
                      {isSodaTank ? 'Wasted' : 'Damaged'}
                    </span>
                    <span className="text-sm font-extrabold font-mono text-[#EF4444]">
                      {isSodaTank
                        ? formatVolume(inv.damagedStock, servingMl)
                        : `${inv.damagedStock} pcs`}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] font-bold uppercase text-[#6B7280]">
                      {isSodaTank ? 'Spoiled' : 'Expired'}
                    </span>
                    <span className="text-sm font-extrabold font-mono text-[#EF4444]">
                      {isSodaTank
                        ? formatVolume(inv.expiredStock, servingMl)
                        : `${inv.expiredStock} pcs`}
                    </span>
                  </div>
                </div>

                {/* Tank Level (planet Sodas only) vs Standard Unit Stock */}
                {isSodaTank ? (
                  <>
                    <div className="relative z-10">
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-semibold text-[#6B7280] flex items-center gap-1">
                          <Boxes className="h-3.5 w-3.5 text-[#6D3FE0]" />
                          <span>Tank Level</span>
                        </span>
                        <span className="font-mono font-bold text-[#1E1B4B]">
                          {formatVolume(available, servingMl)} / {tankLitres} L ({available} × {servingMl} ml left)
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-gray-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            isOut ? 'bg-[#EF4444]' : isLow ? 'bg-amber-500' : 'bg-[#6D3FE0]'
                          }`}
                          style={{ width: `${fillRatio}%` }}
                        />
                      </div>
                    </div>

                    {/* Refill Soda (Litres) */}
                    <div className="relative z-10 rounded-xl bg-white/95 border border-[#E5E7EB] p-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#1E1B4B] flex items-center gap-1.5">
                          <PackagePlus className="h-3.5 w-3.5 text-[#6D3FE0]" />
                          <span>Refill Soda (Litres)</span>
                        </span>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {Number.isInteger(oneLitreServings) && oneLitreServings > 0 && (
                            <button
                              type="button"
                              disabled={submitting || oneLitreServings > topUpServings}
                              title={
                                oneLitreServings > topUpServings
                                  ? `Exceeds ${tankLitres} L tank limit — increase Tank Size first`
                                  : 'Add 1 L'
                              }
                              onClick={() => submitRefill(pid, product.name, oneLitreServings)}
                              className="px-2 py-0.5 rounded-md bg-[#FAFAFC] border border-[#E5E7EB] hover:border-[#6D3FE0] text-[11px] font-mono font-bold text-[#1E1B4B] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                            >
                              +1 L
                            </button>
                          )}
                          {Number.isInteger(fourLitreServings) && fourLitreServings > 0 && (
                            <button
                              type="button"
                              disabled={submitting || fourLitreServings > topUpServings}
                              title={
                                fourLitreServings > topUpServings
                                  ? `Exceeds ${tankLitres} L tank limit — increase Tank Size first`
                                  : 'Add 4 L'
                              }
                              onClick={() => submitRefill(pid, product.name, fourLitreServings)}
                              className="px-2 py-0.5 rounded-md bg-[#FAFAFC] border border-[#E5E7EB] hover:border-[#6D3FE0] text-[11px] font-mono font-bold text-[#1E1B4B] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                            >
                              +4 L
                            </button>
                          )}
                          {topUpServings > 0 ? (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() =>
                                submitRefill(pid, product.name, topUpServings, 'STOCK_IN')
                              }
                              className="px-2 py-0.5 rounded-md bg-[#F3EEFF] border border-[#6D3FE0]/25 hover:bg-[#6D3FE0] text-[11px] font-bold text-[#6D3FE0] hover:text-white cursor-pointer disabled:opacity-50"
                            >
                              Fill to {tankLitres} L (+{formatVolume(topUpServings, servingMl)})
                            </button>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-700">
                              Full ({tankLitres} L limit)
                            </span>
                          )}
                          <button
                            type="button"
                            disabled={submitting || available === 0}
                            onClick={() => handleResetZero(inv)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-50 border border-red-200 hover:bg-red-100 text-[11px] font-bold text-[#EF4444] cursor-pointer disabled:opacity-50"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Reset 0 L</span>
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="number"
                          min={servingMl / 1000}
                          max={topUpServings > 0 ? Number(((topUpServings * servingMl) / 1000).toFixed(2)) : undefined}
                          step={servingMl / 1000}
                          value={refillLitres[pid] ?? ''}
                          onChange={(e) =>
                            setRefillLitres((prev) => ({ ...prev, [pid]: e.target.value }))
                          }
                          placeholder="Litres (e.g. 1)"
                          className="w-full sm:w-28 h-9 rounded-lg bg-[#FAFAFC] border border-[#E5E7EB] px-2.5 text-xs font-mono focus:outline-none focus:border-[#6D3FE0]"
                        />
                        <select
                          value={stockInType[pid] || 'STOCK_IN'}
                          onChange={(e) =>
                            setStockInType((prev) => ({ ...prev, [pid]: e.target.value }))
                          }
                          className="h-9 rounded-lg bg-[#FAFAFC] border border-[#E5E7EB] px-2.5 text-xs font-semibold text-[#1E1B4B] focus:outline-none focus:border-[#6D3FE0]"
                        >
                          <option value="STOCK_IN">Refill Soda</option>
                          <option value="INITIAL_STOCK">New Tank</option>
                        </select>
                        <input
                          type="text"
                          value={stockInReason[pid] ?? ''}
                          onChange={(e) =>
                            setStockInReason((prev) => ({ ...prev, [pid]: e.target.value }))
                          }
                          placeholder="Short note (optional)..."
                          className="flex-1 h-9 rounded-lg bg-[#FAFAFC] border border-[#E5E7EB] px-2.5 text-xs focus:outline-none focus:border-[#6D3FE0]"
                        />
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() =>
                            submitRefill(pid, product.name, litresToServings(refillLitres[pid], servingMl))
                          }
                          className="h-9 px-4 rounded-lg bg-[#6D3FE0] hover:bg-[#5B2BD6] text-white text-xs font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          + Add Soda
                        </button>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="relative z-10 rounded-xl bg-white/95 border border-[#E5E7EB] p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#1E1B4B] flex items-center gap-1.5">
                        <PackagePlus className="h-3.5 w-3.5 text-[#6D3FE0]" />
                        <span>Add Unit Stock ({available} pcs available)</span>
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => submitRefill(pid, product.name, 5, 'STOCK_IN')}
                          className="px-2 py-0.5 rounded-md bg-[#FAFAFC] border border-[#E5E7EB] hover:border-[#6D3FE0] text-[11px] font-mono font-bold text-[#1E1B4B] cursor-pointer"
                        >
                          +5 pcs
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => submitRefill(pid, product.name, 10, 'STOCK_IN')}
                          className="px-2 py-0.5 rounded-md bg-[#FAFAFC] border border-[#E5E7EB] hover:border-[#6D3FE0] text-[11px] font-mono font-bold text-[#1E1B4B] cursor-pointer"
                        >
                          +10 pcs
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="number"
                        min={1}
                        step={1}
                        value={refillLitres[pid] ?? ''}
                        onChange={(e) =>
                          setRefillLitres((prev) => ({ ...prev, [pid]: e.target.value }))
                        }
                        placeholder="Units (e.g. 20)"
                        className="w-full sm:w-28 h-9 rounded-lg bg-[#FAFAFC] border border-[#E5E7EB] px-2.5 text-xs font-mono focus:outline-none focus:border-[#6D3FE0]"
                      />
                      <input
                        type="text"
                        value={stockInReason[pid] ?? ''}
                        onChange={(e) =>
                          setStockInReason((prev) => ({ ...prev, [pid]: e.target.value }))
                        }
                        placeholder="Short note (optional)..."
                        className="flex-1 h-9 rounded-lg bg-[#FAFAFC] border border-[#E5E7EB] px-2.5 text-xs focus:outline-none focus:border-[#6D3FE0]"
                      />
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() =>
                          submitRefill(pid, product.name, Math.round(Number(refillLitres[pid] || 0)), 'STOCK_IN')
                        }
                        className="h-9 px-4 rounded-lg bg-[#6D3FE0] hover:bg-[#5B2BD6] text-white text-xs font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        Add Units
                      </button>
                    </div>
                  </div>
                )}

                {/* Bottom Actions */}
                <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenAction(inv, 'damaged')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 border border-red-200 hover:bg-red-100 text-xs font-semibold text-[#EF4444] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{isSodaTank ? 'Wasted' : 'Damaged'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenAction(inv, 'expired')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 border border-red-200 hover:bg-red-100 text-xs font-semibold text-[#EF4444] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{isSodaTank ? 'Spoiled' : 'Expired'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenAction(inv, 'adjust')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F3EEFF] border border-[#6D3FE0]/25 hover:bg-[#6D3FE0] text-xs font-semibold text-[#6D3FE0] hover:text-white cursor-pointer"
                    >
                      <Sliders className="h-3.5 w-3.5" />
                      <span>{isSodaTank ? 'Fix Amount' : 'Fix Stock'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenAction(inv, 'threshold')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#E5E7EB] hover:border-[#6D3FE0] text-xs font-semibold text-[#1E1B4B] cursor-pointer"
                    >
                      <Sliders className="h-3.5 w-3.5" />
                      <span>
                        Low Alert ({isSodaTank ? formatVolume(threshold, servingMl) : `${threshold} pcs`})
                      </span>
                    </button>
                    {isSodaTank && (
                      <button
                        type="button"
                        onClick={() => handleOpenAction(inv, 'capacity')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#E5E7EB] hover:border-[#6D3FE0] text-xs font-semibold text-[#1E1B4B] cursor-pointer"
                      >
                        <Boxes className="h-3.5 w-3.5 text-[#6D3FE0]" />
                        <span>Tank Size ({tankLitres} L)</span>
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => openHistory(inv)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F3EEFF] border border-[#6D3FE0]/25 hover:bg-[#6D3FE0] text-xs font-bold text-[#6D3FE0] hover:text-white cursor-pointer"
                  >
                    <History className="h-3.5 w-3.5" />
                    <span>{isSodaTank ? 'Soda History' : 'Stock History'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Action Modal (Wasted / Spoiled / Fix Amount / Low Alert) */}
      {actionModal && (
        <div className="fixed inset-0 z-50 bg-[#1E1B4B]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E5E7EB] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E7EB] bg-[#FAFAFC]">
              <div>
                <h3 className="text-sm font-extrabold text-[#1E1B4B]">
                  {ACTION_COPY[actionModal.mode].title}
                </h3>
                <p className="text-xs text-[#6B7280]">{actionModal.inv.productId.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="p-1.5 rounded-lg text-[#6B7280] hover:bg-gray-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitAction} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">
                  {actionModal.isSodaTank
                    ? ACTION_COPY[actionModal.mode].label
                    : actionModal.mode === 'damaged' || actionModal.mode === 'expired'
                      ? 'Units to Remove (pcs)'
                      : actionModal.mode === 'adjust'
                        ? 'Exact Units in Stock (pcs)'
                        : 'Low Stock Alert Threshold (pcs)'}
                </label>
                <input
                  type="number"
                  min={
                    !actionModal.isSodaTank
                      ? actionModal.mode === 'damaged' || actionModal.mode === 'expired'
                        ? 1
                        : 0
                      : actionModal.mode === 'capacity'
                        ? Math.max(
                            getInvServingMl(actionModal.inv) / 1000,
                            Number(
                              (
                                ((actionModal.inv.availableStock || 0) *
                                  getInvServingMl(actionModal.inv)) /
                                1000
                              ).toFixed(2)
                            )
                          )
                        : 0
                  }
                  max={
                    !actionModal.isSodaTank
                      ? undefined
                      : actionModal.mode === 'adjust'
                        ? getInvTankLitres(actionModal.inv)
                        : undefined
                  }
                  step={actionModal.isSodaTank ? getInvServingMl(actionModal.inv) / 1000 : 1}
                  required
                  value={modalLitres}
                  onChange={(e) => setModalLitres(e.target.value)}
                  placeholder={actionModal.isSodaTank ? ACTION_COPY[actionModal.mode].placeholder : 'e.g. 10'}
                  className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3.5 py-2 text-sm font-mono focus:outline-none focus:border-[#6D3FE0]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">
                  Short Note (optional)
                </label>
                <input
                  type="text"
                  value={modalReason}
                  onChange={(e) => setModalReason(e.target.value)}
                  placeholder={ACTION_COPY[actionModal.mode].defaultReason}
                  className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3.5 py-2 text-sm focus:outline-none focus:border-[#6D3FE0]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E5E7EB]">
                <button
                  type="button"
                  onClick={() => setActionModal(null)}
                  className="px-4 py-2 rounded-xl border border-[#E5E7EB] text-xs font-semibold text-[#6B7280] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl bg-[#6D3FE0] hover:bg-[#5B2BD6] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {submitting ? 'Saving...' : ACTION_COPY[actionModal.mode].confirmLabel}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Soda History Modal */}
      {historyTarget && (
        <div className="fixed inset-0 z-50 bg-[#1E1B4B]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-[#E5E7EB] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E7EB] bg-[#FAFAFC]">
              <div>
                <h3 className="text-sm font-extrabold text-[#1E1B4B]">
                  Soda History — {historyTarget.name}
                </h3>
                <p className="text-xs text-[#6B7280]">Latest refills and tank updates</p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryTarget(null)}
                className="p-1.5 rounded-lg text-[#6B7280] hover:bg-gray-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 max-h-[65vh] overflow-y-auto space-y-2.5">
              {historyLoading ? (
                <p className="text-xs text-[#6B7280]">Loading history...</p>
              ) : historyItems.length === 0 ? (
                <p className="text-xs text-[#6B7280]">No stock movements recorded yet.</p>
              ) : (
                historyItems.slice(0, 25).map((entry, idx) => (
                  <div
                    key={entry._id || idx}
                    className="rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3.5 py-2.5 flex items-center justify-between text-xs gap-3"
                  >
                    <div>
                      <p className="font-bold text-[#1E1B4B]">
                        {entry.type} ({entry.quantityChange >= 0 ? '+' : '-'}
                        {formatVolume(Math.abs(entry.quantityChange || 0))})
                      </p>
                      <p className="text-[#6B7280]">{entry.reason || 'Tank adjustment'}</p>
                    </div>
                    <span className="font-mono font-bold text-[#6D3FE0] shrink-0">
                      {formatVolume(entry.newAvailable)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
