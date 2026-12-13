import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Calendar,
  Layers,
  Minus,
  Plus,
  Tag,
  TrendingDown,
  TrendingUp,
  Zap,
} from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import ProductImage from '../../components/products/ProductImage';
import ProductCardBackground from '../../components/products/ProductCardBackground';
import PriceHistoryChart from '../../components/charts/PriceHistoryChart';
import OrderReceiptModal from '../../components/orders/OrderReceiptModal';
import { useSocket } from '../../hooks/useSocket';
import { useToast } from '../../hooks/useToast';
import { getProductById } from '../../services/product.service';
import { getProductPriceHistory } from '../../services/pricing.service';
import { createCustomerOrder } from '../../services/order.service';
import { formatINR } from '../../utils/currency';

export default function ProductDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { socket, connected: socketConnected } = useSocket();
  const { showError, showSuccess } = useToast();

  const [product, setProduct] = useState(null);
  const [history, setHistory] = useState([]);
  const [qty, setQty] = useState(1);
  const [buying, setBuying] = useState(false);
  const [instantOrder, setInstantOrder] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadProduct = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) {
        setLoading(true);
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
          showError(err.message, 'Failed to Load Drink');
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [id, showError]
  );

  useEffect(() => {
    loadProduct();
    if (socketConnected) return undefined;
    const poll = setInterval(() => loadProduct({ silent: true }), 20000);
    return () => clearInterval(poll);
  }, [loadProduct, socketConnected]);

  // Real-time Socket.IO updates for this product & chart
  useEffect(() => {
    if (!socket) return undefined;

    const handlePriceUpdated = (payload) => {
      if (payload.productId !== id) return;
      setProduct((prev) =>
        prev
          ? {
              ...prev,
              currentPrice: payload.newPrice,
              pricing: {
                ...prev.pricing,
                demandState: payload.demandState || prev.pricing?.demandState || 'NORMAL',
                delta: payload.delta,
                direction: payload.direction,
              },
            }
          : prev
      );

      setHistory((prev) => [
        ...prev,
        {
          _id: `live-${Date.now()}`,
          productId: id,
          previousPrice: payload.previousPrice,
          newPrice: payload.newPrice,
          changeType: payload.changeType,
          reason: payload.reason,
          createdAt: payload.createdAt || new Date().toISOString(),
        },
      ].slice(-50));
    };

    const handleInventoryUpdated = (payload) => {
      if (payload.productId !== id) return;
      setProduct((prev) =>
        prev
          ? {
              ...prev,
              stock: {
                ...prev.stock,
                availableStock: payload.availableStock,
                lowStockThreshold: payload.lowStockThreshold,
                inStock: payload.inStock,
                isLowStock: payload.isLowStock,
                isOutOfStock: payload.isOutOfStock,
              },
            }
          : prev
      );
    };

    const handleDemandUpdated = (payload) => {
      if (payload.productId !== id) return;
      setProduct((prev) =>
        prev
          ? {
              ...prev,
              pricing: {
                ...prev.pricing,
                demandState: payload.demandState,
              },
            }
          : prev
      );
    };

    socket.on('priceUpdated', handlePriceUpdated);
    socket.on('inventoryUpdated', handleInventoryUpdated);
    socket.on('demandUpdated', handleDemandUpdated);

    return () => {
      socket.off('priceUpdated', handlePriceUpdated);
      socket.off('inventoryUpdated', handleInventoryUpdated);
      socket.off('demandUpdated', handleDemandUpdated);
    };
  }, [socket, id]);

  const span = product ? Math.max(product.maxPrice - product.minPrice, 1) : 1;
  const progress = product
    ? Math.min(100, Math.max(0, ((product.currentPrice - product.minPrice) / span) * 100))
    : 0;
  const delta = product?.pricing?.delta ?? 0;
  const direction = product?.pricing?.direction || 'neutral';
  const availableStock = product?.stock?.availableStock ?? 0;
  const isOutOfStock = availableStock === 0;

  const handleBuyNow = async () => {
    if (!product || isOutOfStock) return;
    setBuying(true);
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
      showSuccess(`Bill generated for ${qty} × ${product.name}!`, 'Counter Bill Generated');
      setQty(1);
      await loadProduct({ silent: true });
    } catch (err) {
      showError(err.message, 'Billing Failed');
      await loadProduct({ silent: true });
    } finally {
      setBuying(false);
    }
  };

  return (
    <DashboardShell
      title={product ? `${product.name} — Market Quote` : 'Beverage Details'}
      description="Inspect live market pricing trends, demand state, and buy bottles instantly."
    >
      {loading ? (
        <div className="h-80 rounded-2xl bg-white border border-[#E5E7EB] animate-pulse" />
      ) : product ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Primary Beverage Overview */}
            <div className="relative overflow-hidden lg:col-span-2 bg-white border border-[#E5E7EB] rounded-2xl p-6 sm:p-8 shadow-sm">
              <ProductCardBackground src={product.image} alt={product.name} />
              <div className="relative z-10 flex flex-col sm:flex-row sm:items-center gap-5 pb-6 border-b border-[#E5E7EB]">
                <ProductImage src={product.image} alt={product.name} className="h-24 w-24" />

                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-2xl font-extrabold text-[#113819]">{product.name}</h2>
                    <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded bg-[#DCF9E2] text-[#15803D]">
                      {product.name.slice(0, 4).toUpperCase()} / INR
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold border bg-[#DCF9E2] text-[#15803D] border-[#7CE08A]/25">
                      {product.pricing?.demandState || 'NORMAL'} DEMAND
                    </span>
                  </div>

                  <p className="text-sm text-[#6B7280] mt-3 leading-relaxed">
                    {product.description}
                  </p>
                </div>
              </div>

              <div className="relative z-10 grid grid-cols-1 sm:grid-cols-4 gap-4 mt-6">
                <div className="rounded-xl bg-[#F4FCF5] border border-[#E5E7EB] p-4">
                  <div className="flex items-center gap-2 text-xs text-[#6B7280]">
                    <Tag className="h-4 w-4 text-[#15803D]" />
                    Category
                  </div>
                  <p className="text-sm font-bold text-[#113819] mt-1.5">{product.category}</p>
                </div>

                <div className="rounded-xl bg-[#F4FCF5] border border-[#E5E7EB] p-4">
                  <div className="flex items-center gap-2 text-xs text-[#6B7280]">
                    <Layers className="h-4 w-4 text-[#15803D]" />
                    Availability
                  </div>
                  <p
                    className={`text-sm font-bold mt-1.5 ${
                      isOutOfStock
                        ? 'text-market-red'
                        : product.stock?.isLowStock
                          ? 'text-amber-600'
                          : 'text-emerald-600'
                    }`}
                  >
                    {isOutOfStock
                      ? 'Out of Stock'
                      : product.stock?.isLowStock
                        ? 'Low Stock'
                        : 'In Stock'}
                  </p>
                </div>

                <div className="rounded-xl bg-[#F4FCF5] border border-[#E5E7EB] p-4">
                  <div className="flex items-center gap-2 text-xs text-[#6B7280]">
                    <Layers className="h-4 w-4 text-[#15803D]" />
                    Pricing Unit
                  </div>
                  <p className="text-sm font-bold text-[#113819] mt-1.5">Per Bottle (INR)</p>
                </div>

                <div className="rounded-xl bg-[#F4FCF5] border border-[#E5E7EB] p-4">
                  <div className="flex items-center gap-2 text-xs text-[#6B7280]">
                    <Calendar className="h-4 w-4 text-[#15803D]" />
                    Last Updated
                  </div>
                  <p className="text-sm font-mono font-semibold text-[#113819] mt-1.5">
                    {new Date(product.updatedAt).toLocaleDateString('en-IN')}
                  </p>
                </div>
              </div>
            </div>

            {/* Market Price & Purchase Card */}
            <div className="bg-white border border-[#E5E7EB] rounded-2xl p-6 flex flex-col justify-between shadow-sm">
              <div>
                <div className="flex items-center justify-between">
                  <p className="text-xs uppercase tracking-wider text-[#15803D] font-bold">
                    Current Market Price
                  </p>
                  {direction === 'up' ? (
                    <span className="inline-flex items-center gap-1 text-xs font-mono font-bold text-emerald-600">
                      <TrendingUp className="h-4 w-4" />
                      +{formatINR(delta)}
                    </span>
                  ) : direction === 'down' ? (
                    <span className="inline-flex items-center gap-1 text-xs font-mono font-bold text-market-red">
                      <TrendingDown className="h-4 w-4" />
                      {formatINR(delta)}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-mono text-[#6B7280]">
                      <Minus className="h-4 w-4" />
                      Unchanged
                    </span>
                  )}
                </div>

                <p className="text-4xl font-extrabold font-mono text-[#113819] mt-2">
                  {formatINR(product.currentPrice)}
                </p>
                <p className="text-xs text-[#6B7280] mt-1">
                  Live counter rate per bottle
                </p>

                <div className="mt-5 rounded-xl bg-[#F4FCF5] border border-[#E5E7EB] p-4">
                  <div className="flex justify-between text-xs text-[#6B7280] mb-2">
                    <span>Configured Price Band</span>
                    <span className="font-mono font-semibold text-[#113819]">
                      {formatINR(product.minPrice)} – {formatINR(product.maxPrice)}
                    </span>
                  </div>

                  <div className="h-2 w-full rounded-full bg-gray-200 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#7CE08A]"
                      style={{ width: `${progress}%` }}
                    />
                  </div>

                  <div className="flex justify-between text-[11px] font-mono text-[#6B7280] mt-2">
                    <span>Floor: {formatINR(product.minPrice)}</span>
                    <span>Cap: {formatINR(product.maxPrice)}</span>
                  </div>
                </div>
              </div>

              {/* Quantity & Single Buy Now */}
              <div className="mt-6 space-y-3 pt-4 border-t border-[#E5E7EB]">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#6B7280]">Quantity</span>
                  <div className="inline-flex items-center rounded-lg bg-[#FAFAFC] border border-[#E5E7EB]">
                    <button
                      type="button"
                      disabled={isOutOfStock || qty <= 1}
                      onClick={() => setQty((q) => Math.max(1, q - 1))}
                      className="p-2 text-[#6B7280] hover:text-[#113819] disabled:opacity-40 cursor-pointer"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="px-3 text-sm font-mono font-bold text-[#113819]">
                      {qty}
                    </span>
                    <button
                      type="button"
                      disabled={isOutOfStock || qty >= availableStock}
                      onClick={() => setQty((q) => Math.min(availableStock, q + 1))}
                      className="p-2 text-[#6B7280] hover:text-[#113819] disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#6B7280]">Bill Total</span>
                  <span className="font-mono font-extrabold text-[#113819] text-sm">
                    {formatINR(product.currentPrice * qty)}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={isOutOfStock || buying}
                  onClick={handleBuyNow}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7CE08A] to-[#5CD16D] hover:brightness-95 px-4 py-3 text-xs font-extrabold text-[#113819] shadow-sm transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Zap className="h-4 w-4" />
                  {buying ? 'Generating Bill...' : isOutOfStock ? 'Unavailable' : 'BUY NOW — Generate Bill'}
                </button>
              </div>
            </div>
          </div>

          {/* Interactive Price History Chart */}
          <div className="bg-white border border-[#E5E7EB] rounded-2xl p-6 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
              <div>
                <h3 className="text-base font-bold text-[#113819]">Live Price History Chart</h3>
                <p className="text-xs text-[#6B7280]">
                  Real-time INR price fluctuations driven by demand, stock levels, and price breaks.
                </p>
              </div>
              <span className="text-xs font-mono text-[#6B7280]">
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
            className="px-4 py-2 rounded-xl bg-white hover:bg-gray-50 border border-[#E5E7EB] text-xs font-semibold text-[#113819] cursor-pointer"
          >
            View All Bills
          </button>
        }
      />
    </DashboardShell>
  );
}
