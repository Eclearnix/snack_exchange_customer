import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Boxes,
  ChevronRight,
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
  getPosIngredientsOverview,
  stockInCounterProduct,
  updateCounterProductInventory,
} from '../../services/product.service';
import { formatINR } from '../../utils/currency';
import {
  getMrpSubcategory,
  isNonVegProduct,
  isSodaAddonOrReorderVariant,
  MRP_SUBCATEGORIES,
} from '../../utils/diet';
import { getPageCache, setPageCache } from '../../utils/pageCache';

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
  const cachedStock = useMemo(() => getPageCache('counter_stock'), []);
  const { socket, connected, allowCounterProductManipulation } = useSocket();
  const { showError, showSuccess } = useToast();

  const [items, setItems] = useState(() => cachedStock?.items ?? []);
  const [recipeByProductId, setRecipeByProductId] = useState(
    () => new Map(cachedStock?.recipeEntries ?? [])
  );

  const isDateExpired = (expiryDate) => {
    if (!expiryDate) return false;
    const d = new Date(expiryDate);
    if (Number.isNaN(d.getTime())) return false;
    const endOfDay = new Date(d);
    endOfDay.setUTCHours(23, 59, 59, 999);
    return Date.now() > endOfDay.getTime();
  };

  const handleSaveProductExpiry = async (pid, nextDate) => {
    setSubmitting(true);
    try {
      await updateCounterProductInventory(pid, {
        expiryDate: nextDate || null,
        reason: nextDate ? 'Updated product expiry date' : 'Cleared product expiry date',
      });
      showSuccess(nextDate ? 'Product expiry date saved.' : 'Expiry date cleared.');
      await loadInventory({ silent: true });
    } catch (err) {
      showError(err.message, 'Expiry Update Failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemoveExpiredProduct = async (inv) => {
    const pid = inv.productId?._id;
    const curAvail = Math.max(0, Number(inv.availableStock || 0));
    setSubmitting(true);
    try {
      if (curAvail > 0) {
        await updateCounterProductInventory(pid, {
          action: 'expired',
          quantity: curAvail,
          expiryDate: null,
          reason: 'Expired stock removed from inventory',
        });
      } else {
        await updateCounterProductInventory(pid, {
          expiryDate: null,
          reason: 'Cleared expired product status',
        });
      }
      showSuccess(`Removed expired stock for ${inv.productId?.name || 'product'}.`);
      await loadInventory({ silent: true });
    } catch (err) {
      showError(err.message, 'Remove Expired Failed');
    } finally {
      setSubmitting(false);
    }
  };
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [mobileStep, setMobileStep] = useState('categories'); // 'categories' | 'products'
  const [mobileDietFilter, setMobileDietFilter] = useState('all'); // 'all' | 'veg' | 'non_veg'
  const [mrpSubcategory, setMrpSubcategory] = useState('all'); // 'all' | 'water_bottles' | 'sodas' | 'kulfi'
  const [refillCost, setRefillCost] = useState({});
  const [loading, setLoading] = useState(() => !cachedStock);
  const [refreshing, setRefreshing] = useState(false);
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
        const [res, ingRes] = await Promise.all([
          getManageableInventory(),
          getPosIngredientsOverview().catch(() => null),
        ]);
        const nextItems = (res.data?.items || []).filter((inv) => inv.productId);
        setItems(nextItems);
        let recipeEntries = cachedStock?.recipeEntries ?? [];
        if (ingRes?.data?.products) {
          recipeEntries = ingRes.data.products.map((p) => [String(p._id || p.productId), p]);
          setRecipeByProductId(new Map(recipeEntries));
        }
        setPageCache('counter_stock', { items: nextItems, recipeEntries });
      } catch (err) {
        if (!silent) {
          showError(err.message, 'Failed to Load Product Stock');
        }
      } finally {
        setLoading(false);
      }
    },
    [allowCounterProductManipulation, showError]
  );

  useEffect(() => {
    loadInventory({ silent: Boolean(cachedStock) });
  }, [loadInventory, cachedStock]);

  useEffect(() => {
    const onPwaRefresh = async () => {
      setRefreshing(true);
      await loadInventory({ silent: true });
      setRefreshing(false);
    };
    window.addEventListener('se:pwa-refresh', onPwaRefresh);
    return () => window.removeEventListener('se:pwa-refresh', onPwaRefresh);
  }, [loadInventory]);

  useEffect(() => {
    if (!socket || !allowCounterProductManipulation) return undefined;
    const handleSync = () => loadInventory({ silent: true });
    socket.on('inventoryUpdated', handleSync);
    socket.on('localInventoryUpdated', handleSync);
    socket.on('localInventoryAlert', handleSync);
    socket.on('newOrder', handleSync);
    socket.on('orderStatusUpdated', handleSync);
    socket.on('shopDataReset', handleSync);
    return () => {
      socket.off('inventoryUpdated', handleSync);
      socket.off('localInventoryUpdated', handleSync);
      socket.off('localInventoryAlert', handleSync);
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

  const visibleItems = useMemo(
    () => items.filter((inv) => !isSodaAddonOrReorderVariant(inv.productId)),
    [items]
  );

  const categories = useMemo(() => {
    const unique = Array.from(
      new Set(visibleItems.map((inv) => inv.productId?.category).filter(Boolean))
    );
    const sorted = unique.sort((a, b) => {
      const aSoda = a.trim().toLowerCase() === 'planet sodas';
      const bSoda = b.trim().toLowerCase() === 'planet sodas';
      if (aSoda && !bSoda) return -1;
      if (!aSoda && bSoda) return 1;
      return a.localeCompare(b);
    });
    return ['All', ...sorted];
  }, [visibleItems]);

  const filteredItems = useMemo(() => {
    if (selectedCategory === 'All') return visibleItems;
    return visibleItems.filter((inv) => {
      const catMatch =
        String(inv.productId?.category || '').toLowerCase() === selectedCategory.toLowerCase() ||
        (selectedCategory.toLowerCase() === 'mrp items' &&
          String(inv.productId?.parentCategory || '').toLowerCase() === 'mrp items');
      if (!catMatch) return false;
      if (
        selectedCategory.toLowerCase() === 'mrp items' &&
        mrpSubcategory !== 'all' &&
        getMrpSubcategory(inv.productId) !== mrpSubcategory
      ) {
        return false;
      }
      return true;
    });
  }, [visibleItems, selectedCategory, mrpSubcategory]);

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
        purchaseCost: Math.max(0, Number(refillCost[productId] || 0)),
        reason:
          stockInReason[productId]?.trim() ||
          (isSodaTank ? 'Counter soda tank refill' : 'Counter unit stock refill'),
      });
      setRefillCost((prev) => ({ ...prev, [productId]: '' }));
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

  const handleRemoveStock = async (inv, isSodaTank) => {
    const pid = inv.productId?._id;
    const raw = String(refillLitres[pid] ?? '').trim();
    if (!raw) {
      handleOpenAction(inv, 'damaged');
      return;
    }
    const servingMl = getInvServingMl(inv);
    const qty = isSodaTank ? litresToServings(raw, servingMl) : Math.round(Number(raw));
    if (!Number.isInteger(qty) || qty < 1) {
      showError(
        isSodaTank
          ? `Please enter Litres in steps of ${servingMl / 1000} L (${servingMl} ml).`
          : 'Please enter a whole positive unit count.',
        'Invalid Quantity'
      );
      return;
    }
    if (qty > (inv.availableStock || 0)) {
      showError(
        isSodaTank
          ? `Cannot remove ${formatVolume(qty, servingMl)}; only ${formatVolume(inv.availableStock || 0, servingMl)} left.`
          : `Cannot remove ${qty} pcs; only ${inv.availableStock || 0} pcs left.`,
        'Insufficient Stock'
      );
      return;
    }
    setSubmitting(true);
    try {
      await updateCounterProductInventory(pid, {
        action: 'damaged',
        quantity: qty,
        reason: isSodaTank ? 'Counter removed litres' : 'Counter removed stock',
      });
      setRefillLitres((prev) => ({ ...prev, [pid]: '' }));
      showSuccess(
        isSodaTank
          ? `Removed ${formatVolume(qty, servingMl)} from ${inv.productId.name}.`
          : `Removed ${qty} pcs from ${inv.productId.name}.`
      );
      await loadInventory({ silent: true });
    } catch (err) {
      showError(err.message, 'Remove Failed');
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
        title="Product Stock"
        description="Shop Owner controls access to refill soda tanks."
      >
        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-10 text-center max-w-lg mx-auto shadow-sm">
          <div className="h-12 w-12 rounded-2xl bg-[#ECFDF5] text-[#047857] flex items-center justify-center mx-auto mb-3">
            <Lock className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-extrabold text-[#0F172A]">Product Stock Access Is OFF</h2>
          <p className="text-xs text-[#475569] mt-1.5 leading-relaxed">
            Ask the Main Shop Owner to enable <strong>Counter Drinks: ON</strong> so you can
            refill tanks and manage products here.
          </p>
          <Link
            to="/customer/dashboard"
            className="mt-5 inline-flex items-center justify-center px-4 py-2 rounded-xl bg-[#047857] hover:bg-[#047857] text-white text-xs font-bold"
          >
            Back to Counter Billing
          </Link>
        </div>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell
      title="Product Stock & Refill"
      description="Refill soda tanks (Litres), record wasted/spoiled amounts, or adjust tank readings."
      actions={
        <button
          type="button"
          onClick={async () => {
            setRefreshing(true);
            await loadInventory({ silent: true });
            setRefreshing(false);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E2E8F0] hover:border-[#047857] text-xs font-bold text-[#0F172A] cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 text-[#047857] ${refreshing ? 'animate-spin' : ''}`} />
          <span>{refreshing ? 'Refreshing...' : 'Refresh Stock'}</span>
        </button>
      }
    >
      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-sm">
          <p className="text-xs font-semibold text-[#475569]">Total Soda Left</p>
          <p className="text-2xl font-extrabold font-mono text-[#0F172A] mt-1">
            {summary.availableLabel}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-sm">
          <p className="text-xs font-semibold text-[#475569]">Held</p>
          <p className="text-2xl font-extrabold font-mono text-amber-600 mt-1">
            {summary.reservedLabel}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-sm">
          <p className="text-xs font-semibold text-[#475569]">Served</p>
          <p className="text-2xl font-extrabold font-mono text-[#047857] mt-1">
            {summary.soldLabel}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-sm">
          <p className="text-xs font-semibold text-[#475569]">Low Warnings</p>
          <p className="text-2xl font-extrabold font-mono text-[#EF4444] mt-1">
            {summary.lowCount}
          </p>
        </div>
      </div>

      {/* Mobile PWA Category Grid (< lg) */}
      {mobileStep === 'categories' ? (
        <div className="lg:hidden space-y-3 mb-6">
          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-sm">
            <h2 className="text-base font-extrabold text-[#0F172A]">Select Category</h2>
            <p className="text-xs text-[#475569] mt-0.5">
              Tap a category to view Veg &amp; Non-Veg product stock.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {categories
              .filter((c) => c !== 'All')
              .map((cat) => {
                const count = visibleItems.filter(
                  (inv) =>
                    String(inv.productId?.category || '').toLowerCase() === cat.toLowerCase() ||
                    (cat.toLowerCase() === 'mrp items' &&
                      String(inv.productId?.parentCategory || '').toLowerCase() === 'mrp items')
                ).length;
                const catSample = items.find(
                  (inv) =>
                    (String(inv.productId?.category || '').toLowerCase() === cat.toLowerCase() ||
                      (cat.toLowerCase() === 'mrp items' &&
                        String(inv.productId?.parentCategory || '').toLowerCase() === 'mrp items')) &&
                    inv.productId?.image
                );
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      const catItems = items.filter(
                        (inv) =>
                          String(inv.productId?.category || '').toLowerCase() === cat.toLowerCase() ||
                          (cat.toLowerCase() === 'mrp items' &&
                            String(inv.productId?.parentCategory || '').toLowerCase() === 'mrp items')
                      );
                      const hasVeg = catItems.some((inv) => !isNonVegProduct(inv.productId));
                      const hasNonVeg = catItems.some((inv) => isNonVegProduct(inv.productId));
                      setSelectedCategory(cat);
                      setMrpSubcategory('all');
                      if (hasVeg && hasNonVeg) {
                        setMobileDietFilter('all');
                        setMobileStep('diet');
                      } else {
                        setMobileDietFilter(hasNonVeg ? 'non_veg' : 'veg');
                        setMobileStep('products');
                      }
                    }}
                    className="rounded-2xl bg-white border border-[#E2E8F0] hover:border-[#047857] active:scale-[0.98] p-3.5 text-left shadow-sm transition-all flex flex-col justify-between gap-2.5 min-h-[112px] cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="h-12 w-12 rounded-xl overflow-hidden bg-[#FAFAFC] border border-[#E2E8F0] shrink-0">
                        <ProductImage
                          src={catSample?.productId?.image}
                          alt={cat}
                          className="h-full w-full"
                        />
                      </div>
                      <ChevronRight className="h-4 w-4 text-[#047857] shrink-0 mt-0.5" />
                    </div>
                    <div>
                      <span className="block text-sm font-extrabold text-[#0F172A] leading-snug">
                        {cat}
                      </span>
                      <span className="inline-flex items-center mt-1.5 px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#0F172A] text-[11px] font-bold">
                        {count} {count === 1 ? 'item' : 'items'}
                      </span>
                    </div>
                  </button>
                );
              })}
          </div>
        </div>
      ) : mobileStep === 'diet' ? (
        (() => {
          const vegCount = filteredItems.filter((inv) => !isNonVegProduct(inv.productId)).length;
          const nonVegCount = filteredItems.filter((inv) => isNonVegProduct(inv.productId)).length;
          return (
            <div className="lg:hidden space-y-4 mb-6">
              <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-sm flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setMobileStep('categories')}
                  className="inline-flex items-center gap-2.5 px-6 py-3.5 min-h-[48px] rounded-2xl bg-red-600 hover:bg-red-700 text-base font-extrabold text-white shadow-md cursor-pointer"
                >
                  <ArrowLeft className="h-5 w-5" />
                  <span>Categories</span>
                </button>
                <span className="text-sm font-extrabold text-[#0F172A] truncate">
                  {selectedCategory}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setMobileDietFilter('veg');
                    setMobileStep('products');
                  }}
                  className="rounded-2xl bg-white border-2 border-[#16A34A]/30 hover:border-[#16A34A] active:scale-[0.98] p-5 text-left shadow-sm flex flex-col justify-between min-h-[120px] cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="h-6 w-6 rounded-md border-2 border-[#16A34A] flex items-center justify-center bg-white">
                      <span className="h-3 w-3 rounded-full bg-[#16A34A]" />
                    </span>
                    <ChevronRight className="h-4 w-4 text-[#16A34A]" />
                  </div>
                  <div>
                    <p className="text-base font-extrabold text-[#0F172A]">Veg</p>
                    <p className="text-xs font-bold text-[#16A34A] mt-0.5">
                      {vegCount} {vegCount === 1 ? 'item' : 'items'}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMobileDietFilter('non_veg');
                    setMobileStep('products');
                  }}
                  className="rounded-2xl bg-white border-2 border-red-500/30 hover:border-red-600 active:scale-[0.98] p-5 text-left shadow-sm flex flex-col justify-between min-h-[120px] cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="h-6 w-6 rounded-md border-2 border-red-600 flex items-center justify-center bg-white">
                      <span className="h-3 w-3 rounded-full bg-red-600" />
                    </span>
                    <ChevronRight className="h-4 w-4 text-red-600" />
                  </div>
                  <div>
                    <p className="text-base font-extrabold text-[#0F172A]">Non-Veg</p>
                    <p className="text-xs font-bold text-red-600 mt-0.5">
                      {nonVegCount} {nonVegCount === 1 ? 'item' : 'items'}
                    </p>
                  </div>
                </button>
              </div>
            </div>
          );
        })()
      ) : (
        (() => {
          const vegCount = filteredItems.filter((inv) => !isNonVegProduct(inv.productId)).length;
          const nonVegCount = filteredItems.filter((inv) => isNonVegProduct(inv.productId)).length;
          return (
            <div className="lg:hidden rounded-2xl bg-white border border-[#E2E8F0] p-3.5 shadow-sm space-y-3 mb-4">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setMobileStep('categories')}
                  className="inline-flex items-center gap-2.5 px-6 py-3.5 min-h-[48px] rounded-2xl bg-red-600 hover:bg-red-700 text-base font-extrabold text-white shadow-md cursor-pointer"
                >
                  <ArrowLeft className="h-5 w-5" />
                  <span>Categories</span>
                </button>
                <span className="text-sm font-extrabold text-[#0F172A] truncate">
                  {selectedCategory}
                </span>
              </div>
              {selectedCategory.toLowerCase() === 'mrp items' && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMrpSubcategory('all')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                      mrpSubcategory === 'all'
                        ? 'bg-[#0F172A] text-white border-[#0F172A]'
                        : 'bg-[#FAFAFC] text-[#0F172A] border-[#E2E8F0]'
                    }`}
                  >
                    All
                  </button>
                  {MRP_SUBCATEGORIES.map((sub) => (
                    <button
                      key={sub.key}
                      type="button"
                      onClick={() => setMrpSubcategory(sub.key)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                        mrpSubcategory === sub.key
                          ? 'bg-[#047857] text-white border-[#047857]'
                          : 'bg-[#FAFAFC] text-[#0F172A] border-[#E2E8F0]'
                      }`}
                    >
                      {sub.label}
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setMobileDietFilter('all')}
                  className={`py-2 px-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    mobileDietFilter === 'all'
                      ? 'bg-[#0F172A] text-white border-[#0F172A]'
                      : 'bg-[#FAFAFC] text-[#0F172A] border-[#E2E8F0]'
                  }`}
                >
                  All ({filteredItems.length})
                </button>
                <button
                  type="button"
                  onClick={() => setMobileDietFilter('veg')}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    mobileDietFilter === 'veg'
                      ? 'bg-[#047857] text-white border-[#047857]'
                      : 'bg-[#FAFAFC] text-[#0F172A] border-[#E2E8F0]'
                  }`}
                >
                  <span className="h-2.5 w-2.5 rounded-sm border border-current flex items-center justify-center bg-white">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
                  </span>
                  <span>Veg ({vegCount})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMobileDietFilter('non_veg')}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    mobileDietFilter === 'non_veg'
                      ? 'bg-red-600 text-white border-red-600'
                      : 'bg-[#FAFAFC] text-[#0F172A] border-[#E2E8F0]'
                  }`}
                >
                  <span className="h-2.5 w-2.5 rounded-sm border border-current flex items-center justify-center bg-white">
                    <span className="h-1.5 w-1.5 rounded-full bg-red-600" />
                  </span>
                  <span>Non-Veg ({nonVegCount})</span>
                </button>
              </div>
            </div>
          );
        })()
      )}

      {/* Category Filter Tabs (Desktop) */}
      {categories.length > 1 && (
        <div className="hidden lg:flex mb-5 flex-wrap items-center gap-2">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                selectedCategory === cat
                  ? 'bg-[#047857] text-white border-[#047857]'
                  : 'bg-white text-[#0F172A] border-[#E2E8F0]'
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
            <div key={i} className="h-64 rounded-2xl bg-white border border-[#E2E8F0] animate-pulse" />
          ))}
        </div>
      ) : (
        <div
          className={`${
            mobileStep !== 'products' ? 'hidden lg:grid' : 'grid'
          } grid-cols-1 xl:grid-cols-2 gap-6`}
        >
          {filteredItems
            .filter((inv) => {
              if (mobileDietFilter === 'veg') return !isNonVegProduct(inv.productId);
              if (mobileDietFilter === 'non_veg') return isNonVegProduct(inv.productId);
              return true;
            })
            .map((inv) => {
            const product = inv.productId;
            const pid = product._id;
            const isSodaTank = isSodaTankProduct(product);
            const servingMl = getInvServingMl(inv);
            const tankLitres = getInvTankLitres(inv);
            const fullTankServings = getFullTankServings(tankLitres, servingMl);
            const recipeInfo = recipeByProductId.get(String(pid));
            const hasRecipe = Boolean(recipeInfo?.hasRecipe);
            const isProductExpired =
              isDateExpired(inv.expiryDate) || Boolean(recipeInfo?.hasExpiredIngredient);
            const calcMakeable = hasRecipe ? Number(recipeInfo?.maxMakeableUnits ?? 0) : null;
            const available = isProductExpired
              ? 0
              : isSodaTank
                ? inv.availableStock || 0
                : (calcMakeable ?? 0);
            const threshold = inv.lowStockThreshold ?? 10;
            const isOut = isProductExpired || (isSodaTank ? available === 0 : hasRecipe && available === 0);
            const isLow = !isProductExpired && (isSodaTank ? available <= threshold : hasRecipe && available <= threshold);
            const fillRatio = Math.min(100, Math.round((available / fullTankServings) * 100));
            const topUpServings = Math.max(0, fullTankServings - available);
            const oneLitreServings = litresToServings(1, servingMl);
            const fourLitreServings = litresToServings(4, servingMl);

            return (
              <div
                key={inv._id || pid}
                className={`relative overflow-hidden rounded-2xl bg-white border p-4 shadow-sm flex flex-col gap-3 ${
                  isOut ? 'border-red-300' : isLow ? 'border-amber-300' : 'border-[#E2E8F0]'
                }`}
              >
                <ProductCardBackground src={product.image} alt={product.name} />

                {/* Header */}
                <div className="relative z-10 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <ProductImage src={product.image} alt={product.name} className="h-10 w-10 rounded-xl shrink-0" />
                    <div className="min-w-0">
                      <h3 className="text-sm font-extrabold text-[#0F172A] truncate">
                        {product.name}
                      </h3>
                      <p className="text-xs font-mono font-bold text-[#047857]">
                        {formatINR(product.currentPrice)}
                        {isSodaTank ? ` / ${servingMl} ml` : ''}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <label className="text-[10px] font-bold text-[#475569]">Exp:</label>
                        <input
                          type="date"
                          value={inv.expiryDate ? new Date(inv.expiryDate).toISOString().slice(0, 10) : ''}
                          onChange={(e) => handleSaveProductExpiry(pid, e.target.value)}
                          className={`h-6 rounded-md border px-1.5 text-[10px] bg-white ${
                            isProductExpired ? 'border-red-400 text-red-600 font-bold' : 'border-[#E2E8F0] text-[#475569]'
                          }`}
                        />
                        {isDateExpired(inv.expiryDate) && (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => handleRemoveExpiredProduct(inv)}
                            className="px-2 py-0.5 rounded-md bg-red-600 hover:bg-red-700 text-white text-[10px] font-bold cursor-pointer"
                          >
                            Remove Expired
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openHistory(inv)}
                      title={isSodaTank ? 'Soda History' : 'Stock History'}
                      className="p-1.5 rounded-lg bg-white/90 border border-[#E2E8F0] hover:border-[#047857] text-[#047857] cursor-pointer"
                    >
                      <History className="h-3.5 w-3.5" />
                    </button>
                    <span
                      className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold border ${
                        isProductExpired
                          ? 'bg-red-600 text-white border-red-700'
                          : !isSodaTank && !hasRecipe
                            ? 'bg-slate-50 text-slate-600 border-slate-200'
                            : isOut
                              ? 'bg-red-50 text-[#EF4444] border-red-200'
                              : isLow
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      {isLow && <AlertTriangle className="h-3 w-3" />}
                      <span>
                        {isProductExpired
                          ? 'Product Expired'
                          : isSodaTank
                            ? isOut
                              ? 'Tank Empty'
                              : isLow
                                ? `Low (${formatVolume(available, servingMl)})`
                              : `${formatVolume(available, servingMl)} Left`
                          : !hasRecipe
                            ? 'No Recipe Set'
                            : isOut
                              ? 'Out of Stock'
                              : isLow
                                ? `Low (${available} pcs)`
                                : `${available} pcs Left`}
                      </span>
                    </span>
                  </div>
                </div>

                {/* Limit / Alert Pills + Progress Bar */}
                {isSodaTank ? (
                  <>
                    <div className="relative z-10 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenAction(inv, 'capacity')}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#ECFDF5]/80 border border-[#047857]/20 hover:border-[#047857] text-xs font-semibold text-[#0F172A] cursor-pointer"
                          >
                            <Boxes className="h-3.5 w-3.5 text-[#047857]" />
                            <span>Limit: {tankLitres} L</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenAction(inv, 'threshold')}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50/80 border border-amber-200 hover:border-amber-400 text-xs font-semibold text-[#0F172A] cursor-pointer"
                          >
                            <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                            <span>Alert: {formatVolume(threshold, servingMl)}</span>
                          </button>
                        </div>
                        <span className="text-xs font-mono font-bold text-[#0F172A]">
                          {formatVolume(available, servingMl)} / {tankLitres} L
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-gray-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            isOut ? 'bg-[#EF4444]' : isLow ? 'bg-amber-500' : 'bg-[#047857]'
                          }`}
                          style={{ width: `${fillRatio}%` }}
                        />
                      </div>
                    </div>

                    {/* Compact Bottom Action Row (planet Sodas only) */}
                    <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          min={servingMl / 1000}
                          step={servingMl / 1000}
                          value={refillLitres[pid] ?? ''}
                          onChange={(e) =>
                            setRefillLitres((prev) => ({ ...prev, [pid]: e.target.value }))
                          }
                          placeholder="Litres"
                          className="w-20 h-9 rounded-xl bg-white/95 border border-[#E2E8F0] px-2.5 text-xs font-mono text-[#0F172A] focus:outline-none focus:border-[#047857]"
                        />
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={refillCost[pid] ?? ''}
                          onChange={(e) =>
                            setRefillCost((prev) => ({ ...prev, [pid]: e.target.value }))
                          }
                          placeholder="₹ Cost"
                          className="w-20 h-9 rounded-xl bg-white/95 border border-[#E2E8F0] px-2.5 text-xs font-mono text-[#0F172A] focus:outline-none focus:border-[#047857]"
                        />
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() =>
                            submitRefill(
                              pid,
                              product.name,
                              litresToServings(refillLitres[pid], servingMl),
                              'STOCK_IN'
                            )
                          }
                          className="h-9 px-3 rounded-xl bg-[#ECFDF5] border border-[#047857]/20 hover:bg-[#047857] text-xs font-bold text-[#047857] hover:text-white transition-colors cursor-pointer disabled:opacity-45"
                        >
                          + Fill
                        </button>
                        <button
                          type="button"
                          disabled={submitting || available === 0}
                          onClick={() => handleRemoveStock(inv, true)}
                          className="h-9 px-3 rounded-xl bg-red-50/80 border border-red-200 hover:bg-red-100 text-xs font-bold text-[#EF4444] transition-colors cursor-pointer disabled:opacity-45"
                        >
                          — Remove Litres
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={submitting || topUpServings === 0}
                        onClick={() => submitRefill(pid, product.name, topUpServings, 'STOCK_IN')}
                        className="ml-auto h-9 px-4 rounded-xl bg-[#047857] hover:brightness-95 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        <PackagePlus className="h-3.5 w-3.5" />
                        <span>Fill Tank</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="relative z-10 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenAction(inv, 'threshold')}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50/80 border border-amber-200 hover:border-amber-400 text-xs font-semibold text-[#0F172A] cursor-pointer"
                      >
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                        <span>Alert: {threshold} pcs</span>
                      </button>
                      <div className="flex flex-wrap items-center gap-2">
                        {hasRecipe && (
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-mono font-bold border ${
                              available < 5
                                ? 'bg-red-50 text-[#EF4444] border-red-200'
                                : 'bg-[#ECFDF5] text-[#047857] border-[#047857]/35'
                            }`}
                          >
                            Available: {available} pcs
                          </span>
                        )}
                        <span className="text-xs font-mono font-bold text-[#0F172A]">
                          Sold: {inv.soldStock || 0} pcs
                        </span>
                      </div>
                    </div>

                    {hasRecipe ? (
                      <div className="rounded-xl bg-[#F1F5F9] border border-[#047857]/25 px-3 py-2 text-[11px] text-[#0F172A] flex flex-wrap gap-x-3 gap-y-1">
                        {recipeInfo.recipe.ingredients.map((line) => (
                          <span key={line.ingredientId} className="font-medium">
                            {line.ingredientName}:{' '}
                            <strong className="font-mono text-[#047857]">
                              {line.quantityPerUnit} {line.unit}
                            </strong>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] px-3 py-2 text-[11px] text-[#475569]">
                        Stock is calculated automatically from recipe ingredients. Set a recipe in <strong>Counter Billing → Set Recipes</strong>.
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Action Modal (Wasted / Spoiled / Fix Amount / Low Alert) */}
      {actionModal && (
        <div className="fixed inset-0 z-50 bg-[#0F172A]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E2E8F0] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0] bg-[#FAFAFC]">
              <div>
                <h3 className="text-sm font-extrabold text-[#0F172A]">
                  {ACTION_COPY[actionModal.mode].title}
                </h3>
                <p className="text-xs text-[#475569]">{actionModal.inv.productId.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="p-1.5 rounded-lg text-[#475569] hover:bg-gray-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitAction} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">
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
                  className="w-full rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] px-3.5 py-2 text-sm font-mono focus:outline-none focus:border-[#047857]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                  Short Note (optional)
                </label>
                <input
                  type="text"
                  value={modalReason}
                  onChange={(e) => setModalReason(e.target.value)}
                  placeholder={ACTION_COPY[actionModal.mode].defaultReason}
                  className="w-full rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] px-3.5 py-2 text-sm focus:outline-none focus:border-[#047857]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setActionModal(null)}
                  className="px-4 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-[#475569] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl bg-[#047857] hover:bg-[#047857] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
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
        <div className="fixed inset-0 z-50 bg-[#0F172A]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-[#E2E8F0] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0] bg-[#FAFAFC]">
              <div>
                <h3 className="text-sm font-extrabold text-[#0F172A]">
                  Soda History — {historyTarget.name}
                </h3>
                <p className="text-xs text-[#475569]">Latest refills and tank updates</p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryTarget(null)}
                className="p-1.5 rounded-lg text-[#475569] hover:bg-gray-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 max-h-[65vh] overflow-y-auto space-y-2.5">
              {historyLoading ? (
                <p className="text-xs text-[#475569]">Loading history...</p>
              ) : historyItems.length === 0 ? (
                <p className="text-xs text-[#475569]">No stock movements recorded yet.</p>
              ) : (
                historyItems.slice(0, 25).map((entry, idx) => (
                  <div
                    key={entry._id || idx}
                    className="rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] px-3.5 py-2.5 flex items-center justify-between text-xs gap-3"
                  >
                    <div>
                      <p className="font-bold text-[#0F172A]">
                        {entry.type} ({entry.quantityChange >= 0 ? '+' : '-'}
                        {formatVolume(Math.abs(entry.quantityChange || 0))})
                      </p>
                      <p className="text-[#475569]">{entry.reason || 'Tank adjustment'}</p>
                    </div>
                    <span className="font-mono font-bold text-[#047857] shrink-0">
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
