import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { RefreshCw, Search, Tv } from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import ProductCard from '../../components/products/ProductCard';
import CombinedMarketChart from '../../components/charts/CombinedMarketChart';
import OrderReceiptModal from '../../components/orders/OrderReceiptModal';
import { getProducts } from '../../services/product.service';
import { getMarketOverview } from '../../services/pricing.service';
import { createCustomerOrder } from '../../services/order.service';

export default function CustomerDashboard() {
  const navigate = useNavigate();
  const [products, setProducts] = useState([]);
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [buyingProductId, setBuyingProductId] = useState('');
  const [instantOrder, setInstantOrder] = useState(null);

  const fetchCatalogue = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
    }
    if (!silent) {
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
    const poll = setInterval(() => fetchCatalogue({ silent: true }), 10000);
    return () => clearInterval(poll);
  }, [fetchCatalogue]);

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
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-market-text"
          >
            <Tv className="h-3.5 w-3.5 text-market-blue" />
            Public TV Display
          </Link>
          <button
            type="button"
            onClick={() => fetchCatalogue()}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-market-text cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Market
          </button>
        </div>
      }
    >
      {/* Overall Multi-Beverage Market Chart */}
      <div className="bg-market-card border border-slate-800 rounded-xl p-5 sm:p-6 mb-6 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-semibold text-market-text">
              Overall Beverage Market Chart
            </h2>
            <p className="text-xs text-market-muted">
              Combined price movement comparison across all active beverages (click a card below for individual charts)
            </p>
          </div>
          <Link
            to="/tv"
            className="text-xs text-market-blue hover:underline font-medium shrink-0"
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
          <Search className="h-4 w-4 text-market-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search beverages (Mango, Orange, Grapes, Pineapple)..."
            className="w-full rounded-lg bg-market-card border border-slate-800 focus:border-market-blue focus:outline-none pl-10 pr-4 py-2.5 text-sm text-market-text placeholder:text-slate-500"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto">
          {categories.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => setSelectedCategory(category)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap border transition-colors cursor-pointer ${
                selectedCategory === category
                  ? 'bg-market-blue/15 text-market-blue border-market-blue/40'
                  : 'bg-market-card text-market-muted border-slate-800 hover:text-market-text'
              }`}
            >
              {category}
            </button>
          ))}
        </div>
      </div>

      {/* Content States */}
      {error && (
        <div className="rounded-xl bg-market-red/10 border border-market-red/30 p-4 text-sm text-red-300 mb-6">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((skeleton) => (
            <div
              key={skeleton}
              className="h-72 rounded-xl bg-market-card border border-slate-800 animate-pulse"
            />
          ))}
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="rounded-xl bg-market-card border border-slate-800 p-10 text-center">
          <p className="text-base font-semibold text-market-text">No beverages found</p>
          <p className="text-sm text-market-muted mt-1">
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
            className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-market-text cursor-pointer"
          >
            Track in My Orders
          </button>
        }
      />
    </DashboardShell>
  );
}
