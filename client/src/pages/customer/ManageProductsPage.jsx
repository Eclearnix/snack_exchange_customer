import { useCallback, useEffect, useMemo, useState } from 'react';
import { Archive, Boxes, Edit3, Lock, Plus, Power, RefreshCw, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import DashboardShell from '../../layouts/DashboardShell';
import ProductImage from '../../components/products/ProductImage';
import ProductCardBackground from '../../components/products/ProductCardBackground';
import CounterProductFormModal from '../../components/products/CounterProductFormModal';
import { useSocket } from '../../hooks/useSocket';
import { useToast } from '../../hooks/useToast';
import {
  createCounterProduct,
  deactivateCounterProduct,
  getManageableProducts,
  stockInCounterProduct,
  updateCounterProduct,
  updateCounterProductInventory,
} from '../../services/product.service';
import { formatINR } from '../../utils/currency';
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
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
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

  useEffect(() => {
    loadProducts({ silent: Boolean(cachedManage) });
  }, [loadProducts, cachedManage]);

  useEffect(() => {
    if (!socket) return undefined;
    const handleSync = () => loadProducts({ silent: true });
    socket.on('productsUpdated', handleSync);
    socket.on('inventoryUpdated', handleSync);
    socket.on('priceUpdated', handleSync);
    return () => {
      socket.off('productsUpdated', handleSync);
      socket.off('inventoryUpdated', handleSync);
      socket.off('priceUpdated', handleSync);
    };
  }, [socket, loadProducts]);

  const categoryCounts = useMemo(() => {
    const counts = new Map();
    for (const p of products) {
      if (p.category) counts.set(p.category, (counts.get(p.category) || 0) + 1);
      if (p.parentCategory) counts.set(p.parentCategory, (counts.get(p.parentCategory) || 0) + 1);
    }
    return counts;
  }, [products]);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(products.map((p) => p.category).filter(Boolean)));
    if (
      products.some((p) => String(p.parentCategory || '').toLowerCase() === 'mrp items') &&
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
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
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
      return true;
    });
  }, [products, search, statusFilter, selectedCategory]);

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

  if (!allowCounterProductManipulation) {
    return (
      <DashboardShell
        title="Manage Products"
        description="Shop Owner controls access to this module."
      >
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-10 text-center max-w-lg mx-auto shadow-sm">
          <div className="h-12 w-12 rounded-2xl bg-[#EAFCE2] text-[#4CBB17] flex items-center justify-center mx-auto mb-3">
            <Lock className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-extrabold text-[#113819]">
            Drink Management Is Turned OFF
          </h2>
          <p className="text-xs text-[#6B7280] mt-1.5 leading-relaxed">
            Ask the Main Shop Owner to enable <strong>Counter Drinks: ON</strong> in the Shop Owner
            portal if you need to add, edit, or hide drinks here.
          </p>
          <Link
            to="/customer/dashboard"
            className="mt-5 inline-flex items-center justify-center px-4 py-2 rounded-xl bg-[#4CBB17] hover:bg-[#4CBB17] text-[#113819] text-xs font-bold"
          >
            Back to Counter Billing
          </Link>
        </div>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell
      title="Manage Products"
      description="Add new drinks, update photos and prices, or show/hide drinks at the counter."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/customer/manage-stock"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EAFCE2] border border-[#4CBB17]/25 hover:bg-[#4CBB17] text-xs font-bold text-[#4CBB17] hover:text-[#113819] transition-colors"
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
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#4CBB17] to-[#4CBB17] text-[#113819] text-xs font-bold shadow-sm hover:brightness-95 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Add New Drink</span>
          </button>
          <button
            type="button"
            onClick={() => loadProducts({ silent: true })}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E5E7EB] hover:border-[#4CBB17] text-xs font-bold text-[#113819] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#4CBB17]" />
            <span>Refresh</span>
          </button>
        </div>
      }
    >
      <div className="mb-6 rounded-2xl bg-white border border-[#E5E7EB] p-4 shadow-sm flex flex-col md:flex-row md:items-center gap-3 justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search product name, SKU, or category..."
            className="w-full h-9 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] pl-9 pr-3 text-xs text-[#113819] focus:outline-none focus:border-[#4CBB17] focus:bg-white"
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
                  ? 'bg-[#EAFCE2] text-[#4CBB17] border-[#4CBB17]/30'
                  : 'bg-[#FAFAFC] text-[#6B7280] border-[#E5E7EB] hover:text-[#113819]'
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
                    ? 'bg-[#4CBB17] text-[#113819] border-[#4CBB17] shadow-sm'
                    : 'bg-white text-[#113819] border-[#E5E7EB] hover:border-[#4CBB17]/40'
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
              className="h-52 rounded-2xl bg-white border border-[#E5E7EB] animate-pulse"
            />
          ))}
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-12 text-center">
          <p className="text-sm font-bold text-[#113819]">No matching drinks</p>
          <p className="text-xs text-[#6B7280] mt-1">
            Adjust your filter or add a new drink.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredProducts.map((product) => {
            const isActive = product.status === 'active';
            const availableCups = product.stock?.availableStock ?? 0;
            const isPlanetSoda =
              product.inventoryMode === 'soda_tank' ||
              String(product.category || '').trim().toLowerCase() === 'planet sodas';

            return (
              <div
                key={product._id}
                className={`relative overflow-hidden rounded-2xl bg-white border p-5 shadow-sm flex flex-col justify-between transition-all ${
                  isActive ? 'border-[#E5E7EB]' : 'border-gray-200 opacity-85'
                }`}
              >
                <ProductCardBackground src={product.image} alt={product.name} />
                <div className="relative z-10">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <ProductImage src={product.image} alt={product.name} className="h-12 w-12" />
                      <div className="min-w-0">
                        <h3 className="text-base font-bold text-[#113819] truncate">
                          {product.name}
                        </h3>
                        <p className="text-xs text-[#6B7280] truncate">{product.category}</p>
                      </div>
                    </div>

                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase border shrink-0 ${
                        isActive
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-gray-100 text-[#6B7280] border-gray-200'
                      }`}
                    >
                      {isActive ? 'Active' : 'Hidden'}
                    </span>
                  </div>

                  <p className="mt-3 text-xs text-[#6B7280] line-clamp-2 leading-relaxed">
                    {product.description}
                  </p>

                  <div className="mt-4 rounded-xl bg-white/85 backdrop-blur-[1px] border border-[#E5E7EB] p-3.5 flex items-center justify-between text-xs">
                    <div>
                      <span className="text-[#6B7280] font-semibold">Price: </span>
                      <span className="font-mono font-extrabold text-[#113819]">
                        {formatINR(product.currentPrice)}
                      </span>
                      <span className="block text-[10px] text-[#6B7280]">
                        {isPlanetSoda ? 'Range ₹25 – ₹35' : 'Fixed POS Price'}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[#6B7280]">Stock Left</span>
                      <span className="block font-mono font-bold text-[#113819]">
                        {isPlanetSoda
                          ? `${availableCups} servings (${((availableCups * 250) / 1000).toFixed(2)} L)`
                          : `${availableCups} pcs`}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="relative z-10 mt-4 pt-3 border-t border-[#E5E7EB] flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingProduct(product);
                      setModalOpen(true);
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#EAFCE2] hover:bg-[#4CBB17] text-[#4CBB17] hover:text-[#113819] text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>Edit Drink</span>
                  </button>

                  <button
                    type="button"
                    disabled={busyId === product._id}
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
                </div>
              </div>
            );
          })}
        </div>
      )}

      <CounterProductFormModal
        open={modalOpen}
        product={editingProduct}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveModal}
      />
    </DashboardShell>
  );
}
