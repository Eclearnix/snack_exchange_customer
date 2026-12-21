import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  Boxes,
  ChefHat,
  ChevronRight,
  Edit3,
  Layers,
  Lock,
  Plus,
  Power,
  RefreshCw,
  Search,
  Snowflake,
  Trash2,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import DashboardShell from '../../layouts/DashboardShell';
import ProductImage from '../../components/products/ProductImage';
import ProductCardBackground from '../../components/products/ProductCardBackground';
import CounterProductFormModal from '../../components/products/CounterProductFormModal';
import { useSocket } from '../../hooks/useSocket';
import { useToast } from '../../hooks/useToast';
import {
  createCounterProduct,
  createPosIngredient,
  deactivateCounterProduct,
  deleteCounterProductPermanently,
  deletePosIngredient,
  getManageableProducts,
  getPosIngredientsOverview,
  savePosProductRecipe,
  stockInCounterProduct,
  updateCounterProduct,
  updateCounterProductInventory,
  updatePosIngredient,
} from '../../services/product.service';
import { formatINR } from '../../utils/currency';
import {
  getMrpSubcategory,
  isNonVegProduct,
  isSodaAddonOrReorderVariant,
  MRP_SUBCATEGORIES,
} from '../../utils/diet';
import { getPageCache, setPageCache } from '../../utils/pageCache';

