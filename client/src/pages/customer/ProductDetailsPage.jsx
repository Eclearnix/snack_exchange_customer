import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, Layers, ShieldCheck, Tag } from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import ProductImage from '../../components/products/ProductImage';
import { getProductById } from '../../services/product.service';
import { formatINR } from '../../utils/currency';

export default function ProductDetailsPage() {
  const { id } = useParams();
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    const loadProduct = async () => {
      setLoading(true);
      setError('');
      try {
        const response = await getProductById(id);
        if (active) {
          setProduct(response.data.product);
        }
      } catch (err) {
        if (active) {
          setError(err.message);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadProduct();
    return () => {
      active = false;
    };
  }, [id]);

  const span = product ? Math.max(product.maxPrice - product.minPrice, 1) : 1;
  const progress = product
    ? Math.min(100, Math.max(0, ((product.currentPrice - product.minPrice) / span) * 100))
    : 0;

  return (
    <DashboardShell
      title={product ? `${product.name} — Market Quote` : 'Beverage Details'}
      description="Inspect live market pricing bounds and beverage specifications."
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
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                      product.status === 'active'
                        ? 'bg-market-green/10 text-market-green border-market-green/30'
                        : 'bg-market-red/10 text-market-red border-market-red/30'
                    }`}
                  >
                    {product.status}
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
              <p className="text-xs uppercase tracking-wider text-market-blue font-semibold">
                Current Market Price
              </p>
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

            <div className="mt-6 rounded-lg bg-slate-800/60 border border-slate-700/80 p-4 text-xs text-market-muted flex items-start gap-2.5">
              <ShieldCheck className="h-4 w-4 text-market-blue shrink-0 mt-0.5" />
              <span>
                Inventory status, live price charts, and cart checkout will attach to this panel in Phases 4–7.
              </span>
            </div>
          </div>
        </div>
      ) : null}
    </DashboardShell>
  );
}
