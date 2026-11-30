import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Check,
  Layers,
  Minus,
  Plus,
  ShoppingCart,
  Tag,
  TrendingDown,
  TrendingUp,
  Zap,
} from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import ProductImage from '../../components/products/ProductImage';
import PriceHistoryChart from '../../components/charts/PriceHistoryChart';
import OrderReceiptModal from '../../components/orders/OrderReceiptModal';
import { useCart } from '../../hooks/useCart';
import { getProductById } from '../../services/product.service';
import { getProductPriceHistory } from '../../services/pricing.service';
import { createCustomerOrder } from '../../services/order.service';
import { formatINR } from '../../utils/currency';

export default function ProductDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { addToCart } = useCart();

  const [product, setProduct] = useState(null);
  const [history, setHistory] = useState([]);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const [buying, setBuying] = useState(false);
  const [instantOrder, setInstantOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadProduct = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) {
        setLoading(true);
        setError('');
      }
      try {
        const [prodRes, histRes] = await Promise.all([
          getProductById(id),
          getProductPriceHistory(id, 40),
        ]);
        setProduct(prodRes.data.product);
        setHistory(histRes.data.history || []);
      } catch (err) {
        if (!silent) {
          setError(err.message);
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [id]
  );

  useEffect(() => {
    loadProduct();
    const poll = setInterval(() => loadProduct({ silent: true }), 10000);
    return () => clearInterval(poll);
  }, [loadProduct]);

  const span = product ? Math.max(product.maxPrice - product.minPrice, 1) : 1;
  const progress = product
    ? Math.min(100, Math.max(0, ((product.currentPrice - product.minPrice) / span) * 100))
    : 0;
  const delta = product?.pricing?.delta ?? 0;
  const direction = product?.pricing?.direction || 'neutral';
  const availableStock = product?.stock?.availableStock ?? 0;
  const isOutOfStock = availableStock === 0;

  const handleAdd = () => {
    if (!product || isOutOfStock) return;
    addToCart(product, qty);
    setAdded(true);
    setTimeout(() => setAdded(false), 1800);
  };

  const handleBuyNow = async () => {
    if (!product || isOutOfStock) return;
    setBuying(true);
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
      setQty(1);
      await loadProduct({ silent: true });
    } catch (err) {
      setError(err.message);
      await loadProduct({ silent: true });
    } finally {
      setBuying(false);
    }
  };

  return (
    <DashboardShell
      title={product ? `${product.name} — Market Quote` : 'Beverage Details'}
      description="Inspect live market pricing trends, demand state, and buy bottles instantly."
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
      {error && !loading && (
        <div className="mb-5 rounded-xl bg-market-red/10 border border-market-red/30 p-4 text-sm text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="h-80 rounded-xl bg-market-card border border-slate-800 animate-pulse" />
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
                      isOutOfStock
                        ? 'text-market-red'
                        : product.stock?.isLowStock
                          ? 'text-amber-400'
                          : 'text-market-green'
                    }`}
                  >
                    {availableStock} bottles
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

            {/* Market Price & Purchase Card */}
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

                <div className="mt-5 rounded-lg bg-market-bg/80 border border-slate-800 p-4">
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

              {/* Quantity & Buy Now / Add to Cart */}
              <div className="mt-6 space-y-3 pt-4 border-t border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-market-muted">Quantity</span>
                  <div className="inline-flex items-center rounded-lg bg-market-bg border border-slate-700">
                    <button
                      type="button"
                      disabled={isOutOfStock || qty <= 1}
                      onClick={() => setQty((q) => Math.max(1, q - 1))}
                      className="p-2 text-market-muted hover:text-market-text disabled:opacity-40 cursor-pointer"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="px-3 text-sm font-mono font-semibold text-market-text">
                      {qty}
                    </span>
                    <button
                      type="button"
                      disabled={isOutOfStock || qty >= availableStock}
                      onClick={() => setQty((q) => Math.min(availableStock, q + 1))}
                      className="p-2 text-market-muted hover:text-market-text disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="text-market-muted">Bill Total</span>
                  <span className="font-mono font-bold text-market-text text-sm">
                    {formatINR(product.currentPrice * qty)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isOutOfStock || buying}
                    onClick={handleAdd}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      added
                        ? 'bg-market-blue text-white'
                        : 'bg-slate-800 hover:bg-slate-700 border border-slate-700 text-market-text'
                    }`}
                  >
                    {added ? (
                      <>
                        <Check className="h-4 w-4" />
                        Added
                      </>
                    ) : (
                      <>
                        <ShoppingCart className="h-4 w-4" />
                        Add to Cart
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={isOutOfStock || buying}
                    onClick={handleBuyNow}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-market-green hover:bg-green-500 px-3 py-2.5 text-xs font-bold text-slate-950 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    <Zap className="h-4 w-4" />
                    {buying ? 'Buying...' : isOutOfStock ? 'Unavailable' : 'Buy Now'}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Price History Chart */}
          <div className="bg-market-card border border-slate-800 rounded-xl p-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
              <div>
                <h3 className="text-base font-semibold">Live Price History Chart</h3>
                <p className="text-xs text-market-muted">
                  Historical INR price fluctuations driven by demand, stock levels, and price breaks.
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