export default function ManageProductsPage() {
  const cachedManage = useMemo(() => getPageCache('counter_manage_products'), []);
  const { socket, allowCounterProductManipulation } = useSocket();
  const { showError, showSuccess } = useToast();

  const [products, setProducts] = useState(() => cachedManage ?? []);
  const [loading, setLoading] = useState(() => !cachedManage);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [mobileStep, setMobileStep] = useState('categories'); // 'categories' | 'diet' | 'products'
  const [mobileDietFilter, setMobileDietFilter] = useState('all'); // 'all' | 'veg' | 'non_veg'
  const [mrpSubcategory, setMrpSubcategory] = useState('all'); // 'all' | 'water_bottles' | 'sodas' | 'kulfi'
  const [mobileFeature, setMobileFeature] = useState(null); // null | 'inventory' | 'recipes'
  const [ingData, setIngData] = useState({ ingredients: [], products: [] });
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
  const [recipeCategory, setRecipeCategory] = useState('All');
  const [recipeSearch, setRecipeSearch] = useState('');
  const [recipeModal, setRecipeModal] = useState(null); // { product, mode: 'ingredients'|'frozen', lines, frozenCount }
  const [recipeSaving, setRecipeSaving] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [deleteConfirmProduct, setDeleteConfirmProduct] = useState(null);
  const [busyId, setBusyId] = useState('');

  const loadProducts = useCallback(
    async ({ silent = false } = {}) => {
      if (!allowCounterProductManipulation) {
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      try {
        const res = await getManageableProducts();
        const nextProducts = res.data?.products || [];
        setProducts(nextProducts);
        setPageCache('counter_manage_products', nextProducts);
      } catch (err) {
        if (!silent) {
          showError(err.message, 'Failed to Load Drinks');
        }
      } finally {
        setLoading(false);
      }
    },
    [allowCounterProductManipulation, showError]
  );

  const loadIngredients = useCallback(async () => {
    try {
      const res = await getPosIngredientsOverview();
      const next = res?.data || { ingredients: [], products: [] };
      setIngData(next);
    } catch {
      // Keep existing state on transient error
    }
  }, []);

  useEffect(() => {
    loadProducts({ silent: Boolean(cachedManage) });
    loadIngredients();
  }, [loadProducts, loadIngredients, cachedManage]);

  useEffect(() => {
    const onPwaRefresh = () => {
      loadProducts({ silent: true });
      loadIngredients();
    };
    window.addEventListener('se:pwa-refresh', onPwaRefresh);
    return () => window.removeEventListener('se:pwa-refresh', onPwaRefresh);
  }, [loadProducts, loadIngredients]);

  useEffect(() => {
    if (!socket) return undefined;
    const handleSync = () => loadProducts({ silent: true });
    const handleIngSync = () => loadIngredients();
    socket.on('productsUpdated', handleSync);
    socket.on('inventoryUpdated', handleSync);
    socket.on('priceUpdated', handleSync);
    socket.on('localInventoryUpdated', handleIngSync);
    socket.on('localInventoryAlert', handleIngSync);
    socket.on('newOrder', handleIngSync);
    socket.on('orderStatusUpdated', handleIngSync);
    socket.on('shopDataReset', handleIngSync);
    return () => {
      socket.off('productsUpdated', handleSync);
      socket.off('inventoryUpdated', handleSync);
      socket.off('priceUpdated', handleSync);
      socket.off('localInventoryUpdated', handleIngSync);
      socket.off('localInventoryAlert', handleIngSync);
      socket.off('newOrder', handleIngSync);
      socket.off('orderStatusUpdated', handleIngSync);
      socket.off('shopDataReset', handleIngSync);
    };
  }, [socket, loadProducts, loadIngredients]);

  const ingredients = ingData?.ingredients || [];

  const recipeProducts = useMemo(() => {
    const byId = new Map((ingData?.products || []).map((rp) => [String(rp.productId), rp]));
    return products
      .filter(
        (p) =>
          !isSodaAddonOrReorderVariant(p) &&
          p.inventoryMode !== 'soda_tank' &&
          String(p.category || '').trim().toLowerCase() !== 'planet sodas'
      )
      .map((p) => {
      const existing = byId.get(String(p._id));
      if (existing) return existing;
      return {
        productId: p._id,
        name: p.name,
        category: p.category,
        parentCategory: p.parentCategory,
        sku: p.sku || '',
        hasRecipe: false,
        recipe: null,
        maxMakeableUnits: null,
      };
    });
  }, [products, ingData?.products]);

  const filteredRecipeProducts = useMemo(() => {
    const q = recipeSearch.trim().toLowerCase();
    return recipeProducts.filter((rp) => {
      if (recipeCategory !== 'All') {
        const direct = String(rp.category || '').toLowerCase() === recipeCategory.toLowerCase();
        const mrp =
          recipeCategory.toLowerCase() === 'mrp items' &&
          String(rp.parentCategory || '').toLowerCase() === 'mrp items';
        if (!direct && !mrp) return false;
      }
      if (q) {
        const hay = `${rp.name} ${rp.category || ''} ${rp.sku || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [recipeProducts, recipeCategory, recipeSearch]);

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
      showSuccess('Ingredient added & synced with Shop Owner & Counter Billing.');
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
        note: amount > 0 ? 'PWA Inventory restock' : 'PWA Inventory expiry/cost update',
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
      frozenCount: isFrozenExisting && rp.maxMakeableUnits != null ? String(rp.maxMakeableUnits) : '',
      frozenCost: '',
      frozenExpiry: matchedIng?.expiryDate
        ? new Date(matchedIng.expiryDate).toISOString().slice(0, 10)
        : '',
    });
  };

  const handleSaveRecipeModal = async (e) => {
    e.preventDefault();
    if (!recipeModal) return;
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
            note: 'Frozen product stock added (PWA)',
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
        const validLines = recipeModal.lines
          .filter((l) => l.ingredientId && Number(l.quantityPerUnit) > 0)
          .map((l) => ({
            ingredientId: l.ingredientId,
            quantityPerUnit: Number(l.quantityPerUnit),
            unit: l.unit || 'g',
            isOptional: Boolean(l.isOptional),
          }));
        await savePosProductRecipe(recipeModal.product.productId, { ingredients: validLines });
        showSuccess(`Saved recipe for ${recipeModal.product.name}.`);
      }
      setRecipeModal(null);
      await loadIngredients();
    } catch (err) {
      showError(err.message || 'Unable to save recipe.', 'Save Failed');
    } finally {
      setRecipeSaving(false);
    }
  };

  const visibleProducts = useMemo(
    () => products.filter((p) => !isSodaAddonOrReorderVariant(p)),
    [products]
  );

  const categoryCounts = useMemo(() => {
    const counts = new Map();
    for (const p of visibleProducts) {
      if (p.category) counts.set(p.category, (counts.get(p.category) || 0) + 1);
      if (p.parentCategory) counts.set(p.parentCategory, (counts.get(p.parentCategory) || 0) + 1);
    }
    return counts;
  }, [visibleProducts]);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(visibleProducts.map((p) => p.category).filter(Boolean)));
    if (
      visibleProducts.some((p) => String(p.parentCategory || '').toLowerCase() === 'mrp items') &&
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
  }, [visibleProducts]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visibleProducts.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (selectedCategory !== 'All') {
        const direct = String(p.category || '').toLowerCase() === selectedCategory.toLowerCase();
        const parent =
          selectedCategory.toLowerCase() === 'mrp items' &&
          String(p.parentCategory || '').toLowerCase() === 'mrp items';
        if (!direct && !parent) return false;
      }
      if (q) {
        const hay = `${p.name} ${p.description} ${p.category} ${p.sku || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (
        selectedCategory.toLowerCase() === 'mrp items' &&
        mrpSubcategory !== 'all' &&
        getMrpSubcategory(p) !== mrpSubcategory
      ) {
        return false;
      }
      return true;
    });
  }, [visibleProducts, search, statusFilter, selectedCategory, mrpSubcategory]);

  const handleSaveModal = async (payload) => {
    const { initialStock, lowStockThreshold, ...productPayload } = payload;

    if (editingProduct) {
      await updateCounterProduct(editingProduct._id, productPayload);
      showSuccess(`${productPayload.name} updated cleanly.`);
    } else {
      const res = await createCounterProduct(productPayload);
      const createdId = res.data?.product?._id;
      if (createdId) {
        if (lowStockThreshold !== undefined && lowStockThreshold !== 10) {
          await updateCounterProductInventory(createdId, {
            action: 'threshold',
            lowStockThreshold,
            reason: 'Initial alert threshold from Counter Portal',
          });
        }
        if (initialStock > 0) {
          await stockInCounterProduct({
            productId: createdId,
            quantity: initialStock,
            type: 'INITIAL_STOCK',
            reason: 'Initial drink tank stock from Counter Portal',
          });
        }
      }
      showSuccess(`${productPayload.name} added to the menu.`);
    }
    await loadProducts({ silent: true });
  };

  const handleToggleStatus = async (product) => {
    const nextStatus = product.status === 'active' ? 'inactive' : 'active';
    setBusyId(product._id);
    try {
      if (nextStatus === 'inactive') {
        await deactivateCounterProduct(product._id);
      } else {
        await updateCounterProduct(product._id, { status: 'active' });
      }
      showSuccess(
        `${product.name} is now ${nextStatus === 'active' ? 'active on the counter' : 'hidden from the counter'}.`
      );
      await loadProducts({ silent: true });
    } catch (err) {
      showError(err.message, 'Status Update Failed');
    } finally {
      setBusyId('');
    }
  };

  const handleDeleteProductPermanently = async (product) => {
    setBusyId(`del:${product._id}`);
    try {
      await deleteCounterProductPermanently(product._id);
      setProducts((prev) => prev.filter((p) => p._id !== product._id));
      showSuccess(`Deleted ${product.name} completely.`);
    } catch (err) {
      showError(err?.message || 'Could not delete product.', 'Delete Failed');
    } finally {
      setBusyId('');
    }
  };

  if (!allowCounterProductManipulation) {
    return (
      <DashboardShell
        title="Manage Products"
        description="Shop Owner controls access to this module."
      >
        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-10 text-center max-w-lg mx-auto shadow-sm">
          <div className="h-12 w-12 rounded-2xl bg-[#ECFDF5] text-[#047857] flex items-center justify-center mx-auto mb-3">
            <Lock className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-extrabold text-[#0F172A]">
            Drink Management Is Turned OFF
          </h2>
          <p className="text-xs text-[#475569] mt-1.5 leading-relaxed">
            Ask the Main Shop Owner to enable <strong>Counter Drinks: ON</strong> in the Shop Owner
            portal if you need to add, edit, or hide drinks here.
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

  const renderProductCard = (product) => {
    const isActive = product.status === 'active';
    const availableCups = product.stock?.availableStock ?? 0;
    const isPlanetSoda =
      product.inventoryMode === 'soda_tank' ||
      String(product.category || '').trim().toLowerCase() === 'planet sodas';

    return (
      <div
        key={product._id}
        className={`relative overflow-hidden rounded-2xl bg-white border p-5 shadow-sm flex flex-col justify-between transition-all ${
          isActive ? 'border-[#E2E8F0]' : 'border-gray-200 opacity-85'
        }`}
      >
        <ProductCardBackground src={product.image} alt={product.name} />
        <div className="relative z-10">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <ProductImage src={product.image} alt={product.name} className="h-12 w-12" />
              <div className="min-w-0">
                <h3 className="text-base font-bold text-[#0F172A] truncate">
                  {product.name}
                </h3>
                <p className="text-xs text-[#475569] truncate">{product.category}</p>
              </div>
            </div>

            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase border shrink-0 ${
                isActive
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-gray-100 text-[#475569] border-gray-200'
              }`}
            >
              {isActive ? 'Active' : 'Hidden'}
            </span>
          </div>

          <p className="mt-3 text-xs text-[#475569] line-clamp-2 leading-relaxed">
            {product.description}
          </p>

          <div className="mt-4 rounded-xl bg-white/85 backdrop-blur-[1px] border border-[#E2E8F0] p-3.5 flex items-center justify-between text-xs">
            <div>
              <span className="text-[#475569] font-semibold">Price: </span>
              <span className="font-mono font-extrabold text-[#0F172A]">
                {formatINR(product.currentPrice)}
              </span>
              <span className="block text-[10px] text-[#475569]">
                {isPlanetSoda ? 'Range ₹25 – ₹35' : 'Fixed POS Price'}
              </span>
            </div>
            <div className="text-right">
              <span className="text-[#475569]">Stock Left</span>
              <span className="block font-mono font-bold text-[#0F172A]">
                {isPlanetSoda
                  ? `${availableCups} servings (${((availableCups * 250) / 1000).toFixed(2)} L)`
                  : `${availableCups} pcs`}
              </span>
            </div>
          </div>
        </div>

        <div className="relative z-10 mt-4 pt-3 border-t border-[#E2E8F0] flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setEditingProduct(product);
              setModalOpen(true);
            }}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#ECFDF5] hover:bg-[#047857] text-[#047857] hover:text-white text-xs font-bold transition-colors cursor-pointer"
          >
            <Edit3 className="h-3.5 w-3.5" />
            <span>Edit Product</span>
          </button>

          <button
            type="button"
            disabled={busyId === product._id || busyId === `del:${product._id}`}
            onClick={() => handleToggleStatus(product)}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 ${
              isActive
                ? 'bg-white border-red-200 text-[#EF4444] hover:bg-red-50'
                : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
            }`}
          >
            {isActive ? (
              <>
                <Archive className="h-3.5 w-3.5" />
                <span>Hide</span>
              </>
            ) : (
              <>
                <Power className="h-3.5 w-3.5" />
                <span>Show</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={busyId === product._id || busyId === `del:${product._id}`}
            onClick={() => setDeleteConfirmProduct(product)}
            title="Delete product permanently"
            className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{busyId === `del:${product._id}` ? '...' : 'Delete'}</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <DashboardShell
      title="Manage Products"
      description="Add new products, update photos and prices, or show/hide products at the counter."
      actions={
        <div className="hidden lg:flex flex-wrap items-center gap-2">
          <Link
            to="/customer/manage-stock"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#ECFDF5] border border-[#047857]/25 hover:bg-[#047857] text-xs font-bold text-[#047857] hover:text-white transition-colors"
          >
            <Boxes className="h-3.5 w-3.5" />
            <span>Product Stock &amp; Refill</span>
          </Link>
          <button
            type="button"
            onClick={() => {
              setEditingProduct(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#047857] to-[#047857] text-white text-xs font-bold shadow-sm hover:brightness-95 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Add a Product</span>
          </button>
          <button
            type="button"
            onClick={() => {
              loadProducts({ silent: true });
              loadIngredients();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E2E8F0] hover:border-[#047857] text-xs font-bold text-[#0F172A] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#047857]" />
            <span>Refresh</span>
          </button>
        </div>
      }
    >
      {/* Mobile PWA Flow (< lg): Feature Cards (Inventory & Set Recipes) + Categories -> Veg/Non-Veg -> Products */}
      <div className="lg:hidden space-y-4">
        {mobileFeature === 'inventory' ? (
          <div className="space-y-4">
            <div className="rounded-2xl bg-white border border-[#E2E8F0] p-3.5 shadow-sm flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setMobileFeature(null)}
                className="inline-flex items-center gap-2.5 px-6 py-3.5 min-h-[48px] rounded-2xl bg-red-600 hover:bg-red-700 text-base font-extrabold text-white shadow-md cursor-pointer"
              >
                <ArrowLeft className="h-5 w-5" />
                <span>Back</span>
              </button>
              <span className="text-sm font-extrabold text-[#0F172A]">
                Inventory ({ingredients.length})
              </span>
            </div>

            <form
              onSubmit={handleCreateIngredient}
              className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-sm space-y-3"
            >
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A]">
                Add Kitchen Ingredient (Synced)
              </p>
              <input
                type="text"
                required
                value={ingName}
                onChange={(e) => setIngName(e.target.value)}
                placeholder="Ingredient name (e.g. Chicken, Cheese)"
                className="w-full h-9 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] px-3 text-xs text-[#0F172A] focus:border-[#047857] focus:outline-none"
              />
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={ingUnit}
                  onChange={(e) => setIngUnit(e.target.value)}
                  className="h-9 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] px-2 text-xs font-semibold text-[#0F172A] focus:border-[#047857] focus:outline-none"
                >
                  {['g', 'ml', 'l', 'pcs'].map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min="0"
                  step="any"
                  required
                  value={ingStock}
                  onChange={(e) => setIngStock(e.target.value)}
                  placeholder="Stock"
                  className="h-9 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] px-2.5 text-xs font-mono text-[#0F172A] focus:border-[#047857] focus:outline-none"
                />
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={ingThreshold}
                  onChange={(e) => setIngThreshold(e.target.value)}
                  placeholder="Alert"
                  className="h-9 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] px-2.5 text-xs font-mono text-[#0F172A] focus:border-[#047857] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-[#475569] mb-1">
                    Purchase Cost (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={ingCost}
                    onChange={(e) => setIngCost(e.target.value)}
                    placeholder="e.g. 250"
                    className="w-full h-9 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] px-2.5 text-xs font-mono text-[#0F172A] focus:border-[#047857] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-[#475569] mb-1">
                    Expiry Date
                  </label>
                  <input
                    type="date"
                    value={ingExpiry}
                    onChange={(e) => setIngExpiry(e.target.value)}
                    className="w-full h-9 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] px-2.5 text-xs text-[#0F172A] focus:border-[#047857] focus:outline-none"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={ingBusy === 'create'}
                className="w-full h-9 rounded-xl bg-[#047857] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                {ingBusy === 'create' ? 'Adding...' : '+ Add Ingredient to Inventory'}
              </button>
            </form>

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
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
                <span>Remove All Expired ({ingredients.filter((i) => i.isExpired).length})</span>
              </button>
            )}

            <div className="relative">
              <Search className="h-4 w-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={ingSearch}
                onChange={(e) => setIngSearch(e.target.value)}
                placeholder="Search ingredient in inventory..."
                className="w-full h-10 rounded-2xl bg-white border border-[#E2E8F0] focus:border-[#047857] focus:outline-none pl-9 pr-3 text-xs text-[#0F172A] shadow-sm"
              />
            </div>

            {ingredients.length === 0 ? (
              <div className="rounded-2xl bg-white border border-[#E2E8F0] p-8 text-center text-xs text-[#475569]">
                No ingredients in inventory yet. Add your first ingredient above.
              </div>
            ) : (
              <div className="space-y-2.5">
                {ingredients
                  .filter((ing) => {
                    const q = ingSearch.trim().toLowerCase();
                    if (!q) return true;
                    return `${ing.name || ''} ${ing.unit || ''}`.toLowerCase().includes(q);
                  })
                  .map((ing) => {
                  const isExpired = Boolean(ing.isExpired);
                  const isLow = !isExpired && Number(ing.currentStock || 0) <= Number(ing.lowStockThreshold || 0);
                  return (
                    <div
                      key={ing._id}
                      className={`rounded-2xl bg-white border p-3.5 shadow-sm space-y-2.5 ${
                        isExpired ? 'border-red-300 bg-red-50/40' : 'border-[#E2E8F0]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-extrabold text-[#0F172A]">{ing.name}</p>
                          <p className="text-xs font-mono font-bold text-[#047857]">
                            {isExpired ? '0' : Number(ing.currentStock || 0)} {ing.unit}
                            {Number(ing.purchaseCost || 0) > 0 && (
                              <span className="ml-2 text-[#475569]">• ₹{Number(ing.purchaseCost)}</span>
                            )}
                          </p>
                          {ing.expiryDate && (
                            <p className={`text-[11px] mt-0.5 ${isExpired ? 'font-bold text-red-600' : 'text-[#475569]'}`}>
                              Exp: {new Date(ing.expiryDate).toLocaleDateString('en-IN')}
                            </p>
                          )}
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            isExpired
                              ? 'bg-red-600 text-white border-red-700'
                              : isLow
                                ? 'bg-red-50 text-red-600 border-red-200'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {isExpired ? 'EXPIRED' : isLow ? 'LOW' : 'IN STOCK'}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          placeholder={`+ ${ing.unit}`}
                          value={restockDrafts[ing._id] ?? ''}
                          onChange={(e) =>
                            setRestockDrafts((prev) => ({ ...prev, [ing._id]: e.target.value }))
                          }
                          className="h-8 rounded-lg bg-[#FAFAFC] border border-[#E2E8F0] px-2 text-xs font-mono"
                        />
                        <input
                          type="number"
                          min="0"
                          step="any"
                          placeholder="₹ Cost"
                          value={restockCostDrafts[ing._id] ?? ''}
                          onChange={(e) =>
                            setRestockCostDrafts((prev) => ({ ...prev, [ing._id]: e.target.value }))
                          }
                          className="h-8 rounded-lg bg-[#FAFAFC] border border-[#E2E8F0] px-2 text-xs font-mono"
                        />
                        <input
                          type="date"
                          value={restockExpiryDrafts[ing._id] ?? ''}
                          onChange={(e) =>
                            setRestockExpiryDrafts((prev) => ({ ...prev, [ing._id]: e.target.value }))
                          }
                          className="h-8 rounded-lg bg-[#FAFAFC] border border-[#E2E8F0] px-1.5 text-[11px]"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={ingBusy === `restock:${ing._id}`}
                          onClick={() => handleRestockIngredient(ing)}
                          className="flex-1 h-8 px-3 rounded-lg bg-[#0F172A] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          + Restock
                        </button>
                        <button
                          type="button"
                          disabled={ingBusy === `delete:${ing._id}`}
                          onClick={() => handleDeleteIngredient(ing)}
                          className="h-8 w-8 rounded-lg bg-red-50 border border-red-200 text-red-600 flex items-center justify-center cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : mobileFeature === 'recipes' ? (
          <div className="space-y-4">
            <div className="rounded-2xl bg-white border border-[#E2E8F0] p-3.5 shadow-sm space-y-3">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setMobileFeature(null)}
                  className="inline-flex items-center gap-2.5 px-6 py-3.5 min-h-[48px] rounded-2xl bg-red-600 hover:bg-red-700 text-base font-extrabold text-white shadow-md cursor-pointer"
                >
                  <ArrowLeft className="h-5 w-5" />
                  <span>Back</span>
                </button>
                <span className="text-sm font-extrabold text-[#0F172A]">Set Recipes</span>
              </div>

              <div className="relative">
                <Search className="h-3.5 w-3.5 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={recipeSearch}
                  onChange={(e) => setRecipeSearch(e.target.value)}
                  placeholder="Search product to set recipe or frozen stock..."
                  className="w-full h-9 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] pl-8 pr-3 text-xs text-[#0F172A] focus:border-[#047857] focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {categories
                  .filter((cat) => cat.trim().toLowerCase() !== 'planet sodas')
                  .map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setRecipeCategory(cat)}
                    className={`px-3 py-1 rounded-xl text-xs font-bold whitespace-nowrap border cursor-pointer ${
                      recipeCategory === cat
                        ? 'bg-[#047857] text-white border-[#047857]'
                        : 'bg-[#FAFAFC] text-[#0F172A] border-[#E2E8F0]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              {filteredRecipeProducts.map((rp) => {
                const isFrozen =
                  rp.recipe?.ingredients?.length === 1 &&
                  rp.recipe.ingredients[0].unit === 'pcs' &&
                  Number(rp.recipe.ingredients[0].quantityPerUnit) === 1 &&
                  String(rp.recipe.ingredients[0].ingredientName || '').trim().toLowerCase() ===
                    String(rp.name || '').trim().toLowerCase();
                return (
                  <div
                    key={rp.productId}
                    className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-sm space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-extrabold text-[#0F172A]">{rp.name}</p>
                        <p className="text-[11px] text-[#475569]">{rp.category}</p>
                      </div>
                      {rp.hasRecipe && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border bg-[#ECFDF5] text-[#0F172A] border-[#047857]/30">
                          {isFrozen ? `Frozen: ${rp.maxMakeableUnits} pcs` : `Makeable: ${rp.maxMakeableUnits}`}
                        </span>
                      )}
                    </div>
                    <div className="text-xs space-y-1">
                      {!rp.recipe?.ingredients?.length ? (
                        <p className="text-[11px] text-[#475569]">No recipe / frozen stock set yet.</p>
                      ) : isFrozen ? (
                        <p className="text-[11px] font-semibold text-[#0F172A] flex items-center gap-1">
                          <Snowflake className="h-3.5 w-3.5 text-sky-500" />
                          <span>Frozen Product • Deducts 1 pcs from Inventory per sale</span>
                        </p>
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
                    <button
                      type="button"
                      onClick={() => openRecipeEditor(rp)}
                      className="w-full h-8 rounded-xl bg-[#0F172A] hover:bg-[#047857] text-white text-xs font-bold cursor-pointer"
                    >
                      {rp.hasRecipe ? 'Edit Recipe / Frozen Stock' : '+ Set Recipe / Frozen Stock'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ) : mobileStep === 'categories' ? (
          <div className="space-y-3">
            {/* Feature Cards: Inventory & Set Recipes */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setMobileFeature('inventory')}
                className="rounded-2xl bg-white border border-[#E2E8F0] hover:border-[#047857] active:scale-[0.98] p-4 text-left shadow-sm flex flex-col justify-between min-h-[104px] cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <div className="h-9 w-9 rounded-xl bg-[#ECFDF5] text-[#047857] flex items-center justify-center">
                    <Layers className="h-4 w-4" />
                  </div>
                  <ChevronRight className="h-4 w-4 text-[#047857]" />
                </div>
                <div className="mt-2">
                  <p className="text-sm font-extrabold text-[#0F172A]">Inventory</p>
                  <p className="text-[11px] text-[#475569] mt-0.5">
                    {ingredients.length} synced ingredients
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setMobileFeature('recipes')}
                className="rounded-2xl bg-white border border-[#E2E8F0] hover:border-[#047857] active:scale-[0.98] p-4 text-left shadow-sm flex flex-col justify-between min-h-[104px] cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <div className="h-9 w-9 rounded-xl bg-[#ECFDF5] text-[#047857] flex items-center justify-center">
                    <ChefHat className="h-4 w-4" />
                  </div>
                  <ChevronRight className="h-4 w-4 text-[#047857]" />
                </div>
                <div className="mt-2">
                  <p className="text-sm font-extrabold text-[#0F172A]">Set Recipes</p>
                  <p className="text-[11px] text-[#475569] mt-0.5">
                    Ingredients or Frozen stock
                  </p>
                </div>
              </button>
            </div>
            <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-sm flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-[#0F172A]">Select Category</h2>
                <p className="text-xs text-[#475569] mt-0.5">
                  Tap a category to manage Veg &amp; Non-Veg products.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingProduct(null);
                  setModalOpen(true);
                }}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#047857] text-white text-xs font-extrabold shadow-sm shrink-0 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add</span>
              </button>
            </div>

            {loading ? (
              <div className="grid grid-cols-2 gap-3">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div
                    key={i}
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
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProduct(null);
                        setModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#047857] text-white text-xs font-extrabold cursor-pointer shrink-0"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add</span>
                    </button>
                  </div>

                  <div className="relative">
                    <Search className="h-4 w-4 text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={`Search in ${selectedCategory}...`}
                      className="w-full h-9 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] pl-9 pr-3 text-xs text-[#0F172A] focus:outline-none focus:border-[#047857] focus:bg-white"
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
                  <div className="rounded-2xl bg-white border border-[#E2E8F0] p-8 text-center">
                    <p className="text-sm font-bold text-[#0F172A]">No matching products</p>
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
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {vegProducts.map(renderProductCard)}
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
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {nonVegProducts.map(renderProductCard)}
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

      {/* Desktop View (>= lg) */}
      <div className="hidden lg:block">
      <div className="mb-6 rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-sm flex flex-col md:flex-row md:items-center gap-3 justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search product name, SKU, or category..."
            className="w-full h-9 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] pl-9 pr-3 text-xs text-[#0F172A] focus:outline-none focus:border-[#047857] focus:bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { key: 'all', label: 'All' },
            { key: 'active', label: 'Active' },
            { key: 'inactive', label: 'Hidden' },
          ].map((st) => (
            <button
              key={st.key}
              type="button"
              onClick={() => setStatusFilter(st.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border transition-colors ${
                statusFilter === st.key
                  ? 'bg-[#ECFDF5] text-[#047857] border-[#047857]/30'
                  : 'bg-[#FAFAFC] text-[#475569] border-[#E2E8F0] hover:text-[#0F172A]'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      {/* Category Tabs */}
      {categories.length > 1 && (
        <div className="mb-5 flex flex-wrap items-center gap-2">
          {categories.map((cat) => {
            const count = cat === 'All' ? products.length : (categoryCounts.get(cat) ?? 0);
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                  selectedCategory === cat
                    ? 'bg-[#047857] text-white border-[#047857] shadow-sm'
                    : 'bg-white text-[#0F172A] border-[#E2E8F0] hover:border-[#047857]/40'
                }`}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-52 rounded-2xl bg-white border border-[#E2E8F0] animate-pulse"
            />
          ))}
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-12 text-center">
          <p className="text-sm font-bold text-[#0F172A]">No matching drinks</p>
          <p className="text-xs text-[#475569] mt-1">
            Adjust your filter or add a new drink.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredProducts.map(renderProductCard)}
        </div>
      )}
      </div>

      <CounterProductFormModal
        open={modalOpen}
        product={editingProduct}
        categories={categories}
        defaultCategory={selectedCategory}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveModal}
      />

      {/* Set Recipes Modal: 1. Set Ingredients OR 2. Frozen Product */}
      {recipeModal && (
        <div className="fixed inset-0 z-50 bg-[#0F172A]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-[#E2E8F0] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0] bg-[#FAFAFC]">
              <div>
                <h3 className="text-sm font-extrabold text-[#0F172A]">{recipeModal.product.name}</h3>
                <p className="text-[11px] text-[#475569]">
                  Choose Set Ingredients or Frozen Product direct stock.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRecipeModal(null)}
                className="h-8 w-8 rounded-lg hover:bg-gray-200/70 flex items-center justify-center text-[#475569] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveRecipeModal} className="p-5 space-y-4">
              {/* 2 Type Switcher */}
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setRecipeModal((prev) => (prev ? { ...prev, mode: 'ingredients' } : null))}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    recipeModal.mode === 'ingredients'
                      ? 'bg-[#047857] text-white shadow-sm'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <ChefHat className="h-3.5 w-3.5" />
                  <span>1. Set Ingredients</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRecipeModal((prev) => (prev ? { ...prev, mode: 'frozen' } : null))}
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
                      value={recipeModal.frozenCount}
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
                <div className="space-y-3">
                  {ingredients.length === 0 ? (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800">
                      No ingredients in Inventory yet. Please add ingredients in Inventory first.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                      {recipeModal.lines.map((line, idx) => (
                        <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                          <select
                            value={line.ingredientId}
                            onChange={(e) => {
                              const picked = ingredients.find(
                                (i) => String(i._id) === e.target.value
                              );
                              setRecipeModal((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      lines: prev.lines.map((l, i) =>
                                        i === idx
                                          ? {
                                              ...l,
                                              ingredientId: e.target.value,
                                              unit: picked?.unit || l.unit,
                                            }
                                          : l
                                      ),
                                    }
                                  : null
                              );
                            }}
                            className="col-span-5 h-9 rounded-lg bg-[#FAFAFC] border border-[#E2E8F0] px-2 text-xs font-semibold text-[#0F172A]"
                          >
                            {ingredients.map((ing) => (
                              <option key={ing._id} value={ing._id}>
                                {ing.name} ({ing.unit})
                              </option>
                            ))}
                          </select>
                          <input
                            type="number"
                            min="0.01"
                            step="any"
                            required
                            placeholder="Qty"
                            value={line.quantityPerUnit}
                            onChange={(e) =>
                              setRecipeModal((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      lines: prev.lines.map((l, i) =>
                                        i === idx ? { ...l, quantityPerUnit: e.target.value } : l
                                      ),
                                    }
                                  : null
                              )
                            }
                            className="col-span-2 h-9 rounded-lg bg-[#FAFAFC] border border-[#E2E8F0] px-2 text-xs font-mono"
                          />
                          <span className="col-span-2 text-xs font-bold text-[#475569] text-center">
                            {line.unit}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setRecipeModal((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      lines: prev.lines.map((l, i) =>
                                        i === idx ? { ...l, isOptional: !l.isOptional } : l
                                      ),
                                    }
                                  : null
                              )
                            }
                            className={`col-span-2 h-9 rounded-lg border text-[10px] font-bold cursor-pointer ${
                              line.isOptional
                                ? 'bg-amber-50 border-amber-300 text-amber-700'
                                : 'bg-white border-[#E2E8F0] text-[#475569]'
                            }`}
                          >
                            {line.isOptional ? 'Opt ✓' : 'Optional'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setRecipeModal((prev) =>
                                prev
                                  ? { ...prev, lines: prev.lines.filter((_, i) => i !== idx) }
                                  : null
                              )
                            }
                            className="col-span-1 h-9 rounded-lg bg-white border border-red-200 text-[#EF4444] flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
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
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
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
            </form>
          </div>
        </div>
      )}

      {deleteConfirmProduct && (
        <div className="fixed inset-0 z-50 bg-[#0F172A]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E2E8F0] shadow-2xl overflow-hidden">
            <div className="flex items-center gap-2.5 px-5 py-4 border-b border-[#E2E8F0] bg-[#FEF2F2]">
              <div className="h-9 w-9 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0">
                <Trash2 className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-[#0F172A]">Delete Product Permanently?</h3>
                <p className="text-xs text-[#DC2626] font-semibold">This action cannot be undone</p>
              </div>
            </div>
            <div className="p-5 space-y-4 text-xs text-[#475569]">
              <p>
                Are you sure you want to permanently delete{' '}
                <span className="font-extrabold text-[#0F172A]">{deleteConfirmProduct.name}</span>?
                This will remove the product along with its stock, pricing config, and recipe from the system.
              </p>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  disabled={busyId === `del:${deleteConfirmProduct._id}`}
                  onClick={() => setDeleteConfirmProduct(null)}
                  className="px-4 py-2 rounded-xl bg-white border border-[#E2E8F0] text-xs font-bold text-[#0F172A] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busyId === `del:${deleteConfirmProduct._id}`}
                  onClick={async () => {
                    const target = deleteConfirmProduct;
                    await handleDeleteProductPermanently(target);
                    setDeleteConfirmProduct(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-xs font-extrabold text-white cursor-pointer disabled:opacity-60"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>
                    {busyId === `del:${deleteConfirmProduct._id}` ? 'Deleting...' : 'Yes, Delete Product'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
