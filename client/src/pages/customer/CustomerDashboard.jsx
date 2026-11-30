import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import ProductCard from '../../components/products/ProductCard';
import { getProducts } from '../../services/product.service';

export default function CustomerDashboard() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  const fetchCatalogue = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await getProducts();
      setProducts(response.data.products || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCatalogue();
  }, [fetchCatalogue]);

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
      description="Monitor active beverages and inspect current market price bounds."
      actions={
        <button
          type="button"
          onClick={fetchCatalogue}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-market-text cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Market
        </button>
      }
    >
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
            Try clearing your search filter or ask the shop owner to seed/activate products.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {filteredProducts.map((product) => (
            <ProductCard key={product._id} product={product} />
          ))}
        </div>
      )}
    </DashboardShell>
  );
}
