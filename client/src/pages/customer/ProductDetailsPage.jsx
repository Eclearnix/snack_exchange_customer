import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Layers,
  Minus,
  Tag,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import ProductImage from '../../components/products/ProductImage';
import PriceHistoryChart from '../../components/charts/PriceHistoryChart';
import { getProductById } from '../../services/product.service';
import { getProductPriceHistory } from '../../services/pricing.service';
import { formatINR } from '../../utils/currency';

export default function ProductDetailsPage() {
  const { id } = useParams();
  const [product, setProduct] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    const loadProduct = async ({ silent = false } = {}) => {
      if (!silent) {
        setLoading(true);
        setError('');
      }
      try {
        const [prodRes, histRes] = await Promise.all([
          getProductById(id),
          getProductPriceHistory(id, 40),
        ]);
        if (active) {
          setProduct(prodRes.data.product);
          setHistory(histRes.data.history || []);
        }
      } catch (err) {
        if (active && !silent) {
          setError(err.message);
        }
      } finally {
        if (active && !silent) {
          setLoading(false);
        }
      }
    };

    loadProduct();
    const poll = setInterval(() => loadProduct({ silent: true }), 10000);
    return () => {
      active = false;
      clearInterval(poll);
    };
  }, [id]);

  const span = product ? Math.max(product.maxPrice - product.minPrice, 1) : 1;
  const progress = product
    ? Math.min(100, Math.max(0, ((product.currentPrice - product.minPrice) / span) * 100))
    : 0;
  const delta = product?.pricing?.delta ?? 0;
  const direction = product?.pricing?.direction || 'neutral';

  return (
    <DashboardShell
      title={product ? `${product.name} — Market Quote` : 'Beverage Details'}
      description="Inspect live market pricing trends, demand state, and beverage specifications."
      actions={
        <Link
          to="/customer/dashboard"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-market-text"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Market
        </Link>
      }
    >
      {loading ? (
        <div className="h-80 rounded-xl bg-market-card border border-slate-800 animate-pulse" />
      ) : error ? (
        <div className="rounded-xl bg-market-red/10 border border-market-red/30 p-6 text-sm text-red-300">
          {error}
        </div>
      ) : product ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Primary Beverage Overview */}
            <div className="lg:col-span-2 bg-market-card border border-slate-800 rounded-xl p-6 sm:p-8">
              <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-6 border-b border-slate-800">
                <ProductImage src={product.image} alt={product.name} className="h-24 w-24" />

                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-2xl font-bold text-market-text">{product.name}</h2>
                    <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-800 text-market-muted">
                      {product.name.slice(0, 4).toUpperCase()} / INR
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-medium border bg-market-blue/10 text-market-blue border-market-blue/30">
                      {product.pricing?.demandState || 'NORMAL'} DEMAND
                    </span>
                  </div>

                  <p className="text-sm text-market-muted mt-3 leading-relaxed">
                    {product.description}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 mt-6">
                <div className="rounded-lg bg-market-bg/80 border border-slate-800 p-4">
                  <div className="flex items-center gap-2 text-xs text-market-muted">
                    <Tag className="h-4 w-4 text-market-blue" />
                    Category
                  </div>
                  <p className="text-sm font-semibold mt-1.5">{product.category}</p>
                </div>

                <div className="rounded-lg bg-market-bg/80 border border-slate-800 p-4">
                  <div className="flex items-center gap-2 text-xs text-market-muted">
                    <Layers className="h-4 w-4 text-market-blue" />
                    Available Stock
                  </div>
                  <p
                    className={`text-sm font-semibold font-mono mt-1.5 ${
                      (product.stock?.availableStock ?? 0) === 0
                        ? 'text-market-red'
                        : product.stock?.isLowStock
                          ? 'text-amber-400'
                          : 'text-market-green'
                    }`}
                  >
                    {product.stock?.availableStock ?? 0} bottles
                  </p>
                </div>

                <div className="rounded-lg bg-market-bg/80 border border-slate-800 p-4">
                  <div className="flex items-center gap-2 text-xs text-market-muted">
                    <Layers className="h-4 w-4 text-market-blue" />
                    Pricing Unit
                  </div>
                  <p className="text-sm font-semibold mt-1.5">Per Bottle (INR)</p>
                </div>

                <div className="rounded-lg bg-market-bg/80 border border-slate-800 p-4">
                  <div className="flex items-center gap-2 text-xs text-market-muted">
                    <Calendar className="h-4 w-4 text-market-blue" />
                    Last Updated
                  </div>
                  <p className="text-sm font-mono mt-1.5">
                    {new Date(product.updatedAt).toLocaleDateString('en-IN')}
                  </p>
                </div>
              </div>
            </div>

            {/* Market Price Card */}
            <div className="bg-market-card border border-slate-800 rounded-xl p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <p className="text-xs uppercase tracking-wider text-market-blue font-semibold">
                    Current Market Price
                  </p>
                  {direction === 'up' ? (
                    <span className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-market-green">
                      <TrendingUp className="h-4 w-4" />
                      +{formatINR(delta)}
                    </span>
                  ) : direction === 'down' ? (
                    <span className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-market-red">
                      <TrendingDown className="h-4 w-4" />
                      {formatINR(delta)}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-mono text-market-muted">
                      <Minus className="h-4 w-4" />
                      Unchanged
                    </span>
                  )}
                </div>

                <p className="text-4xl font-bold font-mono text-market-text mt-2">
                  {formatINR(product.currentPrice)}
                </p>
                <p className="text-xs text-market-muted mt-1">
                  Confirmed shop collection price per bottle
                </p>

                <div className="mt-6 rounded-lg bg-market-bg/80 border border-slate-800 p-4">
                  <div className="flex justify-between text-xs text-market-muted mb-2">
                    <span>Configured Price Band</span>
                    <span className="font-mono text-market-text">
                      {formatINR(product.minPrice)} – {formatINR(product.maxPrice)}
                    </span>
                  </div>

                  <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-market-blue"
                      style={{ width: `${progress}%` }}
                    />
                  </div>

                  <div className="flex justify-between text-[11px] font-mono text-market-muted mt-2">
                    <span>Floor: {formatINR(product.minPrice)}</span>
                    <span>Cap: {formatINR(product.maxPrice)}</span>
                  </div>
                </div>
              </div>

              <div className="mt-6 rounded-lg bg-slate-800/60 border border-slate-700/80 p-3.5 text-xs text-market-muted">
                Cart &amp; instant checkout at this confirmed market price will be enabled in Phase 6.
              </div>
            </div>
          </div>

          {/* Interactive Price History Chart */}
          <div className="bg-market-card border border-slate-800 rounded-xl p-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
              <div>
                <h3 className="text-base font-semibold">Live Price History Chart</h3>
                <p className="text-xs text-market-muted">
                  Historical INR price fluctuations driven by demand and shop owner price breaks.
                </p>
              </div>
              <span className="text-xs font-mono text-market-muted">
                {history.length} recorded quote(s)
              </span>
            </div>

            <PriceHistoryChart
              history={history}
              minPrice={product.minPrice}
              maxPrice={product.maxPrice}
              height={260}
            />
          </div>
        </div>
      ) : null}
    </DashboardShell>
  );
}
