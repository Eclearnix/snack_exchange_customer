import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, ChevronRight, Minus, Plus, Search } from 'lucide-react';
import ProductImage from '../products/ProductImage';
import { useSocket } from '../../hooks/useSocket';
import { getProducts } from '../../services/product.service';
import { formatINR } from '../../utils/currency';
import { getMrpSubcategory, isNonVegProduct, isSodaAddonOrReorderVariant, MRP_SUBCATEGORIES } from '../../utils/diet';

const stripVariantSuffix = (name = '') =>
  String(name)
    .replace(/[-\s]*(regular|add[-\s]*on|re[-\s]*order|reorder)\s*$/i, '')
    .trim()
    .toLowerCase();

const CATEGORY_HERO_VIDEOS = {
  'crunchies and fries corner': '/videos/crunchies%20and%20fries%20corner%20-%20menu%20card.mp4',
  'french fries': '/videos/French%20Fries%20-%20menu%20card.mp4',
  'gourmet and bespoke foods': '/videos/Gourmet%20and%20Bespoke%20Foods%20-%20menu%20card.mp4',
  mojito: '/videos/mojito%20-%20menu%20card.mp4',
  mojitos: '/videos/mojito%20-%20menu%20card.mp4',
  'mrp items': '/videos/MRP%20items%20-%20menu%20card.mp4',
  pizza: '/videos/pizza%20-%20menu%20card.mp4',
  pizzas: '/videos/pizza%20-%20menu%20card.mp4',
  'planet sodas': '/videos/planet%20sodas%20-%20menu%20card.mp4',
  popcorn: '/videos/popcorn%20-%20menu%20card.mp4',
};

const getCategoryHeroVideo = (categoryName = '') => {
  const normalized = String(categoryName || '')
    .replace(/&/g, 'and')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  return CATEGORY_HERO_VIDEOS[normalized] || '';
};

const prefetchedVideos = new Set();
const prefetchCategoryVideo = (categoryName) => {
  const src = getCategoryHeroVideo(categoryName);
  if (!src || prefetchedVideos.has(src) || typeof document === 'undefined') return;
  prefetchedVideos.add(src);
  const link = document.createElement('link');
  link.rel = 'prefetch';
  link.as = 'video';
  link.href = src;
  document.head.appendChild(link);
};

