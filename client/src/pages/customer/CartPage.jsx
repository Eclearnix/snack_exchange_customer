import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Minus,
  Plus,
  Receipt,
  RefreshCw,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import ProductImage from '../../components/products/ProductImage';
import OrderReceiptModal from '../../components/orders/OrderReceiptModal';
import { useCart } from '../../hooks/useCart';
import { getProducts } from '../../services/product.service';
import { createCustomerOrder } from '../../services/order.service';
import { formatINR } from '../../utils/currency';

export default function CartPage() {
  const navigate = useNavigate();
  const {
    items,
    totalItems,
    totalAmount,
    updateQuantity,
    removeFromCart,
    clearCart,
    syncWithLiveProducts,
    acceptUpdatedPrices,
  } = useCart();

  const [liveProducts, setLiveProducts] = useState([]);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState(null);

  const refreshMarketPrices = useCallback(async () => {
    try {
      const response = await getProducts();
      const list = response.data.products || [];
      setLiveProducts(list);
      syncWithLiveProducts(list);
    } catch {
      // Keep existing cart items if background refresh fails
    }
  }, [syncWithLiveProducts]);

  useEffect(() => {
    refreshMarketPrices();
    const poll = setInterval(refreshMarketPrices, 10000);
    return () => clearInterval(poll);
  }, [refreshMarketPrices]);

  const priceChangedItems = items.filter(
    (item) => item.livePrice !== undefined && item.livePrice !== item.unitPrice
  );

  const handleCheckout = async (e) => {
    e.preventDefault();
    if (!items.length) return;
    setError('');
    setSubmitting(true);

    try {
      const payload = {
        items: items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          expectedUnitPrice: item.livePrice ?? item.unitPrice,
        })),
        notes: notes.trim(),
      };

      const response = await createCustomerOrder(payload);
      setConfirmedOrder(response.data.order);
      clearCart();
      setNotes('');
    } catch (err) {
      setError(err.message);
      await refreshMarketPrices();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardShell
      title="Your Cart & Bill Checkout"
      description="Review quantities at the current market price and generate your physical shop collection bill."
      actions={
        <Link
          to="/customer/dashboard"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-market-text"
        >
          Continue Shopping
        </Link>
      }
    >
      {error && (
        <div className="mb-5 flex items-start gap-2.5 rounded-xl bg-market-red/10 border border-market-red/30 p-4 text-sm text-red-300">
          <AlertCircle className="h-4 w-4 text-market-red shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {priceChangedItems.length > 0 && (
        <div className="mb-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl bg-amber-500/10 border border-amber-500/30 p-4 text-xs text-amber-200">
          <div>
            <p className="font-semibold text-amber-300">Live Market Price Updated</p>
            <p className="mt-0.5">
              {priceChangedItems
                .map(
                  (i) =>
                    `${i.name}: ${formatINR(i.unitPrice)} → ${formatINR(i.livePrice)}`
                )
                .join(' • ')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => acceptUpdatedPrices(liveProducts)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 font-semibold text-amber-200 cursor-pointer shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Accept Updated Prices
          </button>
        </div>
      )}

      {items.length === 0 ? (
        <div className="bg-market-card border border-slate-800 rounded-xl p-12 text-center">
          <ShoppingBag className="h-10 w-10 text-market-muted mx-auto mb-3" />
          <h2 className="text-lg font-semibold text-market-text">Your cart is empty</h2>
          <p className="text-sm text-market-muted mt-1">
            Add beverages from the live market catalogue to generate an order bill.
          </p>
          <Link
            to="/customer/dashboard"
            className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-market-blue hover:bg-blue-500 text-xs font-semibold text-white"
          >
            Browse Beverages
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Cart Items */}
          <div className="lg:col-span-2 space-y-3">
            {items.map((item) => {
              const effectivePrice = item.livePrice ?? item.unitPrice;
              const lineTotal = effectivePrice * item.quantity;
              return (
                <div
                  key={item.productId}
                  className="bg-market-card border border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-4">
                    <ProductImage src={item.image} alt={item.name} className="h-14 w-14" />
                    <div>
                      <h3 className="font-semibold text-market-text">{item.name}</h3>
                      <p className="text-xs text-market-muted">
                        Unit Price:{' '}
                        <span className="font-mono text-market-text font-semibold">
                          {formatINR(effectivePrice)}
                        </span>
                      </p>
                      <p className="text-[11px] font-mono text-market-muted mt-0.5">
                        Available stock: {item.availableStock} bottles
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4">
                    <div className="inline-flex items-center rounded-lg bg-market-bg border border-slate-700">
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.productId, item.quantity - 1)}
                        className="p-2 text-market-muted hover:text-market-text cursor-pointer"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="px-3 text-sm font-mono font-semibold text-market-text">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={item.quantity >= item.availableStock}
                        onClick={() => updateQuantity(item.productId, item.quantity + 1)}
                        className="p-2 text-market-muted hover:text-market-text disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <p className="w-20 text-right font-mono font-bold text-market-text">
                      {formatINR(lineTotal)}
                    </p>

                    <button
                      type="button"
                      onClick={() => removeFromCart(item.productId)}
                      className="p-2 rounded-lg text-market-muted hover:text-market-red hover:bg-market-red/10 cursor-pointer"
                      title="Remove item"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Bill Summary & Confirmation */}
          <form
            onSubmit={handleCheckout}
            className="bg-market-card border border-slate-800 rounded-xl p-6 h-fit space-y-5"
          >
            <div className="pb-4 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Receipt className="h-5 w-5 text-market-blue" />
                <h2 className="text-base font-semibold">Bill Summary</h2>
              </div>
              <p className="text-xs text-market-muted mt-1">
                Prices lock at the moment you confirm your bill. Collect &amp; settle at the shop counter.
              </p>
            </div>

            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between text-market-muted">
                <span>Total Bottles</span>
                <span className="font-mono text-market-text">{totalItems}</span>
              </div>
              <div className="flex justify-between text-market-muted">
                <span>Collection Mode</span>
                <span className="text-market-text">Physical Shop Pickup</span>
              </div>
              <div className="flex justify-between text-lg font-bold pt-3 border-t border-slate-800">
                <span>Bill Total</span>
                <span className="font-mono text-market-green">{formatINR(totalAmount)}</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-market-muted mb-1.5">
                Pickup Note (Optional)
              </label>
              <input
                type="text"
                maxLength={200}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., Less ice / collect in 5 mins"
                className="w-full rounded-lg bg-market-bg border border-slate-700 focus:border-market-blue focus:outline-none px-3.5 py-2 text-xs text-market-text"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-market-green hover:bg-green-500 disabled:opacity-60 px-4 py-3 text-sm font-bold text-slate-950 transition-colors cursor-pointer"
            >
              <Receipt className="h-4 w-4" />
              {submitting ? 'Generating Bill...' : 'Confirm Order & Generate Bill'}
            </button>
          </form>
        </div>
      )}

      {/* Generated Order Bill Modal */}
      <OrderReceiptModal
        isOpen={Boolean(confirmedOrder)}
        order={confirmedOrder}
        onClose={() => setConfirmedOrder(null)}
        footerAction={
          <button
            type="button"
            onClick={() => {
              setConfirmedOrder(null);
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
