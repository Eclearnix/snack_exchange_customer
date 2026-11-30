import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { RefreshCw, Search, Tv, Zap } from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import ProductCard from '../../components/products/ProductCard';
import CombinedMarketChart from '../../components/charts/CombinedMarketChart';
import OrderReceiptModal from '../../components/orders/OrderReceiptModal';
import { useSocket } from '../../hooks/useSocket';
import { getProducts } from '../../services/product.service';
import { getMarketOverview } from '../../services/pricing.service';
import { createCustomerOrder } from '../../services/order.service';
import { formatINR } from '../../utils/currency';

export default function CustomerDashboard() {
  const navigate = useNavigate();
  const { socket, connected: socketConnected } = useSocket();
  const [products, setProducts] = useState([]);
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [liveAlert, setLiveAlert] = useState('');
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [buyingProductId, setBuyingProductId] = useState('');
  const [instantOrder, setInstantOrder] = useState(null);

  const fetchCatalogue = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const [prodRes, overviewRes] = await Promise.all([
        getProducts(),
        getMarketOverview(40),
      ]);
      setProducts(prodRes.data.products || []);
      setOverview(overviewRes.data || null);
    } catch (err) {
      if (!silent) {
        setError(err.message);
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchCatalogue();
    if (socketConnected) return undefined;
    const fallbackPoll = setInterval(() => fetchCatalogue({ silent: true }), 20000);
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

      setOverview((prev) => {
        if (!prev) return prev;
        const nextProducts = (prev.products || []).map((p) =>
          p._id === payload.productId
            ? {
                ...p,
                currentPrice: payload.newPrice,
                delta: payload.delta,
                direction: payload.direction,
                demandState: payload.demandState || p.demandState,
              }
            : p
        );

        const lastPoint = prev.combinedSeries?.[prev.combinedSeries.length - 1] || {};
        const dt = new Date(payload.createdAt || Date.now());
        const nextPoint = {
          ...lastPoint,
          timestamp: dt.toISOString(),
          time: dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
          fullTime: dt.toLocaleString('en-IN'),
          [payload.name]: payload.newPrice,
        };

        return {
          ...prev,
          products: nextProducts,
          combinedSeries: [...(prev.combinedSeries || []), nextPoint].slice(-45),
        };
      });
    };

    const handlePriceBreak = (payload) => {
      setLiveAlert(
        `Price Break on ${payload.name}: ${formatINR(payload.previousPrice)} → ${formatINR(payload.newPrice)}`
      );
      setTimeout(() => setLiveAlert(''), 8000);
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
  }, [socket]);

  const handleBuyNow = async (product, qty) => {
    setBuyingProductId(product._id);
    setError('');
    try {
      const response = await createCustomerOrder({
        items: [
          {
            productId: product._id,
            quantity: qty,
            expectedUnitPrice: product.currentPrice,
          },
        ],
      });
      setInstantOrder(response.data.order);
      await fetchCatalogue({ silent: true });
    } catch (err) {
      setError(err.message);
      await fetchCatalogue({ silent: true });
    } finally {
      setBuyingProductId('');
    }
  };

  const categories = useMemo(() => {
    const unique = new Set(products.map((p) => p.category).filter(Boolean));
    return ['All', ...Array.from(unique)];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    return products.filter((product) => {
      const matchesCategory =
        selectedCategory === 'All' || product.category === selectedCategory;
      const matchesSearch =
        !query ||
        product.name.toLowerCase().includes(query) ||
        product.description.toLowerCase().includes(query);
      return matchesCategory && matchesSearch;
    });
  }, [products, search, selectedCategory]);

  return (
    <DashboardShell
      title="Beverage Market Catalogue"
      description="Monitor live beverage prices, overall market trends, and buy instantly at the current rate."
      actions={
        <div className="flex items-center gap-2">
          <Link
            to="/tv"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-gray-50 border border-[#E5E7EB] text-xs font-semibold text-[#1E1B4B] shadow-sm"
          >
            <Tv className="h-3.5 w-3.5 text-[#6D3FE0]" />
            Public TV Display
          </Link>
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
      {liveAlert && (
        <div className="mb-5 flex items-center gap-2.5 rounded-xl bg-[#F3EEFF] border border-[#6D3FE0]/30 px-4 py-3 text-xs font-semibold text-[#5B2BD6] shadow-sm">
          <Zap className="h-4 w-4 text-[#6D3FE0] shrink-0" />
          <span>{liveAlert}</span>
        </div>
      )}

      {/* Overall Multi-Beverage Market Chart */}
      <div className="bg-white border border-[#E5E7EB] rounded-2xl p-5 sm:p-6 mb-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-bold text-[#1E1B4B]">
              Overall Beverage Market Chart
            </h2>
            <p className="text-xs text-[#6B7280]">
              Live Socket.IO price movement comparison across all active beverages
            </p>
          </div>
          <Link
            to="/tv"
            className="text-xs text-[#6D3FE0] hover:text-[#5B2BD6] hover:underline font-semibold shrink-0"
          >
            Open Fullscreen TV Board →
          </Link>
        </div>

        <CombinedMarketChart
          products={overview?.products || []}
          combinedSeries={overview?.combinedSeries || []}
          height={240}
        />
      </div>

      {/* Search & Category Filter */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search beverages (Mango, Orange, Grapes, Pineapple)..."
            className="w-full rounded-xl bg-white border border-[#E5E7EB] focus:border-[#6D3FE0] focus:ring-2 focus:ring-[#6D3FE0]/15 focus:outline-none pl-10 pr-4 py-2.5 text-sm text-[#1E1B4B] placeholder:text-gray-400 shadow-sm"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto">
          {categories.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => setSelectedCategory(category)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
                selectedCategory === category
                  ? 'bg-[#6D3FE0] text-white border-[#6D3FE0] shadow-sm'
                  : 'bg-white text-[#6B7280] border-[#E5E7EB] hover:text-[#1E1B4B]'
              }`}
            >
              {category}
            </button>
          ))}
        </div>
      </div>

      {/* Content States */}
      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-700 mb-6">
          {error}
        </div>
      )}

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
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {filteredProducts.map((product) => (
            <ProductCard
              key={product._id}
              product={product}
              onBuyNow={handleBuyNow}
              buyingProductId={buyingProductId}
            />
          ))}
        </div>
      )}

      {/* Instant Buy Now Bill Modal */}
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
            Track in My Orders
          </button>
        }
      />
    </DashboardShell>
  );
}