export default function MenuCardBooklet({
  useShellBack = false,
  enableCart = false,
  cartQuantities = {},
  onChangeCartQty,
  onProductsLoaded,
}) {
  const { socket } = useSocket();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [dietFilter, setDietFilter] = useState('all'); // 'all' | 'veg' | 'non_veg'
  const [mrpSubcategory, setMrpSubcategory] = useState('all'); // 'all' | 'water_bottles' | 'sodas' | 'kulfi'
  const [videoFailed, setVideoFailed] = useState(false);

  useEffect(() => {
    setVideoFailed(false);
  }, [selectedCategory]);

  useEffect(() => {
    const onStepBack = (e) => {
      if (selectedCategory) {
        e.preventDefault();
        setSelectedCategory('');
        setDietFilter('all');
        setMrpSubcategory('all');
      } else if (search.trim()) {
        e.preventDefault();
        setSearch('');
      }
    };
    if (useShellBack) {
      window.addEventListener('se:pwa-back', onStepBack);
    }
    window.addEventListener('se:menu-back', onStepBack);
    return () => {
      if (useShellBack) {
        window.removeEventListener('se:pwa-back', onStepBack);
      }
      window.removeEventListener('se:menu-back', onStepBack);
    };
  }, [useShellBack, selectedCategory, search]);

  const loadProducts = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      const res = await getProducts();
      const list = Array.isArray(res?.data?.products)
        ? res.data.products
        : Array.isArray(res?.data)
          ? res.data
          : [];
      const activeList = list.filter((p) => p && p.isActive !== false);
      setProducts(activeList);
      onProductsLoaded?.(activeList);
    } catch {
      // Keep existing products if transient network error
    } finally {
      setLoading(false);
    }
  }, [onProductsLoaded]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    if (!socket) return undefined;
    const onPriceOrProduct = () => loadProducts({ silent: true });
    socket.on('pricing:update', onPriceOrProduct);
    socket.on('product:created', onPriceOrProduct);
    socket.on('product:updated', onPriceOrProduct);
    socket.on('product:deleted', onPriceOrProduct);
    socket.on('inventory:updated', onPriceOrProduct);
    socket.on('local_inventory:updated', onPriceOrProduct);
    return () => {
      socket.off('pricing:update', onPriceOrProduct);
      socket.off('product:created', onPriceOrProduct);
      socket.off('product:updated', onPriceOrProduct);
      socket.off('product:deleted', onPriceOrProduct);
      socket.off('inventory:updated', onPriceOrProduct);
      socket.off('local_inventory:updated', onPriceOrProduct);
    };
  }, [socket, loadProducts]);

  const sodaVariantMap = useMemo(() => {
    const map = new Map();
    products.forEach((p) => {
      if (!isSodaAddonOrReorderVariant(p)) return;
      const base = stripVariantSuffix(p.name);
      const entry = map.get(base) || {};
      if (/add[-\s]*on/i.test(p.name)) {
        entry.addonPrice = Number(p.currentPrice || 0);
      } else {
        entry.reorderPrice = Number(p.currentPrice || 0);
      }
      map.set(base, entry);
    });
    return map;
  }, [products]);

  const servingProducts = useMemo(
    () => products.filter((p) => !isSodaAddonOrReorderVariant(p)),
    [products]
  );

  // Categories with representative product image + counts (matching Counter Billing)
  const categoryCards = useMemo(() => {
    const map = new Map();
    servingProducts.forEach((p) => {
      const cat = String(p.category || 'Menu Items').trim() || 'Menu Items';
      if (!map.has(cat)) {
        map.set(cat, { name: cat, count: 0, vegCount: 0, nonVegCount: 0, image: p.image || '' });
      }
      const entry = map.get(cat);
      entry.count += 1;
      if (isNonVegProduct(p)) {
        entry.nonVegCount += 1;
      } else {
        entry.vegCount += 1;
      }
      if (!entry.image && p.image) {
        entry.image = p.image;
      }
    });
    return Array.from(map.values());
  }, [servingProducts]);

  const selectedCategoryCard = useMemo(
    () => categoryCards.find((c) => c.name === selectedCategory) || null,
    [categoryCards, selectedCategory]
  );

  const isSearching = Boolean(search.trim());
  const showingDishes = Boolean(selectedCategory) || isSearching;

  const visibleDishes = useMemo(() => {
    const q = search.trim().toLowerCase();
    const isMrpCategory = !isSearching && selectedCategory.toLowerCase() === 'mrp items';
    return servingProducts.filter((p) => {
      const cat = String(p.category || 'Menu Items').trim() || 'Menu Items';
      if (!isSearching && selectedCategory && cat !== selectedCategory) return false;
      if (isMrpCategory && mrpSubcategory !== 'all' && getMrpSubcategory(p) !== mrpSubcategory) {
        return false;
      }
      const nonVeg = isNonVegProduct(p);
      if (dietFilter === 'veg' && nonVeg) return false;
      if (dietFilter === 'non_veg' && !nonVeg) return false;
      if (!q) return true;
      return `${p.name || ''} ${p.description || ''} ${cat}`.toLowerCase().includes(q);
    });
  }, [servingProducts, selectedCategory, isSearching, mrpSubcategory, dietFilter, search]);

  const vegDishes = useMemo(
    () => visibleDishes.filter((p) => !isNonVegProduct(p)),
    [visibleDishes]
  );
  const nonVegDishes = useMemo(
    () => visibleDishes.filter((p) => isNonVegProduct(p)),
    [visibleDishes]
  );

  const renderSquareDishCard = (product) => {
    const nonVeg = isNonVegProduct(product);
    const variants = sodaVariantMap.get(stripVariantSuffix(product.name));
    const qty = Number(cartQuantities[product._id] || 0);
    const isOutOfStock = Boolean(
      product.stock?.hasRecipe
        ? product.stock?.hasExpiredIngredient ||
          product.stock?.ingredientStockStatus === 'out_of_stock' ||
          Number(product.stock?.maxMakeableUnits ?? 0) <= 0
        : product.stock?.isOutOfStock ||
          (product.stock && Number(product.stock.availableStock ?? 0) <= 0)
    );

    return (
      <article
        key={product._id}
        className={`rounded-2xl bg-white border overflow-hidden flex flex-col justify-between transition-all shadow-xs ${
          qty > 0
            ? 'border-[#047857] ring-1 ring-[#047857]/25'
            : isOutOfStock
              ? 'border-[#E2E8F0] opacity-80'
              : 'border-[#E2E8F0] hover:border-[#047857]/40'
        }`}
      >
        {/* Top Square Product Image */}
        <div className="relative aspect-square w-full bg-white border-b border-[#F1F5F9] p-2.5 flex items-center justify-center overflow-hidden">
          <ProductImage
            src={product.image}
            alt={product.name}
            variant="banner"
            className="h-full w-full"
          />
          <span
            title={nonVeg ? 'Non-Veg' : 'Veg'}
            className={`absolute top-2 left-2 h-4 w-4 rounded bg-white/95 border flex items-center justify-center shadow-xs ${
              nonVeg ? 'border-red-600' : 'border-emerald-600'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                nonVeg ? 'bg-red-600' : 'bg-emerald-600'
              }`}
            />
          </span>
        </div>

        {/* Bottom Details: Product Name, Cost, and ADD Button */}
        <div className="p-2.5 sm:p-3 flex-1 flex flex-col justify-between gap-2">
          <div>
            <h3 className="text-xs sm:text-sm font-extrabold text-[#0F172A] leading-snug line-clamp-2">
              {product.name}
            </h3>
            {variants && (variants.addonPrice != null || variants.reorderPrice != null) && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {variants.addonPrice != null && (
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#FAFAFC] border border-[#E2E8F0] text-[#475569]">
                    Add-on {formatINR(variants.addonPrice)}
                  </span>
                )}
                {variants.reorderPrice != null && (
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#FAFAFC] border border-[#E2E8F0] text-[#475569]">
                    Re-order {formatINR(variants.reorderPrice)}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-[#F1F5F9]">
            <span className="font-mono text-lg sm:text-xl font-extrabold text-[#059669] leading-none">
              {formatINR(product.currentPrice || 0)}
            </span>

            {enableCart &&
              (qty <= 0 ? (
                <button
                  type="button"
                  disabled={isOutOfStock}
                  onClick={() => onChangeCartQty?.(product._id, 1, product)}
                  className={`px-3.5 py-1.5 rounded-xl border text-xs font-extrabold uppercase tracking-wide shadow-2xs transition-colors ${
                    isOutOfStock
                      ? 'bg-[#F8FAFC] border-[#CBD5E1] text-[#94A3B8] cursor-not-allowed'
                      : 'bg-white hover:bg-[#ECFDF5] border-[#047857] text-[#047857] cursor-pointer'
                  }`}
                >
                  ADD
                </button>
              ) : (
                <div className="inline-flex items-center rounded-xl border border-[#047857] bg-[#047857] text-white overflow-hidden shadow-xs">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeCartQty?.(product._id, Math.max(0, qty - 1), product)
                    }
                    className="h-7 w-7 flex items-center justify-center hover:bg-[#065F46] cursor-pointer"
                    aria-label={`Remove ${product.name}`}
                  >
                    <Minus className="h-3 w-3 stroke-[2.5]" />
                  </button>
                  <span className="px-2 text-xs font-mono font-extrabold">{qty}</span>
                  <button
                    type="button"
                    onClick={() => onChangeCartQty?.(product._id, qty + 1, product)}
                    className="h-7 w-7 flex items-center justify-center hover:bg-[#065F46] cursor-pointer"
                    aria-label={`Add ${product.name}`}
                  >
                    <Plus className="h-3 w-3 stroke-[2.5]" />
                  </button>
                </div>
              ))}
          </div>
          {isOutOfStock && (
            <div className="rounded-lg bg-red-50 border border-red-200 px-2 py-1 text-center text-[11px] font-extrabold uppercase tracking-wide text-[#DC2626]">
              Out of Stock
            </div>
          )}
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-4">
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="h-40 rounded-2xl bg-white border border-[#E2E8F0] animate-pulse"
            />
          ))}
        </div>
      ) : !showingDishes ? (
        <>
          {/* Search Bar on Category Home */}
          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-3.5 shadow-xs">
            <div className="relative">
              <Search className="h-4 w-4 text-[#475569] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search for dishes, sodas, burgers, pizzas..."
                className="w-full h-10 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] pl-10 pr-3.5 text-sm text-[#0F172A] placeholder:text-gray-400 focus:bg-white focus:border-[#047857] focus:outline-none"
              />
            </div>
          </div>

          {/* Step 1: Category Grid with Full Category Images */}
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#475569]">
                Select Category
              </h2>
              <span className="text-xs font-semibold text-[#64748B]">
                {categoryCards.length} categories
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
              {categoryCards.map((cat) => (
                <button
                  key={cat.name}
                  type="button"
                  onMouseEnter={() => prefetchCategoryVideo(cat.name)}
                  onTouchStart={() => prefetchCategoryVideo(cat.name)}
                  onClick={() => {
                    prefetchCategoryVideo(cat.name);
                    setSelectedCategory(cat.name);
                    setDietFilter('all');
                    setMrpSubcategory('all');
                  }}
                  className="group rounded-2xl bg-white border border-[#E2E8F0] hover:border-[#047857] overflow-hidden text-left shadow-xs hover:shadow-md transition-all cursor-pointer flex flex-col"
                >
                  <div className="relative h-28 sm:h-40 w-full bg-white border-b border-[#F1F5F9] p-2 overflow-hidden flex items-center justify-center">
                    <ProductImage
                      src={cat.image}
                      alt={cat.name}
                      category={cat.name}
                      variant="banner"
                      className="h-full w-full group-hover:scale-105 transition-transform duration-300"
                    />
                    <span className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#ECFDF5]/95 text-[#065F46] border border-[#A7F3D0] shadow-xs">
                      {cat.count} {cat.count === 1 ? 'item' : 'items'}
                    </span>
                  </div>
                  <div className="p-2.5 sm:p-3 flex items-center justify-between gap-1.5">
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-extrabold text-[#0F172A] truncate">
                        {cat.name}
                      </p>
                      <p className="text-[10px] sm:text-[11px] text-[#475569] mt-0.5">
                        {cat.vegCount > 0 ? `${cat.vegCount} Veg` : ''}
                        {cat.vegCount > 0 && cat.nonVegCount > 0 ? ' • ' : ''}
                        {cat.nonVegCount > 0 ? `${cat.nonVegCount} Non-Veg` : ''}
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 text-[#047857] shrink-0 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </button>
              ))}
            </div>
          </div>
        </>
      ) : (
        /* Step 2: Swiggy-Style Top Hero Image + Search/Diet Bar + 2-Per-Row Square Product Cards */
        <div className="space-y-4">
          {!isSearching && !useShellBack && (
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('');
                setDietFilter('all');
                setMrpSubcategory('all');
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-xs sm:text-sm font-extrabold shadow-sm transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Categories</span>
            </button>
          )}

          {/* 1. Top Category Hero Video / Image */}
          {!isSearching && selectedCategoryCard && (() => {
            const heroVideoSrc = getCategoryHeroVideo(selectedCategoryCard.name);
            return (
              <div className="relative h-44 sm:h-56 w-full rounded-2xl overflow-hidden bg-white border border-[#E2E8F0] shadow-sm">
                {heroVideoSrc && !videoFailed ? (
                  <video
                    key={heroVideoSrc}
                    src={heroVideoSrc}
                    poster={selectedCategoryCard.image || undefined}
                    autoPlay
                    loop
                    muted
                    playsInline
                    preload="auto"
                    onError={() => setVideoFailed(true)}
                    className="h-full w-full object-cover object-center"
                  />
                ) : (
                  <ProductImage
                    src={selectedCategoryCard.image}
                    alt={selectedCategoryCard.name}
                    category={selectedCategoryCard.name}
                    variant="banner"
                    className="h-full w-full"
                  />
                )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/45 to-transparent p-4 flex items-end justify-between gap-3">
                <div>
                  <h2 className="text-lg sm:text-2xl font-extrabold text-white leading-tight">
                    {selectedCategoryCard.name}
                  </h2>
                  <p className="text-xs text-white/90 mt-0.5">
                    {selectedCategoryCard.count}{' '}
                    {selectedCategoryCard.count === 1 ? 'dish' : 'dishes'} available
                    {selectedCategoryCard.vegCount > 0 ? ` • ${selectedCategoryCard.vegCount} Veg` : ''}
                    {selectedCategoryCard.nonVegCount > 0 ? ` • ${selectedCategoryCard.nonVegCount} Non-Veg` : ''}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-[#047857] text-white text-[11px] font-extrabold shrink-0">
                  Open Now
                </span>
              </div>
            </div>
            );
          })()}

          {/* Search & Veg / Non-Veg Filter Bar */}
          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-3.5 shadow-xs flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-[#475569] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  selectedCategory
                    ? `Search in ${selectedCategory}...`
                    : 'Search for dishes...'
                }
                className="w-full h-10 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] pl-10 pr-3.5 text-sm text-[#0F172A] placeholder:text-gray-400 focus:bg-white focus:border-[#047857] focus:outline-none"
              />
            </div>

            <div className="inline-flex items-center gap-1.5 bg-[#F1F5F9] p-1 rounded-xl border border-[#E2E8F0] shrink-0">
              {[
                { key: 'all', label: 'All' },
                { key: 'veg', label: 'Veg' },
                { key: 'non_veg', label: 'Non-Veg' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setDietFilter(opt.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    dietFilter === opt.key
                      ? 'bg-[#047857] text-white shadow-xs'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* MRP Items Subcategory Filter Pills */}
          {!isSearching && selectedCategory.toLowerCase() === 'mrp items' && (
            <div className="flex items-center gap-2 flex-wrap">
              {[
                { key: 'all', label: 'All MRP' },
                ...MRP_SUBCATEGORIES,
              ].map((sub) => (
                <button
                  key={sub.key}
                  type="button"
                  onClick={() => setMrpSubcategory(sub.key)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold border transition-colors cursor-pointer ${
                    mrpSubcategory === sub.key
                      ? 'bg-[#047857] text-white border-[#047857] shadow-xs'
                      : 'bg-white text-[#475569] border-[#CBD5E1] hover:border-[#047857] hover:text-[#0F172A]'
                  }`}
                >
                  {sub.label}
                </button>
              ))}
            </div>
          )}

          {/* 2. Square Product Cards (2 in a row on mobile, 3-4 on larger screens) */}
          {visibleDishes.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[#E2E8F0] p-10 text-center">
              <BookOpen className="h-10 w-10 text-[#94A3B8] mx-auto mb-2" />
              <p className="text-sm font-bold text-[#0F172A]">No matching dishes</p>
              <p className="text-xs text-[#475569] mt-1">
                Try switching Veg/Non-Veg filter or clearing your search.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {vegDishes.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                      <span className="h-4 w-4 rounded border border-emerald-600 bg-white flex items-center justify-center">
                        <span className="h-2 w-2 rounded-full bg-emerald-600" />
                      </span>
                      <h3 className="text-sm sm:text-base font-extrabold text-[#0F172A]">
                        Veg ({vegDishes.length})
                      </h3>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
                    {vegDishes.map(renderSquareDishCard)}
                  </div>
                </section>
              )}

              {nonVegDishes.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                      <span className="h-4 w-4 rounded border border-red-600 bg-white flex items-center justify-center">
                        <span className="h-2 w-2 rounded-full bg-red-600" />
                      </span>
                      <h3 className="text-sm sm:text-base font-extrabold text-[#0F172A]">
                        Non-Veg ({nonVegDishes.length})
                      </h3>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
                    {nonVegDishes.map(renderSquareDishCard)}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
