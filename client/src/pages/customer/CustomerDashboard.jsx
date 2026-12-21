import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Banknote,
  BellRing,
  ChefHat,
  ChevronRight,
  ClipboardList,
  Clock,
  CreditCard,
  Layers,
  PackageCheck,
  Plus,
  QrCode,
  Receipt,
  RefreshCw,
  Search,
  Smartphone,
  Snowflake,
  Store,
  Trash2,
  Truck,
  Tv,
  X,
  Zap,
} from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import ProductCard from '../../components/products/ProductCard';
import ProductImage from '../../components/products/ProductImage';
import OrderReceiptModal from '../../components/orders/OrderReceiptModal';
import NewDayResetModal from '../../components/analytics/NewDayResetModal';
import LiveTvQrModal from '../../components/common/LiveTvQrModal';
import { useSocket } from '../../hooks/useSocket';
import { useToast } from '../../hooks/useToast';
import {
  createPosIngredient,
  deletePosIngredient,
  getPosIngredientsOverview,
  getProducts,
  savePosProductRecipe,
  updatePosIngredient,
  updateSirenAlertDuration,
  updateTvSyncInterval,
} from '../../services/product.service';
import { createCustomerOrder } from '../../services/order.service';
import { formatINR } from '../../utils/currency';
import {
  getMrpSubcategory,
  isNonVegProduct,
  isSodaAddonOrReorderVariant,
  MRP_SUBCATEGORIES,
} from '../../utils/diet';
import { getPageCache, setPageCache } from '../../utils/pageCache';

