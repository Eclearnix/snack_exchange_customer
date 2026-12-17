import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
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
import { useSocket } from '../../hooks/useSocket';
import { useToast } from '../../hooks/useToast';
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

  const { socket, connected: socketConnected } = useSocket();
  const { showError, showSuccess } = useToast();
  const [liveProducts, setLiveProducts] = useState([]);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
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
    if (socketConnected) return undefined;
    const poll = setInterval(refreshMarketPrices, 20000);
    return () => clearInterval(poll);
  }, [refreshMarketPrices, socketConnected]);

  useEffect(() => {
    if (!socket) return undefined;
    const handleSync = () => refreshMarketPrices();

    socket.on('priceUpdated', handleSync);
    socket.on('priceBreakTriggered', handleSync);
    socket.on('inventoryUpdated', handleSync);

    return () => {
      socket.off('priceUpdated', handleSync);
      socket.off('priceBreakTriggered', handleSync);
      socket.off('inventoryUpdated', handleSync);
    };
  }, [socket, refreshMarketPrices]);

  const priceChangedItems = items.filter(
    (item) => item.livePrice !== undefined && item.livePrice !== item.unitPrice
  );

  const handleCheckout = async (e) => {
    e.preventDefault();
    if (!items.length) return;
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
      showSuccess('Order placed! Your shop collection bill is ready.', 'Order Confirmed');
    } catch (err) {
      showError(err.message, 'Checkout Failed');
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
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-gray-50 border border-[#E2E8F0] text-xs font-semibold text-[#0F172A] shadow-sm"
        >
          Continue Shopping
        </Link>
      }
    >
      {priceChangedItems.length > 0 && (
        <div className="mb-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-800">
          <div>
            <p className="font-bold text-amber-900">Live Market Price Updated</p>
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
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 border border-amber-300 font-semibold text-amber-900 cursor-pointer shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Accept Updated Prices
          </button>
        </div>
      )}

      {items.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-12 text-center shadow-sm">
          <ShoppingBag className="h-10 w-10 text-[#047857] mx-auto mb-3" />
          <h2 className="text-lg font-bold text-[#0F172A]">Your cart is empty</h2>
          <p className="text-sm text-[#475569] mt-1">
            Add beverages from the live market catalogue to generate an order bill.
          </p>
          <Link
            to="/customer/dashboard"
            className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#047857] to-[#047857] hover:brightness-95 text-xs font-bold text-white shadow-md shadow-[#047857]/20"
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
                  className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm"
                >
                  <div className="flex items-center gap-4">
                    <ProductImage src={item.image} alt={item.name} className="h-14 w-14" />
                    <div>
                      <h3 className="font-bold text-[#0F172A]">{item.name}</h3>
                      <p className="text-xs text-[#475569]">
                        Unit Price:{' '}
                        <span className="font-mono text-[#0F172A] font-bold">
                          {formatINR(effectivePrice)}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4">
                    <div className="inline-flex items-center rounded-lg bg-[#FAFAFC] border border-[#E2E8F0]">
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.productId, item.quantity - 1)}
                        className="p-2 text-[#475569] hover:text-[#0F172A] cursor-pointer"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="px-3 text-sm font-mono font-bold text-[#0F172A]">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={item.quantity >= item.availableStock}
                        onClick={() => updateQuantity(item.productId, item.quantity + 1)}
                        className="p-2 text-[#475569] hover:text-[#0F172A] disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <p className="w-20 text-right font-mono font-extrabold text-[#0F172A]">
                      {formatINR(lineTotal)}
                    </p>

                    <button
                      type="button"
                      onClick={() => removeFromCart(item.productId)}
                      className="p-2 rounded-lg text-[#475569] hover:text-market-red hover:bg-red-50 cursor-pointer"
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
            className="bg-white border border-[#E2E8F0] rounded-2xl p-6 h-fit space-y-5 shadow-sm"
          >
            <div className="pb-4 border-b border-[#E2E8F0]">
              <div className="flex items-center gap-2">
                <Receipt className="h-5 w-5 text-[#047857]" />
                <h2 className="text-base font-bold text-[#0F172A]">Bill Summary</h2>
              </div>
              <p className="text-xs text-[#475569] mt-1">
                Prices lock at the moment you confirm your bill. Collect &amp; settle at the shop counter.
              </p>
            </div>

            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between text-[#475569]">
                <span>Total Bottles</span>
                <span className="font-mono font-semibold text-[#0F172A]">{totalItems}</span>
              </div>
              <div className="flex justify-between text-[#475569]">
                <span>Collection Mode</span>
                <span className="font-medium text-[#0F172A]">Physical Shop Pickup</span>
              </div>
              <div className="flex justify-between text-lg font-extrabold pt-3 border-t border-[#E2E8F0]">
                <span className="text-[#0F172A]">Bill Total</span>
                <span className="font-mono text-[#047857]">{formatINR(totalAmount)}</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#475569] mb-1.5">
                Pickup Note (Optional)
              </label>
              <input
                type="text"
                maxLength={200}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., Less ice / collect in 5 mins"
                className="w-full rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] focus:bg-white focus:border-[#047857] focus:ring-2 focus:ring-[#047857]/15 focus:outline-none px-3.5 py-2 text-xs text-[#0F172A]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#047857] to-[#047857] hover:brightness-95 disabled:opacity-60 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-[#047857]/25 transition-all cursor-pointer"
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
            className="px-4 py-2 rounded-xl bg-white hover:bg-gray-50 border border-[#E2E8F0] text-xs font-semibold text-[#0F172A] cursor-pointer"
          >
            Track in My Orders
          </button>
        }
      />
    </DashboardShell>
  );
}