export default function CustomerDashboard() {
  const cachedDash = useMemo(() => getPageCache('counter_dashboard'), []);
  const navigate = useNavigate();
  const {
    socket,
    connected: socketConnected,
    tvSyncIntervalSec,
    sirenAlertDurationSec,
    refreshShopSettings,
  } = useSocket();
  const { showError, showInfo, showSuccess } = useToast();
  const [products, setProducts] = useState(() => cachedDash?.products ?? []);
  const [loading, setLoading] = useState(() => !cachedDash);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [mobileStep, setMobileStep] = useState('categories'); // 'categories' | 'diet' | 'products' | 'bill'
  const [mobileDietFilter, setMobileDietFilter] = useState('all'); // 'all' | 'veg' | 'non_veg'
  const [desktopStep, setDesktopStep] = useState('categories'); // 'categories' | 'diet' | 'products'
  const [desktopDietFilter, setDesktopDietFilter] = useState('all'); // 'all' | 'veg' | 'non_veg'
  const [mrpSubcategory, setMrpSubcategory] = useState('all'); // 'all' | 'water_bottles' | 'sodas' | 'kulfi'
  const [quantities, setQuantities] = useState({});
  const [sodaVariants, setSodaVariants] = useState({});
  const [paymentMethod, setPaymentMethod] = useState('counter_cash');
  const [fulfillmentMode, setFulfillmentMode] = useState('walk_in');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [discountAmount, setDiscountAmount] = useState('0');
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

  // Ingredients & Recipes state (two-way synced with Shop Owner SE POS)
  const [posTab, setPosTab] = useState('billing');
  const [ingData, setIngData] = useState(
    () => cachedDash?.ingData ?? { ingredients: [], products: [] }
  );
  const [ingName, setIngName] = useState('');
  const [ingUnit, setIngUnit] = useState('g');
  const [ingStock, setIngStock] = useState('');
  const [ingThreshold, setIngThreshold] = useState('100');
  const [ingCost, setIngCost] = useState('');
  const [ingExpiry, setIngExpiry] = useState('');
  const [ingSearch, setIngSearch] = useState('');
  const [ingBusy, setIngBusy] = useState('');
  const [restockDrafts, setRestockDrafts] = useState({});
  const [restockCostDrafts, setRestockCostDrafts] = useState({});
  const [restockExpiryDrafts, setRestockExpiryDrafts] = useState({});
  const [recipeModal, setRecipeModal] = useState(null); // { product, lines }
  const [recipeStep, setRecipeStep] = useState('categories'); // 'categories' | 'diet' | 'products'
  const [recipeCategory, setRecipeCategory] = useState('All');
  const [recipeDietFilter, setRecipeDietFilter] = useState('all'); // 'all' | 'veg' | 'non_veg'
  const [recipeMrpSubcategory, setRecipeMrpSubcategory] = useState('all');
  const [recipeSearch, setRecipeSearch] = useState('');
  const [recipeSaving, setRecipeSaving] = useState(false);
  const [inlineIngForm, setInlineIngForm] = useState({
    open: false,
    name: '',
    unit: 'g',
    quantityPerUnit: '',
    currentStock: '1000',
    lowStockThreshold: '150',
  });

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

  const loadIngredients = useCallback(async () => {
    try {
      const res = await getPosIngredientsOverview();
      if (res?.data) {
        setIngData(res.data);
        const existing = getPageCache('counter_dashboard') || {};
        setPageCache('counter_dashboard', { ...existing, ingData: res.data });
      }
    } catch {
      // Ignore if ingredients endpoint temporarily unavailable
    }
  }, []);

  const fetchCatalogue = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
    }
    try {
      const [prodRes] = await Promise.all([getProducts(), loadIngredients()]);
      const nextProducts = prodRes.data.products || [];
      setProducts(nextProducts);
      setPageCache('counter_dashboard', {
        products: nextProducts,
        ingData: getPageCache('counter_dashboard')?.ingData ?? { ingredients: [], products: [] },
      });
    } catch (err) {
      if (!silent) {
        showError(err.message, 'Failed to Load Market');
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, [showError, loadIngredients]);

  useEffect(() => {
    fetchCatalogue({ silent: Boolean(cachedDash) });
    if (socketConnected) return undefined;
    const fallbackPoll = setInterval(() => fetchCatalogue({ silent: true }), 5000);
    return () => clearInterval(fallbackPoll);
  }, [fetchCatalogue, socketConnected, cachedDash]);

  useEffect(() => {
    const onPwaRefresh = () => {
      fetchCatalogue({ silent: true });
      loadIngredients();
      refreshShopSettings();
    };
    window.addEventListener('se:pwa-refresh', onPwaRefresh);
    return () => window.removeEventListener('se:pwa-refresh', onPwaRefresh);
  }, [fetchCatalogue, loadIngredients, refreshShopSettings]);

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

    const handleLocalInventorySync = () => {
      loadIngredients();
    };

    const handleProductsSync = () => {
      fetchCatalogue({ silent: true });
    };

    socket.on('priceUpdated', handlePriceUpdated);
    socket.on('priceBreakTriggered', handlePriceBreak);
    socket.on('inventoryUpdated', handleInventoryUpdated);
    socket.on('demandUpdated', handleDemandUpdated);
    socket.on('shopDataReset', handleReset);
    socket.on('localInventoryUpdated', handleLocalInventorySync);
    socket.on('localInventoryAlert', handleLocalInventorySync);
    socket.on('productsUpdated', handleProductsSync);

    return () => {
      socket.off('priceUpdated', handlePriceUpdated);
      socket.off('priceBreakTriggered', handlePriceBreak);
      socket.off('inventoryUpdated', handleInventoryUpdated);
      socket.off('demandUpdated', handleDemandUpdated);
      socket.off('shopDataReset', handleReset);
      socket.off('localInventoryUpdated', handleLocalInventorySync);
      socket.off('localInventoryAlert', handleLocalInventorySync);
      socket.off('productsUpdated', handleProductsSync);
    };
  }, [socket, showInfo, fetchCatalogue, loadIngredients]);

  const ingredients = ingData?.ingredients || [];

  const makeableUnitsByProductId = useMemo(() => {
    const map = new Map();
    for (const p of ingData?.products || []) {
      const pid = String(p._id || p.productId || '');
      if (pid && p.hasRecipe) {
        map.set(pid, p.maxMakeableUnits ?? 0);
      }
    }
    return map;
  }, [ingData]);

  const ingredientById = useMemo(
    () => new Map(ingredients.map((i) => [String(i._id), i])),
    [ingredients]
  );

  const recipeProducts = useMemo(() => {
    const ingProdMap = new Map(
      (ingData?.products || []).map((p) => [String(p._id || p.productId), p])
    );
    return products
      .filter(
        (p) =>
          !isSodaAddonOrReorderVariant(p) &&
          p.inventoryMode !== 'soda_tank' &&
          String(p.category || '').trim().toLowerCase() !== 'planet sodas'
      )
      .map((p) => {
      const matched = ingProdMap.get(String(p._id));
      return {
        productId: p._id,
        name: p.name,
        image: p.image,
        category: p.category,
        parentCategory: p.parentCategory,
        dietaryType: p.dietaryType,
        isNonVeg: p.isNonVeg,
        sku: p.sku,
        hasRecipe: Boolean(matched?.hasRecipe),
        maxMakeableUnits: matched?.maxMakeableUnits ?? null,
        recipe: matched?.recipe || null,
      };
    });
  }, [products, ingData]);

  const recipeCategoryProducts = useMemo(() => {
    const q = recipeSearch.trim().toLowerCase();
    return recipeProducts.filter((rp) => {
      if (!q && recipeCategory !== 'All') {
        const direct = String(rp.category || '').toLowerCase() === recipeCategory.toLowerCase();
        const parent =
          recipeCategory.toLowerCase() === 'mrp items' &&
          String(rp.parentCategory || '').toLowerCase() === 'mrp items';
        if (!direct && !parent) return false;
      }
      if (
        !q &&
        recipeCategory.toLowerCase() === 'mrp items' &&
        recipeMrpSubcategory !== 'all'
      ) {
        if (getMrpSubcategory(rp) !== recipeMrpSubcategory) return false;
      }
      if (q) {
        const hay = `${rp.name} ${rp.category || ''} ${rp.sku || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [recipeProducts, recipeCategory, recipeMrpSubcategory, recipeSearch]);

  const filteredRecipeProducts = useMemo(() => {
    if (recipeSearch.trim()) return recipeCategoryProducts;
    return recipeCategoryProducts.filter((rp) => {
      if (recipeDietFilter === 'veg') return !isNonVegProduct(rp);
      if (recipeDietFilter === 'non_veg') return isNonVegProduct(rp);
      return true;
    });
  }, [recipeCategoryProducts, recipeDietFilter, recipeSearch]);

  const openRecipeEditor = (rp) => {
    const existing = rp.recipe?.ingredients || [];
    const isFrozenExisting =
      existing.length === 1 &&
      existing[0].unit === 'pcs' &&
      Number(existing[0].quantityPerUnit) === 1 &&
      String(existing[0].ingredientName || '').trim().toLowerCase() ===
        String(rp.name || '').trim().toLowerCase();
    const matchedIng = ingredients.find(
      (i) => String(i.name || '').trim().toLowerCase() === String(rp.name || '').trim().toLowerCase()
    );
    setRecipeModal({
      product: rp,
      mode: isFrozenExisting ? 'frozen' : 'ingredients',
      lines: existing.map((r) => ({
        ingredientId: String(r.ingredientId),
        quantityPerUnit: String(r.quantityPerUnit),
        unit: r.unit || 'g',
        isOptional: Boolean(r.isOptional),
      })),
      frozenCount:
        isFrozenExisting && rp.maxMakeableUnits != null ? String(rp.maxMakeableUnits) : '',
      frozenCost: '',
      frozenExpiry: matchedIng?.expiryDate
        ? new Date(matchedIng.expiryDate).toISOString().slice(0, 10)
        : '',
    });
  };

  const handleCreateIngredient = async (e) => {
    e.preventDefault();
    if (!ingName.trim()) return;
    setIngBusy('create');
    try {
      await createPosIngredient({
        name: ingName.trim(),
        unit: ingUnit,
        currentStock: Number(ingStock || 0),
        lowStockThreshold: Number(ingThreshold || 100),
        purchaseCost: Number(ingCost || 0),
        expiryDate: ingExpiry || null,
      });
      setIngName('');
      setIngStock('');
      setIngCost('');
      setIngExpiry('');
      showSuccess('Ingredient added & synced with Shop Owner POS.');
      await loadIngredients();
    } catch (err) {
      showError(err.message, 'Ingredient Error');
    } finally {
      setIngBusy('');
    }
  };

  const handleRestockIngredient = async (ing) => {
    const rawAmount = restockDrafts[ing._id];
    const amount = rawAmount === undefined || rawAmount === '' ? 0 : Number(rawAmount);
    const hasCost = restockCostDrafts[ing._id] !== undefined && restockCostDrafts[ing._id] !== '';
    const hasExpiry = Boolean(restockExpiryDrafts[ing._id]);
    if ((!Number.isFinite(amount) || amount <= 0) && !hasCost && !hasExpiry) return;
    if (rawAmount !== undefined && rawAmount !== '' && (!Number.isFinite(amount) || amount < 0)) return;
    setIngBusy(`restock:${ing._id}`);
    try {
      const payload = {
        note: amount > 0 ? 'Counter POS restock' : 'Counter POS expiry/cost update',
      };
      if (amount > 0) {
        payload.restockAmount = amount;
      }
      if (hasCost) {
        payload.purchaseCost = Math.max(0, Number(restockCostDrafts[ing._id] || 0));
      }
      if (hasExpiry) {
        payload.expiryDate = restockExpiryDrafts[ing._id];
      }
      await updatePosIngredient(ing._id, payload);
      setRestockDrafts((prev) => ({ ...prev, [ing._id]: '' }));
      setRestockCostDrafts((prev) => ({ ...prev, [ing._id]: '' }));
      setRestockExpiryDrafts((prev) => ({ ...prev, [ing._id]: '' }));
      showSuccess(
        amount > 0
          ? `Restocked ${ing.name} (+${amount} ${ing.unit}).`
          : hasExpiry
            ? `Updated expiry date for ${ing.name}.`
            : `Updated ${ing.name}.`
      );
      await loadIngredients();
    } catch (err) {
      showError(err.message, 'Restock Failed');
    } finally {
      setIngBusy('');
    }
  };

  const handleDeleteIngredient = async (ing) => {
    setIngBusy(`delete:${ing._id}`);
    try {
      await deletePosIngredient(ing._id);
      showSuccess(`Removed ${ing.name}.`);
      await loadIngredients();
    } catch (err) {
      showError(err.message, 'Delete Failed');
    } finally {
      setIngBusy('');
    }
  };

  const handleQuickCreateIngredient = async () => {
    if (!inlineIngForm.name.trim()) return;
    setIngBusy('inline_create');
    try {
      const res = await createPosIngredient({
        name: inlineIngForm.name.trim(),
        unit: inlineIngForm.unit,
        currentStock: Number(inlineIngForm.currentStock || 0),
        lowStockThreshold: Number(inlineIngForm.lowStockThreshold || 100),
      });
      const created = res?.data?.ingredient;
      if (created?._id) {
        setRecipeModal((prev) =>
          prev
            ? {
                ...prev,
                lines: [
                  ...prev.lines,
                  {
                    ingredientId: String(created._id),
                    quantityPerUnit: inlineIngForm.quantityPerUnit || '',
                    unit: created.unit || inlineIngForm.unit,
                  },
                ],
              }
            : null
        );
      }
      setInlineIngForm({
        open: false,
        name: '',
        unit: 'g',
        quantityPerUnit: '',
        currentStock: '1000',
        lowStockThreshold: '150',
      });
      showSuccess(`Added "${created?.name || inlineIngForm.name}"`);
      await loadIngredients();
    } catch (err) {
      showError(err.message, 'Ingredient Error');
    } finally {
      setIngBusy('');
    }
  };

  const handleSaveRecipe = async (e) => {
    e.preventDefault();
    if (!recipeModal?.product?.productId) return;
    const cleanRows = recipeModal.lines
      .filter((r) => r.ingredientId && Number(r.quantityPerUnit) > 0)
      .map((r) => ({
        ingredientId: r.ingredientId,
        quantityPerUnit: Number(r.quantityPerUnit),
        unit: r.unit,
        isOptional: Boolean(r.isOptional),
      }));
    setRecipeSaving(true);
    try {
      if (recipeModal.mode === 'frozen') {
        const count = Number(recipeModal.frozenCount || 0);
        if (!Number.isFinite(count) || count < 0) {
          showError('Please enter a valid stock count (0 or more).', 'Invalid Count');
          setRecipeSaving(false);
          return;
        }
        const targetName = String(recipeModal.product.name || '').trim();
        const existingIng = ingredients.find(
          (i) => String(i.name || '').trim().toLowerCase() === targetName.toLowerCase()
        );
        let ingredientId = existingIng?._id;
        const hasFrozenCost =
          recipeModal.frozenCost !== undefined && recipeModal.frozenCost !== '';
        const hasFrozenExpiry = Boolean(recipeModal.frozenExpiry);
        if (existingIng) {
          const updatePayload = {
            note: 'Frozen product stock added (Counter POS)',
          };
          if (count > 0) updatePayload.restockAmount = count;
          if (hasFrozenCost) {
            updatePayload.purchaseCost = Math.max(0, Number(recipeModal.frozenCost || 0));
          }
          if (hasFrozenExpiry) {
            updatePayload.expiryDate = recipeModal.frozenExpiry;
          }
          if (count > 0 || hasFrozenCost || hasFrozenExpiry) {
            await updatePosIngredient(existingIng._id, updatePayload);
          }
        } else {
          const createdRes = await createPosIngredient({
            name: targetName,
            unit: 'pcs',
            currentStock: count,
            lowStockThreshold: 5,
            purchaseCost: hasFrozenCost ? Math.max(0, Number(recipeModal.frozenCost || 0)) : 0,
            expiryDate: hasFrozenExpiry ? recipeModal.frozenExpiry : null,
          });
          ingredientId = createdRes?.data?.ingredient?._id;
        }
        if (!ingredientId) {
          throw new Error('Could not link frozen product in inventory.');
        }
        await savePosProductRecipe(recipeModal.product.productId, {
          ingredients: [{ ingredientId: String(ingredientId), quantityPerUnit: 1, unit: 'pcs' }],
        });
        showSuccess(
          `Frozen product "${targetName}" stock (${count} pcs) added to Inventory & linked!`
        );
      } else {
        await savePosProductRecipe(recipeModal.product.productId, { ingredients: cleanRows });
        showSuccess('Product recipe saved & synced with Shop Owner POS.');
      }
      setRecipeModal(null);
      await loadIngredients();
    } catch (err) {
      showError(err.message, 'Recipe Save Failed');
    } finally {
      setRecipeSaving(false);
    }
  };

  const handleQtyChange = useCallback(
    (productId, nextQty) => {
      const pid = String(productId);
      if (!nextQty || nextQty <= 0) {
        setQuantities((prev) => {
          if (!(pid in prev)) return prev;
          const copy = { ...prev };
          delete copy[pid];
          return copy;
        });
        return;
      }

      const targetProduct = products.find((p) => String(p._id) === pid);
      if (targetProduct?.stock?.isExpired) {
        showError('This product is expired and removed from sellable inventory.', 'Product Expired');
        return;
      }
      const isPlanetSoda =
        targetProduct?.inventoryMode === 'soda_tank' ||
        String(targetProduct?.category || '').trim().toLowerCase() === 'planet sodas';

      if (isPlanetSoda) {
        const maxSoda = Math.max(
          0,
          Number(targetProduct?.stock?.availableStock ?? targetProduct?.availableStock ?? 0)
        );
        const clamped = Math.min(nextQty, maxSoda);
        if (nextQty > maxSoda) {
          showError(`Only ${maxSoda} serving(s) available in tank.`, 'Stock Limit');
        }
        setQuantities((prev) => (clamped > 0 ? { ...prev, [pid]: clamped } : prev));
        return;
      }

      const ingProd = (ingData?.products || []).find(
        (p) => String(p._id || p.productId) === pid
      );
      if (ingProd?.hasExpiredIngredient) {
        showError(
          'An ingredient in this product recipe is expired. Remove the expired ingredient from Inventory first.',
          'Product Expired'
        );
        return;
      }
      if (!ingProd?.hasRecipe || !ingProd?.recipe?.ingredients?.length) {
        showError(
          'Set a recipe with ingredients in Inventory & Set Recipes before selling this product.',
          'Recipe Required'
        );
        return;
      }

      const toBase = (qty, unit) =>
        unit === 'kg' || unit === 'l' ? Number(qty || 0) * 1000 : Number(qty || 0);

      setQuantities((prev) => {
        const prevQty = prev[pid] || 0;
        if (nextQty <= prevQty) {
          return { ...prev, [pid]: nextQty };
        }

        // Compute ingredient usage from all OTHER items currently in the bill
        const usedBaseByIng = new Map();
        for (const [otherId, otherQty] of Object.entries(prev)) {
          if (otherId === pid || !otherQty) continue;
          const otherProd = (ingData?.products || []).find(
            (p) => String(p._id || p.productId) === otherId
          );
          for (const line of otherProd?.recipe?.ingredients || []) {
            const k = String(line.ingredientId);
            usedBaseByIng.set(
              k,
              (usedBaseByIng.get(k) || 0) + toBase(line.quantityPerUnit, line.unit) * otherQty
            );
          }
        }

        let maxPossible = Infinity;
        let limitingIngName = '';
        for (const line of ingProd.recipe.ingredients) {
          if (line.isOptional) continue;
          const ing = ingredientById.get(String(line.ingredientId));
          const totalBase = ing ? toBase(ing.currentStock, ing.unit) : 0;
          const remainingBase = Math.max(0, totalBase - (usedBaseByIng.get(String(line.ingredientId)) || 0));
          const perUnitBase = toBase(line.quantityPerUnit, line.unit);
          const possible = perUnitBase > 0 ? Math.floor((remainingBase + 1e-6) / perUnitBase) : 0;
          if (possible < maxPossible) {
            maxPossible = possible;
            limitingIngName = ing?.name || line.ingredientName || 'ingredient';
          }
        }
        if (maxPossible === Infinity) {
          maxPossible = 999;
        }

        const clamped = Math.max(0, Math.min(nextQty, maxPossible));
        if (nextQty > maxPossible) {
          showError(
            maxPossible <= 0
              ? `Not enough ${limitingIngName} left in Inventory for "${targetProduct?.name || 'this item'}".`
              : `Only ${maxPossible} can be made with remaining ${limitingIngName} in Inventory.`,
            'Inventory Limit'
          );
        }
        if (clamped <= 0) {
          if (!(pid in prev)) return prev;
          const copy = { ...prev };
          delete copy[pid];
          return copy;
        }
        return { ...prev, [pid]: clamped };
      });
    },
    [products, ingData, ingredientById, showError]
  );

  const selectedItems = useMemo(() => {
    return products
      .map((product) => {
        const available = product.stock?.availableStock ?? product.availableStock ?? 0;
        const isPlanetSoda =
          product.inventoryMode === 'soda_tank' ||
          String(product.category || '').trim().toLowerCase() === 'planet sodas';
        const maxSolid = makeableUnitsByProductId.get(String(product._id)) ?? 0;
        const rawQty = quantities[product._id] || 0;
        const quantity = isPlanetSoda ? Math.min(rawQty, available) : Math.min(rawQty, maxSolid);
        if (quantity <= 0) return null;
        const variant = isPlanetSoda ? sodaVariants[product._id] || 'regular' : 'regular';
        const unitPrice =
          variant === 'add_on' ? 20 : variant === 'reorder' ? 10 : product.currentPrice;
        const baseName = String(product.name || '')
          .replace(/\s*[-\u2013\u2014]?\s*regular\s*$/i, '')
          .trim();
        const displayName =
          variant === 'add_on'
            ? `${baseName} - Add-on`
            : variant === 'reorder'
              ? `${baseName} - Re-order`
              : product.name;
        return {
          product,
          quantity,
          variant,
          unitPrice,
          displayName,
          lineTotal: Math.round(unitPrice * quantity * 100) / 100,
        };
      })
      .filter(Boolean);
  }, [products, quantities, sodaVariants, makeableUnitsByProductId]);

  const totalBottles = useMemo(
    () => selectedItems.reduce((sum, entry) => sum + entry.quantity, 0),
    [selectedItems]
  );

  const totalBillAmount = useMemo(
    () => selectedItems.reduce((sum, entry) => sum + entry.lineTotal, 0),
    [selectedItems]
  );

  const numericDiscount = Math.min(totalBillAmount, Math.max(0, Number(discountAmount || 0)));
  const grandTotal = Math.max(0, Math.round((totalBillAmount - numericDiscount) * 100) / 100);

  const handleBuyNow = async () => {
    if (selectedItems.length === 0 || submittingBill) return;
    setSubmittingBill(true);
    try {
      const response = await createCustomerOrder({
        items: selectedItems.map(({ product, quantity, variant, unitPrice }) => ({
          productId: product._id,
          quantity,
          sodaVariant: variant,
          expectedUnitPrice: unitPrice,
        })),
        paymentMethod,
        fulfillmentMode,
        discountAmount: numericDiscount,
        customerName:
          customerName.trim() ||
          (fulfillmentMode === 'online_delivery' ? 'Online Delivery' : 'Walk-in Customer'),
        customerPhone: customerPhone.trim(),
      });
      setInstantOrder(response.data.order);
      setQuantities({});
      setSodaVariants({});
      setMobileStep('categories');
      setCustomerName('');
      setCustomerPhone('');
      setDiscountAmount('0');
      setPaymentMethod('counter_cash');
      setFulfillmentMode('walk_in');
      showSuccess(
        `Bill generated for ${totalBottles} item${totalBottles === 1 ? '' : 's'} (${formatINR(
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

  const billingProducts = useMemo(
    () => products.filter((p) => !isSodaAddonOrReorderVariant(p)),
    [products]
  );

  const categoryCounts = useMemo(() => {
    const counts = new Map();
    for (const p of billingProducts) {
      if (p.category) {
        counts.set(p.category, (counts.get(p.category) || 0) + 1);
      }
      if (p.parentCategory) {
        counts.set(p.parentCategory, (counts.get(p.parentCategory) || 0) + 1);
      }
    }
    return counts;
  }, [billingProducts]);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(billingProducts.map((p) => p.category).filter(Boolean)));
    if (
      billingProducts.some((p) => String(p.parentCategory || '').toLowerCase() === 'mrp items') &&
      !unique.some((c) => c.toLowerCase() === 'mrp items')
    ) {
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
  }, [billingProducts]);

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    return billingProducts.filter((product) => {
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
      const matchesMrpSub =
        selectedCategory.toLowerCase() !== 'mrp items' ||
        mrpSubcategory === 'all' ||
        getMrpSubcategory(product) === mrpSubcategory;
      return matchesCategory && matchesSearch && matchesMrpSub;
    });
  }, [billingProducts, search, selectedCategory, mrpSubcategory]);

  return (
    <DashboardShell
      title="Counter Billing"
      description="Select a category, increase product quantities requested by the customer, and click BUY NOW once to generate the bill."
      actions={
        <div className="hidden lg:flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fetchCatalogue()}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-gray-50 border border-[#E2E8F0] text-xs font-semibold text-[#0F172A] shadow-sm cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#047857] ${loading ? 'animate-spin' : ''}`} />
            Refresh Market
          </button>
        </div>
      }
    >
      {/* Top Tab Switcher (Desktop only; mobile PWA is Billing-only) */}
      <div className="hidden lg:flex mb-5 flex-wrap items-center gap-2">
        <div className="inline-flex rounded-2xl bg-white border border-[#E2E8F0] p-1 shadow-sm">
          <button
            type="button"
            onClick={() => setPosTab('billing')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              posTab === 'billing'
                ? 'bg-[#047857] text-white shadow-sm'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <PackageCheck className="h-3.5 w-3.5" />
            <span>POS Billing &amp; Catalog</span>
          </button>
          <button
            type="button"
            onClick={() => setPosTab('recipes')}
            className={`hidden lg:inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              posTab === 'recipes'
                ? 'bg-[#047857] text-white shadow-sm'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <ChefHat className="h-3.5 w-3.5" />
            <span>Set Recipes</span>
          </button>
          <button
            type="button"
            onClick={() => setPosTab('inventory')}
            className={`hidden lg:inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              posTab === 'inventory'
                ? 'bg-[#047857] text-white shadow-sm'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Inventory ({ingredients.length})</span>
          </button>
        </div>
      </div>

      {posTab === 'inventory' ? (
        <div className="space-y-6">
          {/* Add Kitchen Ingredient Form */}
          <form
            onSubmit={handleCreateIngredient}
            className="rounded-2xl bg-white border border-[#E2E8F0] p-5 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 items-end"
          >
            <div className="lg:col-span-2">
              <label className="block text-[11px] font-bold text-[#0F172A] mb-1">
                Ingredient Name
              </label>
              <input
                type="text"
                required
                value={ingName}
                onChange={(e) => setIngName(e.target.value)}
                placeholder="e.g. Chicken, Diced Cheese"
                className="w-full h-9 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] px-3 text-xs text-[#0F172A] focus:border-[#047857] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#0F172A] mb-1">Unit</label>
              <select
                value={ingUnit}
                onChange={(e) => setIngUnit(e.target.value)}
                className="w-full h-9 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] px-3 text-xs font-semibold text-[#0F172A] focus:border-[#047857] focus:outline-none"
              >
                {['g', 'ml', 'l', 'pcs'].map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#0F172A] mb-1">
                Opening Stock
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={ingStock}
                onChange={(e) => setIngStock(e.target.value)}
                placeholder="e.g. 2000"
                className="w-full h-9 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] px-3 text-xs font-mono text-[#0F172A] focus:border-[#047857] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#0F172A] mb-1">
                Purchase Cost (₹)
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={ingCost}
                onChange={(e) => setIngCost(e.target.value)}
                placeholder="e.g. 250"
                className="w-full h-9 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] px-3 text-xs font-mono text-[#0F172A] focus:border-[#047857] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#0F172A] mb-1">
                Expiry Date
              </label>
              <input
                type="date"
                value={ingExpiry}
                onChange={(e) => setIngExpiry(e.target.value)}
                className="w-full h-9 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] px-3 text-xs text-[#0F172A] focus:border-[#047857] focus:outline-none"
              />
            </div>
            <div className="flex gap-2 items-end">
              <div className="flex-1">
                <label className="block text-[11px] font-bold text-[#0F172A] mb-1">
                  Low Alert
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={ingThreshold}
                  onChange={(e) => setIngThreshold(e.target.value)}
                  placeholder="100"
                  className="w-full h-9 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] px-3 text-xs font-mono text-[#0F172A] focus:border-[#047857] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={ingBusy === 'create'}
                className="h-9 px-4 rounded-xl bg-[#047857] hover:brightness-95 text-white text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                + Add
              </button>
            </div>
          </form>

          {/* Raw Ingredients Stockroom */}
          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-5 shadow-sm overflow-x-auto">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3 mb-3">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-[#047857]" />
                <h2 className="text-base font-bold text-[#0F172A]">
                  Raw Ingredients Stockroom ({ingredients.length})
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-64">
                  <Search className="h-3.5 w-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={ingSearch}
                    onChange={(e) => setIngSearch(e.target.value)}
                    placeholder="Search ingredient..."
                    className="w-full h-9 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] focus:border-[#047857] focus:outline-none pl-8 pr-3 text-xs text-[#0F172A]"
                  />
                </div>
                {ingredients.some((i) => i.isExpired) && (
                <button
                  type="button"
                  onClick={async () => {
                    const expiredList = ingredients.filter((i) => i.isExpired);
                    for (const expIng of expiredList) {
                      await deletePosIngredient(expIng._id).catch(() => {});
                    }
                    showSuccess(`Removed ${expiredList.length} expired ingredient(s) from inventory.`);
                    await loadIngredients();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove All Expired ({ingredients.filter((i) => i.isExpired).length})</span>
                </button>
              )}
              </div>
            </div>
            {ingredients.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#475569]">No ingredients added yet.</p>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[10px] font-bold uppercase text-[#475569]">
                    <th className="py-2 pr-3">Ingredient</th>
                    <th className="py-2 px-3">Available</th>
                    <th className="py-2 px-3">Purchase Cost</th>
                    <th className="py-2 px-3">Expiry Date</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3">Restock (Qty / ₹ / Expiry)</th>
                    <th className="py-2 pl-3 text-right">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]/70">
                  {ingredients
                    .filter((ing) => {
                      const q = ingSearch.trim().toLowerCase();
                      if (!q) return true;
                      return `${ing.name || ''} ${ing.unit || ''}`.toLowerCase().includes(q);
                    })
                    .map((ing) => {
                    const status = ing.isExpired
                      ? 'expired'
                      : ing.stockStatus ||
                        (ing.currentStock <= 0
                          ? 'out_of_stock'
                          : ing.currentStock <= ing.lowStockThreshold
                            ? 'low_stock'
                            : 'in_stock');
                    return (
                      <tr key={ing._id} className={ing.isExpired ? 'bg-red-50/60' : ''}>
                        <td className="py-2.5 pr-3 font-bold text-[#0F172A]">{ing.name}</td>
                        <td className="py-2.5 px-3 font-mono font-bold">
                          {ing.isExpired ? '0' : ing.currentStock} {ing.unit}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-[#0F172A]">
                          {formatINR(ing.purchaseCost || 0)}
                        </td>
                        <td className="py-2.5 px-3 text-[11px]">
                          {ing.expiryDate ? (
                            <span className={ing.isExpired ? 'font-bold text-red-600' : 'text-[#475569]'}>
                              {new Date(ing.expiryDate).toLocaleDateString('en-IN')}
                            </span>
                          ) : (
                            <span className="text-gray-400">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                              status === 'expired'
                                ? 'bg-red-600 text-white border-red-700'
                                : status === 'out_of_stock'
                                  ? 'bg-red-50 text-[#EF4444] border-red-200'
                                  : status === 'low_stock'
                                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            {status === 'expired' ? 'Expired' : status.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="inline-flex flex-wrap items-center gap-1.5">
                            <input
                              type="number"
                              min="0.01"
                              step="any"
                              value={restockDrafts[ing._id] ?? ''}
                              onChange={(e) =>
                                setRestockDrafts((prev) => ({
                                  ...prev,
                                  [ing._id]: e.target.value,
                                }))
                              }
                              placeholder={`+ ${ing.unit}`}
                              className="w-20 h-8 rounded-lg bg-[#FAFAFC] border border-[#E2E8F0] px-2 font-mono text-xs"
                            />
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={restockCostDrafts[ing._id] ?? ''}
                              onChange={(e) =>
                                setRestockCostDrafts((prev) => ({
                                  ...prev,
                                  [ing._id]: e.target.value,
                                }))
                              }
                              placeholder="₹ Cost"
                              className="w-20 h-8 rounded-lg bg-[#FAFAFC] border border-[#E2E8F0] px-2 font-mono text-xs"
                            />
                            <input
                              type="date"
                              value={restockExpiryDrafts[ing._id] ?? ''}
                              onChange={(e) =>
                                setRestockExpiryDrafts((prev) => ({
                                  ...prev,
                                  [ing._id]: e.target.value,
                                }))
                              }
                              className="h-8 rounded-lg bg-[#FAFAFC] border border-[#E2E8F0] px-2 text-[11px]"
                            />
                            <button
                              type="button"
                              disabled={ingBusy === `restock:${ing._id}`}
                              onClick={() => handleRestockIngredient(ing)}
                              className="h-8 px-2.5 rounded-lg bg-[#ECFDF5] text-[#047857] font-bold cursor-pointer"
                            >
                              + Add
                            </button>
                          </div>
                        </td>
                        <td className="py-2.5 pl-3 text-right">
                          <button
                            type="button"
                            disabled={ingBusy === `delete:${ing._id}`}
                            onClick={() => handleDeleteIngredient(ing)}
                            className="h-8 px-2 rounded-lg border border-red-200 text-[#EF4444] hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      ) : posTab === 'recipes' ? (
        <div className="space-y-6">
          {/* Product Recipes Grid (Matches Shop Owner SE POS 1:1) */}
          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-5 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#E2E8F0] pb-3">
              <div className="flex items-center gap-2">
                <ChefHat className="h-4 w-4 text-[#047857]" />
                <h2 className="text-base font-bold text-[#0F172A]">
                  Product Recipes (Component Deduction per Unit Ordered)
                </h2>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="h-3.5 w-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={recipeSearch}
                  onChange={(e) => setRecipeSearch(e.target.value)}
                  placeholder="Search product for recipe..."
                  className="w-full h-9 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] focus:border-[#047857] focus:outline-none pl-8 pr-3 text-xs text-[#0F172A]"
                />
              </div>
            </div>

            {ingredients.length === 0 && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs font-semibold text-amber-800 flex flex-wrap items-center justify-between gap-2">
                <span>
                  Inventory has no ingredients yet. Please add ingredients in Inventory first — recipes can only be set using ingredients available in your inventory.
                </span>
                <button
                  type="button"
                  onClick={() => setPosTab('inventory')}
                  className="px-3 py-1 rounded-lg bg-[#047857] text-white text-xs font-bold cursor-pointer"
                >
                  Go to Inventory
                </button>
              </div>
            )}

            {!recipeSearch.trim() && recipeStep === 'categories' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#0F172A]">Select Category</h3>
                    <p className="text-xs text-[#475569]">
                      Choose a category first, then Veg or Non-Veg to set recipes
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-[#ECFDF5] border border-[#047857]/30 text-[11px] font-bold text-[#0F172A]">
                    {categories.filter((c) => c !== 'All' && c.trim().toLowerCase() !== 'planet sodas').length} Categories
                  </span>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
                  {categories
                    .filter((c) => c !== 'All' && c.trim().toLowerCase() !== 'planet sodas')
                    .map((category) => {
                      const count = categoryCounts.get(category) ?? 0;
                      return (
                        <button
                          key={category}
                          type="button"
                          onClick={() => {
                            const catItems = recipeProducts.filter(
                              (rp) =>
                                String(rp.category || '').toLowerCase() === category.toLowerCase() ||
                                (category.toLowerCase() === 'mrp items' &&
                                  String(rp.parentCategory || '').toLowerCase() === 'mrp items')
                            );
                            const hasVeg = catItems.some((rp) => !isNonVegProduct(rp));
                            const hasNonVeg = catItems.some((rp) => isNonVegProduct(rp));
                            setRecipeCategory(category);
                            setRecipeMrpSubcategory('all');
                            if (hasVeg && hasNonVeg) {
                              setRecipeDietFilter('all');
                              setRecipeStep('diet');
                            } else {
                              setRecipeDietFilter(hasNonVeg ? 'non_veg' : 'veg');
                              setRecipeStep('products');
                            }
                          }}
                          className="rounded-2xl bg-[#FAFAFC] border border-[#E2E8F0] hover:border-[#047857] hover:bg-white active:scale-[0.98] p-4 text-left shadow-sm transition-all flex flex-col justify-between gap-2.5 min-h-[112px] cursor-pointer"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="h-12 w-12 rounded-xl overflow-hidden bg-white border border-[#E2E8F0] shrink-0">
                              <ProductImage
                                src={
                                  recipeProducts.find(
                                    (rp) =>
                                      (String(rp.category || '').toLowerCase() === category.toLowerCase() ||
                                        (category.toLowerCase() === 'mrp items' &&
                                          String(rp.parentCategory || '').toLowerCase() === 'mrp items')) &&
                                      rp.image
                                  )?.image
                                }
                                alt={category}
                                className="h-full w-full"
                              />
                            </div>
                            <ChevronRight className="h-4 w-4 text-[#047857] shrink-0 mt-0.5" />
                          </div>
                          <div>
                            <span className="block text-sm font-extrabold text-[#0F172A] leading-snug">
                              {category}
                            </span>
                            <span className="inline-flex items-center mt-1.5 px-2.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#0F172A] text-[11px] font-bold">
                              {count} {count === 1 ? 'item' : 'items'}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                </div>
              </div>
            ) : !recipeSearch.trim() && recipeStep === 'diet' ? (
              (() => {
                const vegCount = recipeCategoryProducts.filter((rp) => !isNonVegProduct(rp)).length;
                const nonVegCount = recipeCategoryProducts.filter((rp) => isNonVegProduct(rp)).length;
                return (
                  <div className="space-y-4">
                    <div className="rounded-2xl bg-[#FAFAFC] border border-[#E2E8F0] p-3.5 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setRecipeStep('categories')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#E2E8F0] text-xs font-bold text-[#0F172A] hover:border-[#047857] cursor-pointer"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        <span>Categories</span>
                      </button>
                      <span className="text-sm font-extrabold text-[#0F172A]">{recipeCategory}</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <button
                        type="button"
                        onClick={() => {
                          setRecipeDietFilter('veg');
                          setRecipeStep('products');
                        }}
                        className="rounded-2xl bg-white border-2 border-[#16A34A]/30 hover:border-[#16A34A] active:scale-[0.98] p-6 text-left shadow-sm flex flex-col justify-between min-h-[120px] cursor-pointer"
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
                          setRecipeDietFilter('non_veg');
                          setRecipeStep('products');
                        }}
                        className="rounded-2xl bg-white border-2 border-red-500/30 hover:border-red-600 active:scale-[0.98] p-6 text-left shadow-sm flex flex-col justify-between min-h-[120px] cursor-pointer"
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
                const vegCount = recipeCategoryProducts.filter((rp) => !isNonVegProduct(rp)).length;
                const nonVegCount = recipeCategoryProducts.filter((rp) => isNonVegProduct(rp)).length;
                return (
                  <div className="space-y-4">
                    {!recipeSearch.trim() && (
                      <div className="rounded-2xl bg-[#FAFAFC] border border-[#E2E8F0] p-3.5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setRecipeStep('categories')}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#E2E8F0] text-xs font-bold text-[#0F172A] hover:border-[#047857] cursor-pointer"
                            >
                              <ArrowLeft className="h-3.5 w-3.5" />
                              <span>Categories</span>
                            </button>
                            <span className="text-sm font-extrabold text-[#0F172A]">
                              {recipeCategory}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setRecipeDietFilter('all')}
                              className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                                recipeDietFilter === 'all'
                                  ? 'bg-[#0F172A] text-white border-[#0F172A]'
                                  : 'bg-white text-[#0F172A] border-[#E2E8F0]'
                              }`}
                            >
                              All ({recipeCategoryProducts.length})
                            </button>
                            {vegCount > 0 && (
                              <button
                                type="button"
                                onClick={() => setRecipeDietFilter('veg')}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                                  recipeDietFilter === 'veg'
                                    ? 'bg-[#047857] text-white border-[#047857]'
                                    : 'bg-white text-[#0F172A] border-[#E2E8F0]'
                                }`}
                              >
                                <span className="h-2.5 w-2.5 rounded-sm border border-current flex items-center justify-center bg-white">
                                  <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
                                </span>
                                <span>Veg ({vegCount})</span>
                              </button>
                            )}
                            {nonVegCount > 0 && (
                              <button
                                type="button"
                                onClick={() => setRecipeDietFilter('non_veg')}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                                  recipeDietFilter === 'non_veg'
                                    ? 'bg-red-600 text-white border-red-600'
                                    : 'bg-white text-[#0F172A] border-[#E2E8F0]'
                                }`}
                              >
                                <span className="h-2.5 w-2.5 rounded-sm border border-current flex items-center justify-center bg-white">
                                  <span className="h-1.5 w-1.5 rounded-full bg-red-600" />
                                </span>
                                <span>Non-Veg ({nonVegCount})</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {recipeCategory.toLowerCase() === 'mrp items' && (
                          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E2E8F0]">
                            <button
                              type="button"
                              onClick={() => setRecipeMrpSubcategory('all')}
                              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                                recipeMrpSubcategory === 'all'
                                  ? 'bg-[#0F172A] text-white border-[#0F172A]'
                                  : 'bg-white text-[#0F172A] border-[#E2E8F0] hover:border-[#047857]/40'
                              }`}
                            >
                              All MRP
                            </button>
                            {MRP_SUBCATEGORIES.map((sub) => (
                              <button
                                key={sub.key}
                                type="button"
                                onClick={() => setRecipeMrpSubcategory(sub.key)}
                                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                                  recipeMrpSubcategory === sub.key
                                    ? 'bg-[#047857] text-white border-[#047857] shadow-sm'
                                    : 'bg-white text-[#0F172A] border-[#E2E8F0] hover:border-[#047857]/40'
                                }`}
                              >
                                {sub.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                      {filteredRecipeProducts.map((rp) => (
                        <div
                          key={rp.productId}
                          className="rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] p-3.5 flex items-stretch gap-3.5"
                        >
                          {/* Left: Product Image */}
                          <div className="h-20 w-20 rounded-xl overflow-hidden bg-white border border-[#E2E8F0] shrink-0 self-start">
                            <ProductImage
                              src={rp.image}
                              alt={rp.name}
                              className="h-full w-full"
                            />
                          </div>

                          {/* Right: Product Name, Ingredients & Set Recipe Button */}
                          <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
                            <div>
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="text-sm font-extrabold text-[#0F172A] leading-snug line-clamp-2">
                                    {rp.name}
                                  </p>
                                  <p className="text-[11px] text-[#475569] truncate">{rp.category}</p>
                                </div>
                                {rp.hasRecipe && (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border bg-white text-[#0F172A] border-[#E2E8F0] shrink-0">
                                    Makeable: {rp.maxMakeableUnits}
                                  </span>
                                )}
                              </div>
                              <div className="mt-2 space-y-1 text-xs">
                                {!rp.recipe?.ingredients?.length ? (
                                  <p className="text-[11px] text-[#475569]">No recipe configured yet.</p>
                                ) : (
                                  rp.recipe.ingredients.map((line) => (
                                    <div key={line.ingredientId} className="flex justify-between gap-2">
                                      <span className="truncate">
                                        {line.ingredientName}
                                        {line.isOptional && (
                                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-bold">
                                            Optional
                                          </span>
                                        )}
                                      </span>
                                      <span className="font-mono font-bold text-[#047857] shrink-0">
                                        {line.quantityPerUnit} {line.unit}
                                      </span>
                                    </div>
                                  ))
                                )}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={ingredients.length === 0 && !rp.hasRecipe}
                              title={
                                ingredients.length === 0 && !rp.hasRecipe
                                  ? 'Add ingredients to inventory first'
                                  : 'Set recipe from inventory ingredients'
                              }
                              onClick={() => openRecipeEditor(rp)}
                              className="h-8 w-full rounded-lg bg-[#0F172A] hover:bg-[#047857] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                            >
                              {rp.hasRecipe ? 'Edit Recipe' : '+ Set Recipe'}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()
            )}
          </div>
        </div>
      ) : (
      /* SE POS 2-Column Layout: Catalog Left (2 cols) + Current Bill Right (1 col) */
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        {/* Mobile PWA Flow (< xl): Categories -> Veg/Non-Veg Products -> Checkout Bill */}
        {mobileStep !== 'bill' && (
          <div className="xl:hidden space-y-4">
            {mobileStep === 'categories' ? (
              <div className="space-y-3">
                <Link
                  to="/customer/orders"
                  className="w-full rounded-2xl bg-white border border-[#E2E8F0] hover:border-[#047857] active:scale-[0.99] p-4 shadow-sm flex items-center justify-between gap-3 transition-all"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-10 w-10 rounded-xl bg-[#ECFDF5] text-[#047857] flex items-center justify-center shrink-0">
                      <ClipboardList className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-[#0F172A]">Billing History</p>
                      <p className="text-xs text-[#475569] truncate">
                        View past bills, tokens &amp; reprint receipts
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-[#047857] shrink-0" />
                </Link>

                <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-sm">
                  <h2 className="text-base font-extrabold text-[#0F172A]">Select Category</h2>
                  <p className="text-xs text-[#475569] mt-0.5">
                    Tap a category to browse Veg &amp; Non-Veg products.
                  </p>
                </div>

                {loading ? (
                  <div className="grid grid-cols-2 gap-3">
                    {[1, 2, 3, 4, 5, 6].map((sk) => (
                      <div
                        key={sk}
                        className="h-24 rounded-2xl bg-white border border-[#E2E8F0] animate-pulse"
                      />
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    {categories
                      .filter((c) => c !== 'All')
                      .map((category) => {
                        const count = categoryCounts.get(category) ?? 0;
                        const catSample = products.find(
                          (p) =>
                            (String(p.category || '').toLowerCase() === category.toLowerCase() ||
                              (category.toLowerCase() === 'mrp items' &&
                                String(p.parentCategory || '').toLowerCase() === 'mrp items')) &&
                            p.image
                        );
                        return (
                          <button
                            key={category}
                            type="button"
                            onClick={() => {
                              const catItems = products.filter(
                                (p) =>
                                  String(p.category || '').toLowerCase() === category.toLowerCase() ||
                                  (category.toLowerCase() === 'mrp items' &&
                                    String(p.parentCategory || '').toLowerCase() === 'mrp items')
                              );
                              const hasVeg = catItems.some((p) => !isNonVegProduct(p));
                              const hasNonVeg = catItems.some((p) => isNonVegProduct(p));
                              setSelectedCategory(category);
                              setMrpSubcategory('all');
                              setSearch('');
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
                                  src={catSample?.image}
                                  alt={category}
                                  className="h-full w-full"
                                />
                              </div>
                              <ChevronRight className="h-4 w-4 text-[#047857] shrink-0 mt-0.5" />
                            </div>
                            <div>
                              <span className="block text-sm font-extrabold text-[#0F172A] leading-snug">
                                {category}
                              </span>
                              <span className="inline-flex items-center mt-1.5 px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#0F172A] text-[11px] font-bold">
                                {count} {count === 1 ? 'item' : 'items'}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                  </div>
                )}
              </div>
            ) : mobileStep === 'diet' ? (
              (() => {
                const vegCount = filteredProducts.filter((p) => !isNonVegProduct(p)).length;
                const nonVegCount = filteredProducts.filter((p) => isNonVegProduct(p)).length;
                return (
                  <div className="space-y-4">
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

                    <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-sm">
                      <h2 className="text-base font-extrabold text-[#0F172A]">Select Type</h2>
                      <p className="text-xs text-[#475569] mt-0.5">
                        Choose Veg or Non-Veg in {selectedCategory}.
                      </p>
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
                const vegProducts = filteredProducts.filter((p) => !isNonVegProduct(p));
                const nonVegProducts = filteredProducts.filter((p) => isNonVegProduct(p));
                const renderMobileProductCard = (product) => (
                  <ProductCard
                    key={product._id}
                    product={product}
                    qty={quantities[product._id] || 0}
                    onChangeQty={handleQtyChange}
                    sodaVariant={sodaVariants[product._id] || 'regular'}
                    onChangeSodaVariant={(id, variant) =>
                      setSodaVariants((prev) => ({ ...prev, [id]: variant }))
                    }
                    recipeStatus={
                      ingData?.products?.find(
                        (p) => String(p._id || p.productId) === String(product._id)
                      )?.ingredientStockStatus || null
                    }
                    makeableUnits={makeableUnitsByProductId.get(String(product._id)) ?? null}
                    hasExpiredIngredient={Boolean(
                      ingData?.products?.find(
                        (p) => String(p._id || p.productId) === String(product._id)
                      )?.hasExpiredIngredient
                    )}
                  />
                );

                return (
                  <div className="space-y-4">
                    <div className="rounded-2xl bg-white border border-[#E2E8F0] p-3.5 shadow-sm space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setMobileStep('categories');
                            setSearch('');
                          }}
                          className="inline-flex items-center gap-2.5 px-6 py-3.5 min-h-[48px] rounded-2xl bg-red-600 hover:bg-red-700 text-base font-extrabold text-white shadow-md cursor-pointer"
                        >
                          <ArrowLeft className="h-5 w-5" />
                          <span>Categories</span>
                        </button>
                        <span className="text-sm font-extrabold text-[#0F172A] truncate">
                          {selectedCategory}
                        </span>
                      </div>

                      <div className="relative">
                        <Search className="h-4 w-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                          placeholder={`Search in ${selectedCategory}...`}
                          className="w-full rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] focus:border-[#047857] focus:outline-none pl-10 pr-4 py-2 text-sm text-[#0F172A]"
                        />
                      </div>

                      {/* MRP Items Subcategories (Water Bottles, Sodas, Kulfi) */}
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

                      {/* Veg / Non-Veg Filter Pills */}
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
                          All ({filteredProducts.length})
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
                          <span>Veg ({vegProducts.length})</span>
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
                          <span>Non-Veg ({nonVegProducts.length})</span>
                        </button>
                      </div>
                    </div>

                    {filteredProducts.length === 0 ? (
                      <div className="rounded-2xl bg-white border border-[#E2E8F0] p-8 text-center shadow-sm">
                        <p className="text-sm font-bold text-[#0F172A]">No products found</p>
                      </div>
                    ) : (
                      <div className="space-y-5">
                        {(mobileDietFilter === 'all' || mobileDietFilter === 'veg') && (
                          <div className="space-y-2.5">
                            <div className="flex items-center gap-2 px-1">
                              <span className="h-3.5 w-3.5 rounded-sm border border-[#16A34A] flex items-center justify-center bg-white">
                                <span className="h-2 w-2 rounded-full bg-[#16A34A]" />
                              </span>
                              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A]">
                                Veg ({vegProducts.length})
                              </h3>
                            </div>
                            {vegProducts.length === 0 ? (
                              <p className="text-xs text-[#475569] bg-white border border-[#E2E8F0] rounded-xl p-4">
                                No Veg items in this category.
                              </p>
                            ) : (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {vegProducts.map(renderMobileProductCard)}
                              </div>
                            )}
                          </div>
                        )}

                        {(mobileDietFilter === 'all' || mobileDietFilter === 'non_veg') && (
                          <div className="space-y-2.5">
                            <div className="flex items-center gap-2 px-1">
                              <span className="h-3.5 w-3.5 rounded-sm border border-red-600 flex items-center justify-center bg-white">
                                <span className="h-2 w-2 rounded-full bg-red-600" />
                              </span>
                              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A]">
                                Non-Veg ({nonVegProducts.length})
                              </h3>
                            </div>
                            {nonVegProducts.length === 0 ? (
                              <p className="text-xs text-[#475569] bg-white border border-[#E2E8F0] rounded-xl p-4">
                                No Non-Veg items in this category.
                              </p>
                            ) : (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {nonVegProducts.map(renderMobileProductCard)}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()
            )}
          </div>
        )}

        {/* Desktop Left: Search, Category -> Veg/Non-Veg -> Products */}
        <div className="hidden xl:block xl:col-span-2 space-y-4">
          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-sm">
            <div className="relative">
              <Search className="h-4 w-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search item name, SKU, or category..."
                className="w-full rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] focus:border-[#047857] focus:ring-2 focus:ring-[#047857]/15 focus:outline-none pl-10 pr-4 py-2 text-sm text-[#0F172A] placeholder:text-gray-400"
              />
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {[1, 2, 3, 4, 5, 6].map((skeleton) => (
                <div
                  key={skeleton}
                  className="h-28 rounded-2xl bg-white border border-[#E2E8F0] animate-pulse"
                />
              ))}
            </div>
          ) : !search.trim() && desktopStep === 'categories' ? (
            <div className="space-y-3">
              <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-sm">
                <h2 className="text-base font-extrabold text-[#0F172A]">Select Category</h2>
                <p className="text-xs text-[#475569] mt-0.5">
                  Choose a category first, then Veg or Non-Veg to add items to the bill.
                </p>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
                {categories
                  .filter((c) => c !== 'All')
                  .map((category) => {
                    const count = categoryCounts.get(category) ?? 0;
                    return (
                      <button
                        key={category}
                        type="button"
                        onClick={() => {
                          const catItems = products.filter(
                            (p) =>
                              String(p.category || '').toLowerCase() === category.toLowerCase() ||
                              (category.toLowerCase() === 'mrp items' &&
                                String(p.parentCategory || '').toLowerCase() === 'mrp items')
                          );
                          const hasVeg = catItems.some((p) => !isNonVegProduct(p));
                          const hasNonVeg = catItems.some((p) => isNonVegProduct(p));
                          setSelectedCategory(category);
                          setMrpSubcategory('all');
                          if (hasVeg && hasNonVeg) {
                            setDesktopDietFilter('all');
                            setDesktopStep('diet');
                          } else {
                            setDesktopDietFilter(hasNonVeg ? 'non_veg' : 'veg');
                            setDesktopStep('products');
                          }
                        }}
                        className="rounded-2xl bg-white border border-[#E2E8F0] hover:border-[#047857] active:scale-[0.98] p-4 text-left shadow-sm transition-all flex flex-col justify-between gap-2.5 min-h-[112px] cursor-pointer"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="h-12 w-12 rounded-xl overflow-hidden bg-[#FAFAFC] border border-[#E2E8F0] shrink-0">
                            <ProductImage
                              src={
                                products.find(
                                  (p) =>
                                    (String(p.category || '').toLowerCase() === category.toLowerCase() ||
                                      (category.toLowerCase() === 'mrp items' &&
                                        String(p.parentCategory || '').toLowerCase() === 'mrp items')) &&
                                    p.image
                                )?.image
                              }
                              alt={category}
                              className="h-full w-full"
                            />
                          </div>
                          <ChevronRight className="h-4 w-4 text-[#047857] shrink-0 mt-0.5" />
                        </div>
                        <div>
                          <span className="block text-sm font-extrabold text-[#0F172A] leading-snug">
                            {category}
                          </span>
                          <span className="inline-flex items-center mt-1.5 px-2.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#0F172A] text-[11px] font-bold">
                            {count} {count === 1 ? 'item' : 'items'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
              </div>
            </div>
          ) : !search.trim() && desktopStep === 'diet' ? (
            (() => {
              const vegCount = filteredProducts.filter((p) => !isNonVegProduct(p)).length;
              const nonVegCount = filteredProducts.filter((p) => isNonVegProduct(p)).length;
              return (
                <div className="space-y-4">
                  <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-sm flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setDesktopStep('categories')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] text-xs font-bold text-[#0F172A] hover:border-[#047857] cursor-pointer"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>Categories</span>
                    </button>
                    <span className="text-sm font-extrabold text-[#0F172A]">{selectedCategory}</span>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <button
                      type="button"
                      onClick={() => {
                        setDesktopDietFilter('veg');
                        setDesktopStep('products');
                      }}
                      className="rounded-2xl bg-white border-2 border-[#16A34A]/30 hover:border-[#16A34A] active:scale-[0.98] p-6 text-left shadow-sm flex flex-col justify-between min-h-[130px] cursor-pointer"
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
                        setDesktopDietFilter('non_veg');
                        setDesktopStep('products');
                      }}
                      className="rounded-2xl bg-white border-2 border-red-500/30 hover:border-red-600 active:scale-[0.98] p-6 text-left shadow-sm flex flex-col justify-between min-h-[130px] cursor-pointer"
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
              const vegCount = filteredProducts.filter((p) => !isNonVegProduct(p)).length;
              const nonVegCount = filteredProducts.filter((p) => isNonVegProduct(p)).length;
              const desktopProducts = filteredProducts.filter((p) => {
                if (search.trim()) return true;
                if (desktopDietFilter === 'veg') return !isNonVegProduct(p);
                if (desktopDietFilter === 'non_veg') return isNonVegProduct(p);
                return true;
              });
              return (
                <div className="space-y-4">
                  {!search.trim() && (
                    <div className="rounded-2xl bg-white border border-[#E2E8F0] p-3.5 shadow-sm space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setDesktopStep('categories')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] text-xs font-bold text-[#0F172A] hover:border-[#047857] cursor-pointer"
                          >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            <span>Categories</span>
                          </button>
                          <span className="text-sm font-extrabold text-[#0F172A]">
                            {selectedCategory}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setDesktopDietFilter('all')}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                              desktopDietFilter === 'all'
                                ? 'bg-[#0F172A] text-white border-[#0F172A]'
                                : 'bg-[#FAFAFC] text-[#0F172A] border-[#E2E8F0]'
                            }`}
                          >
                            All ({filteredProducts.length})
                          </button>
                          {vegCount > 0 && (
                            <button
                              type="button"
                              onClick={() => setDesktopDietFilter('veg')}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                                desktopDietFilter === 'veg'
                                  ? 'bg-[#047857] text-white border-[#047857]'
                                  : 'bg-[#FAFAFC] text-[#0F172A] border-[#E2E8F0]'
                              }`}
                            >
                              <span className="h-2.5 w-2.5 rounded-sm border border-current flex items-center justify-center bg-white">
                                <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
                              </span>
                              <span>Veg ({vegCount})</span>
                            </button>
                          )}
                          {nonVegCount > 0 && (
                            <button
                              type="button"
                              onClick={() => setDesktopDietFilter('non_veg')}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                                desktopDietFilter === 'non_veg'
                                  ? 'bg-red-600 text-white border-red-600'
                                  : 'bg-[#FAFAFC] text-[#0F172A] border-[#E2E8F0]'
                              }`}
                            >
                              <span className="h-2.5 w-2.5 rounded-sm border border-current flex items-center justify-center bg-white">
                                <span className="h-1.5 w-1.5 rounded-full bg-red-600" />
                              </span>
                              <span>Non-Veg ({nonVegCount})</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {selectedCategory.toLowerCase() === 'mrp items' && (
                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#F3F4F6]">
                          <button
                            type="button"
                            onClick={() => setMrpSubcategory('all')}
                            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                              mrpSubcategory === 'all'
                                ? 'bg-[#0F172A] text-white border-[#0F172A]'
                                : 'bg-[#FAFAFC] text-[#0F172A] border-[#E2E8F0] hover:border-[#047857]/40'
                            }`}
                          >
                            All MRP
                          </button>
                          {MRP_SUBCATEGORIES.map((sub) => (
                            <button
                              key={sub.key}
                              type="button"
                              onClick={() => setMrpSubcategory(sub.key)}
                              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                                mrpSubcategory === sub.key
                                  ? 'bg-[#047857] text-white border-[#047857] shadow-sm'
                                  : 'bg-[#FAFAFC] text-[#0F172A] border-[#E2E8F0] hover:border-[#047857]/40'
                              }`}
                            >
                              {sub.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {desktopProducts.length === 0 ? (
                    <div className="rounded-2xl bg-white border border-[#E2E8F0] p-10 text-center shadow-sm">
                      <p className="text-base font-bold text-[#0F172A]">No products found</p>
                      <p className="text-sm text-[#475569] mt-1">
                        Try clearing your search filter or check back once stock is active.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {desktopProducts.map((product) => (
                        <ProductCard
                          key={product._id}
                          product={product}
                          qty={quantities[product._id] || 0}
                          onChangeQty={handleQtyChange}
                          sodaVariant={sodaVariants[product._id] || 'regular'}
                          onChangeSodaVariant={(id, variant) =>
                            setSodaVariants((prev) => ({ ...prev, [id]: variant }))
                          }
                          recipeStatus={
                            ingData?.products?.find(
                              (p) => String(p._id || p.productId) === String(product._id)
                            )?.ingredientStockStatus || null
                          }
                          makeableUnits={makeableUnitsByProductId.get(String(product._id)) ?? null}
                          hasExpiredIngredient={Boolean(
                            ingData?.products?.find(
                              (p) => String(p._id || p.productId) === String(product._id)
                            )?.hasExpiredIngredient
                          )}
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })()
          )}
        </div>

        {/* Right: Current Counter POS Bill */}
        <div
          id="counter-pos-bill"
          className={`space-y-6 xl:sticky xl:top-4 scroll-mt-4 ${
            mobileStep === 'bill' ? 'block' : 'hidden xl:block'
          }`}
        >
          <div className="xl:hidden flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setMobileStep('products')}
              className="inline-flex items-center gap-2.5 px-6 py-3.5 min-h-[48px] rounded-2xl bg-red-600 hover:bg-red-700 text-base font-extrabold text-white shadow-md cursor-pointer"
            >
              <ArrowLeft className="h-5 w-5" />
              <span>Add More Items</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileStep('categories')}
              className="px-3 py-1.5 rounded-xl bg-white border border-[#E2E8F0] text-xs font-bold text-[#475569] shadow-sm cursor-pointer"
            >
              All Categories
            </button>
          </div>
          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
              <div className="flex items-center gap-2">
                <Receipt className="h-4 w-4 text-[#047857]" />
                <h2 className="text-sm font-extrabold text-[#0F172A]">Current Snack Exchange POS Bill</h2>
              </div>
              {selectedItems.length > 0 && (
                <button
                  type="button"
                  disabled={submittingBill}
                  onClick={() => {
                    setQuantities({});
                    setSodaVariants({});
                    setDiscountAmount('0');
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-red-600 hover:bg-red-50 cursor-pointer disabled:opacity-45"
                >
                  <Trash2 className="h-3 w-3" />
                  Clear
                </button>
              )}
            </div>

            {/* Customer Info */}
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder={
                  fulfillmentMode === 'online_delivery'
                    ? 'Delivery Customer'
                    : 'Walk-in Customer'
                }
                className="h-9 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] px-3 text-xs text-[#0F172A] focus:border-[#047857] focus:outline-none"
              />
              <input
                type="text"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="Phone (Optional)"
                className="h-9 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] px-3 text-xs text-[#0F172A] focus:border-[#047857] focus:outline-none"
              />
            </div>

            {/* Cart Items List */}
            {selectedItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E2E8F0] bg-[#FAFAFC] px-4 py-6 text-center text-xs text-[#475569]">
                Tap <strong>+</strong> on any item on the left to add it to this bill.
              </div>
            ) : (
              <div className="max-h-64 overflow-y-auto divide-y divide-[#F3F4F6] pr-1">
                {selectedItems.map(({ product, quantity, unitPrice, displayName, lineTotal }) => {
                  const isPlanetSoda =
                    product.inventoryMode === 'soda_tank' ||
                    String(product.category || '').trim().toLowerCase() === 'planet sodas';
                  const avail = Math.max(
                    0,
                    Number(product.stock?.availableStock ?? product.availableStock ?? 0)
                  );
                  return (
                    <div
                      key={product._id}
                      className="py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-[#0F172A] truncate">{displayName}</p>
                        <p className="text-[11px] font-mono text-[#475569]">
                          {formatINR(unitPrice)} × {quantity}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="inline-flex items-center rounded-xl border border-[#E2E8F0] bg-[#FAFAFC] overflow-hidden">
                          <button
                            type="button"
                            onClick={() => handleQtyChange(product._id, Math.max(0, quantity - 1))}
                            className="h-9 w-9 flex items-center justify-center text-base font-extrabold text-[#0F172A] hover:bg-gray-200/60 cursor-pointer"
                          >
                            -
                          </button>
                          <span className="w-8 text-center text-xs font-extrabold font-mono">
                            {quantity}
                          </span>
                          <button
                            type="button"
                            disabled={isPlanetSoda && quantity >= avail}
                            onClick={() => handleQtyChange(product._id, quantity + 1)}
                            className="h-9 w-9 flex items-center justify-center text-base font-extrabold text-[#047857] hover:bg-[#ECFDF5] disabled:opacity-40 cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                        <span className="w-14 text-right text-xs font-bold font-mono text-[#0F172A]">
                          {formatINR(lineTotal)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Totals & Discount */}
            <div className="pt-3 border-t border-[#E2E8F0] space-y-2 text-xs">
              <div className="flex items-center justify-between text-[#475569]">
                <span>Subtotal ({totalBottles} items)</span>
                <span className="font-mono font-semibold text-[#0F172A]">
                  {formatINR(totalBillAmount)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#475569]">
                <span>Discount (₹)</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={discountAmount}
                  onChange={(e) => setDiscountAmount(e.target.value)}
                  className="h-7 w-20 rounded-lg bg-[#FAFAFC] border border-[#E2E8F0] px-2 text-right font-mono font-semibold text-[#0F172A] focus:border-[#047857] focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-[#E2E8F0]">
                <span className="text-sm font-extrabold text-[#0F172A]">Total</span>
                <span className="text-xl font-extrabold font-mono text-[#047857]">
                  {formatINR(grandTotal)}
                </span>
              </div>
            </div>

            {/* Fulfillment Mode: Walk-in vs Online Delivery */}
            <div className="grid grid-cols-2 gap-2">
              {[
                { key: 'walk_in', label: 'Walk-in Customer', icon: Store },
                { key: 'online_delivery', label: 'Online Delivery', icon: Truck },
              ].map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setFulfillmentMode(m.key)}
                    className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      fulfillmentMode === m.key
                        ? 'bg-[#047857] text-white border-[#047857] shadow-sm'
                        : 'bg-[#FAFAFC] text-[#475569] border-[#E2E8F0] hover:border-[#047857]/40'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Payment Method: Cash only on PWA (< xl), Cash / UPI / Card on Desktop */}
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-2">
              {[
                { key: 'counter_cash', label: 'Cash', icon: Banknote, desktopOnly: false },
                { key: 'upi', label: 'UPI', icon: Smartphone, desktopOnly: true },
                { key: 'card', label: 'Card', icon: CreditCard, desktopOnly: true },
              ].map((p) => {
                const Icon = p.icon;
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => setPaymentMethod(p.key)}
                    className={`${
                      p.desktopOnly ? 'hidden xl:inline-flex' : 'inline-flex'
                    } items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      paymentMethod === p.key
                        ? 'bg-[#0F172A] text-white border-[#0F172A] shadow-sm'
                        : 'bg-[#FAFAFC] text-[#475569] border-[#E2E8F0] hover:border-[#0F172A]/30'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{p.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={selectedItems.length === 0 || submittingBill}
              onClick={handleBuyNow}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-[#047857] to-[#047857] hover:brightness-95 text-sm font-extrabold text-white shadow-lg shadow-[#047857]/25 transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Zap className="h-4 w-4" />
              {submittingBill
                ? 'Generating Bill...'
                : `Complete Bill & Print Receipt (${formatINR(grandTotal)})`}
            </button>
          </div>
        </div>
      </div>
      )}

      {/* Instant Counter Bill Modal */}
      <OrderReceiptModal
        isOpen={Boolean(instantOrder)}
        order={instantOrder}
        onClose={() => setInstantOrder(null)}
        autoPrintBluetooth
        footerAction={
          <button
            type="button"
            onClick={() => {
              setInstantOrder(null);
              navigate('/customer/orders');
            }}
            className="px-4 py-2 rounded-xl bg-white hover:bg-gray-50 border border-[#E2E8F0] text-xs font-semibold text-[#0F172A] cursor-pointer"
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

      {/* Recipe Builder Modal (Matches Shop Owner SE POS 1:1) */}
      {recipeModal && (
        <div className="fixed inset-0 z-50 bg-[#0F172A]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white border border-[#E2E8F0] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0] bg-[#FAFAFC]">
              <div>
                <h2 className="text-base font-extrabold text-[#0F172A]">
                  Recipe Ingredients — {recipeModal.product.name}
                </h2>
                <p className="text-xs text-[#475569]">
                  Set exact ingredient quantities consumed per 1 unit ordered.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRecipeModal(null)}
                className="p-1.5 rounded-lg text-[#475569] hover:bg-gray-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveRecipe} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              {/* 2 Type Switcher: 1. Set Ingredients OR 2. Frozen Product */}
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() =>
                    setRecipeModal((prev) => (prev ? { ...prev, mode: 'ingredients' } : null))
                  }
                  className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    recipeModal.mode !== 'frozen'
                      ? 'bg-[#047857] text-white shadow-sm'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <ChefHat className="h-3.5 w-3.5" />
                  <span>1. Set Ingredients</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setRecipeModal((prev) => (prev ? { ...prev, mode: 'frozen' } : null))
                  }
                  className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    recipeModal.mode === 'frozen'
                      ? 'bg-[#0F172A] text-white shadow-sm'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <Snowflake className="h-3.5 w-3.5" />
                  <span>2. Frozen Product</span>
                </button>
              </div>

              {recipeModal.mode === 'frozen' ? (
                <div className="rounded-xl bg-[#F1F5F9] border border-[#047857]/25 p-4 space-y-3">
                  <p className="text-xs text-[#0F172A] leading-relaxed">
                    Enter the stock count for <strong>{recipeModal.product.name}</strong>. It will be
                    added directly to your synced <strong>Inventory</strong> and reduced automatically
                    each time the product is billed.
                  </p>
                  <div>
                    <label className="block text-xs font-bold text-[#0F172A] mb-1">
                      Stock Count to Store in Inventory (pcs)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      required
                      value={recipeModal.frozenCount ?? ''}
                      onChange={(e) =>
                        setRecipeModal((prev) =>
                          prev ? { ...prev, frozenCount: e.target.value } : null
                        )
                      }
                      placeholder="e.g. 25"
                      className="w-full h-10 rounded-xl bg-white border border-[#E2E8F0] px-3 text-sm font-mono font-bold text-[#0F172A] focus:border-[#047857] focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[#0F172A] mb-1">
                        Purchase Cost (₹, optional)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={recipeModal.frozenCost ?? ''}
                        onChange={(e) =>
                          setRecipeModal((prev) =>
                            prev ? { ...prev, frozenCost: e.target.value } : null
                          )
                        }
                        placeholder="e.g. 250"
                        className="w-full h-10 rounded-xl bg-white border border-[#E2E8F0] px-3 text-sm font-mono text-[#0F172A] focus:border-[#047857] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#0F172A] mb-1">
                        Expiry Date (optional)
                      </label>
                      <input
                        type="date"
                        value={recipeModal.frozenExpiry ?? ''}
                        onChange={(e) =>
                          setRecipeModal((prev) =>
                            prev ? { ...prev, frozenExpiry: e.target.value } : null
                          )
                        }
                        className="w-full h-10 rounded-xl bg-white border border-[#E2E8F0] px-3 text-sm text-[#0F172A] focus:border-[#047857] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                {recipeModal.lines.map((line, idx) => {
                  const selectedIng = ingredientById.get(String(line.ingredientId));
                  return (
                    <div
                      key={idx}
                      className="grid grid-cols-12 gap-2 items-center bg-[#FAFAFC] border border-[#E2E8F0] rounded-xl p-2.5"
                    >
                      <select
                        required
                        value={line.ingredientId}
                        onChange={(e) => {
                          const nextId = e.target.value;
                          const nextIng = ingredientById.get(String(nextId));
                          setRecipeModal((prev) => {
                            if (!prev) return null;
                            const nextLines = [...prev.lines];
                            nextLines[idx] = {
                              ...nextLines[idx],
                              ingredientId: nextId,
                              unit: nextIng?.unit || 'g',
                            };
                            return { ...prev, lines: nextLines };
                          });
                        }}
                        className="col-span-5 h-9 rounded-lg bg-white border border-[#E2E8F0] px-2.5 text-xs font-semibold"
                      >
                        <option value="">-- Select Ingredient --</option>
                        {ingredients.map((ing) => (
                          <option key={ing._id} value={ing._id}>
                            {ing.name} ({ing.currentStock} {ing.unit})
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min="0.001"
                        step="any"
                        required
                        value={line.quantityPerUnit}
                        onChange={(e) => {
                          const val = e.target.value;
                          setRecipeModal((prev) => {
                            if (!prev) return null;
                            const nextLines = [...prev.lines];
                            nextLines[idx] = { ...nextLines[idx], quantityPerUnit: val };
                            return { ...prev, lines: nextLines };
                          });
                        }}
                        placeholder="Qty e.g. 150"
                        className="col-span-2 h-9 rounded-lg bg-white border border-[#E2E8F0] px-2 text-xs font-mono"
                      />
                      <span className="col-span-2 text-xs font-mono font-bold text-[#475569] text-center">
                        {selectedIng?.unit || line.unit}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setRecipeModal((prev) => {
                            if (!prev) return null;
                            const nextLines = [...prev.lines];
                            nextLines[idx] = {
                              ...nextLines[idx],
                              isOptional: !nextLines[idx].isOptional,
                            };
                            return { ...prev, lines: nextLines };
                          })
                        }
                        title="Optional ingredients won't block making the product when out of stock"
                        className={`col-span-2 h-9 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                          line.isOptional
                            ? 'bg-amber-50 border-amber-300 text-amber-700'
                            : 'bg-white border-[#E2E8F0] text-[#475569] hover:text-[#0F172A]'
                        }`}
                      >
                        {line.isOptional ? 'Optional ✓' : 'Optional'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setRecipeModal((prev) =>
                            prev ? { ...prev, lines: prev.lines.filter((_, i) => i !== idx) } : null
                          )
                        }
                        className="col-span-1 h-9 rounded-lg bg-white border border-red-200 text-[#EF4444] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0]">
                {recipeModal.mode !== 'frozen' ? (
                  <button
                    type="button"
                    disabled={ingredients.length === 0}
                    onClick={() =>
                      setRecipeModal((prev) =>
                        prev
                          ? {
                              ...prev,
                              lines: [
                                ...prev.lines,
                                {
                                  ingredientId: ingredients[0]?._id || '',
                                  quantityPerUnit: '',
                                  unit: ingredients[0]?.unit || 'g',
                                  isOptional: false,
                                },
                              ],
                            }
                          : null
                      )
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#ECFDF5] text-[#047857] text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Ingredient Row</span>
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRecipeModal(null)}
                    className="px-4 py-1.5 rounded-xl bg-white border border-[#E2E8F0] text-xs font-bold text-[#0F172A] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={recipeSaving}
                    className="px-4 py-1.5 rounded-xl bg-[#047857] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    {recipeSaving
                      ? 'Saving...'
                      : recipeModal.mode === 'frozen'
                        ? 'Save Frozen Stock'
                        : 'Save Recipe'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Sticky Mobile Bill Bar (above bottom nav) */}
      {posTab === 'billing' && selectedItems.length > 0 && mobileStep !== 'bill' && (
        <div className="xl:hidden fixed bottom-[4.75rem] inset-x-3 z-30">
          <button
            type="button"
            onClick={() => {
              setMobileStep('bill');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#0F172A] text-white shadow-lg border border-[#047857]/40 cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-8 w-8 rounded-xl bg-[#047857] text-white flex items-center justify-center shrink-0">
                <Receipt className="h-4 w-4" />
              </div>
              <div className="text-left min-w-0">
                <p className="text-[11px] font-semibold text-white/80">
                  {totalBottles} {totalBottles === 1 ? 'item' : 'items'} in bill
                </p>
                <p className="text-sm font-extrabold font-mono text-white">
                  {formatINR(grandTotal)}
                </p>
              </div>
            </div>
            <span className="px-3 py-1.5 rounded-xl bg-[#047857] text-white text-xs font-extrabold shrink-0">
              View &amp; Checkout
            </span>
          </button>
        </div>
      )}
    </DashboardShell>
  );
}
