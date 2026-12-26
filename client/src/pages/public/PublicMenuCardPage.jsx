import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  Phone,
  QrCode,
  ShoppingBag,
  User,
  X,
  XCircle,
} from 'lucide-react';
import SnackExchangeLogo from '../../components/common/SnackExchangeLogo';
import MenuCardBooklet from '../../components/menu/MenuCardBooklet';
import { useSocket } from '../../hooks/useSocket';
import { useToast } from '../../hooks/useToast';
import {
  createMenuOrderRequest,
  getMenuOrderRequestStatus,
} from '../../services/order.service';
import { getPublicShopSettings } from '../../services/product.service';
import { formatINR } from '../../utils/currency';

const formatCountdown = (totalSec) => {
  const safe = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

export default function PublicMenuCardPage() {
  const { socket } = useSocket();
  const { showError, showSuccess } = useToast();
  const [durationMin, setDurationMin] = useState(5);
  const [remainingSec, setRemainingSec] = useState(5 * 60);
  const [expired, setExpired] = useState(false);
  const alertedRef = useRef(false);

  // Cart & Order Request state
  const [productMap, setProductMap] = useState({});
  const [cartQuantities, setCartQuantities] = useState({});
  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [activeRequest, setActiveRequest] = useState(null);

  useEffect(() => {
    let mounted = true;
    getPublicShopSettings()
      .then((res) => {
        if (!mounted) return;
        const mins = Math.max(1, Number(res?.data?.menuCardDurationMin || 5));
        setDurationMin(mins);
        setRemainingSec(mins * 60);
        alertedRef.current = false;
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!socket) return undefined;
    const onSettings = (payload) => {
      if (payload?.menuCardDurationMin) {
        const mins = Math.max(1, Number(payload.menuCardDurationMin));
        setDurationMin(mins);
        setRemainingSec(mins * 60);
        setExpired(false);
        alertedRef.current = false;
      }
    };
    socket.on('shop:settings', onSettings);
    return () => socket.off('shop:settings', onSettings);
  }, [socket]);

  useEffect(() => {
    if (expired) return undefined;
    const timer = setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setExpired(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [expired, durationMin]);

  // Listen for counter person Accept / Reject confirmation
  useEffect(() => {
    if (!activeRequest?._id) return undefined;

    const handleUpdated = (updated) => {
      if (String(updated?._id) !== String(activeRequest._id)) return;
      if (updated.status !== activeRequest.status) {
        setActiveRequest((prev) => (prev ? { ...prev, ...updated } : updated));
        if (updated.status === 'accepted') {
          showSuccess(
            `Your order ${updated.requestCode} has been confirmed by the counter!`,
            'Order Confirmed'
          );
        } else if (updated.status === 'rejected') {
          showError(
            `Your order ${updated.requestCode} was declined by the counter.`,
            'Order Rejected'
          );
        }
      }
    };

    if (socket) {
      socket.on('menu-order:updated', handleUpdated);
    }

    let pollId;
    if (activeRequest.status === 'pending') {
      pollId = setInterval(() => {
        getMenuOrderRequestStatus(activeRequest._id)
          .then((res) => {
            if (res?.data?.orderRequest) handleUpdated(res.data.orderRequest);
          })
          .catch(() => {});
      }, 4000);
    }

    return () => {
      if (socket) socket.off('menu-order:updated', handleUpdated);
      if (pollId) clearInterval(pollId);
    };
  }, [activeRequest, socket, showSuccess, showError]);

  const handleProductsLoaded = useCallback((list) => {
    const next = {};
    (list || []).forEach((p) => {
      if (p?._id) next[p._id] = p;
    });
    setProductMap(next);
  }, []);

  const handleChangeCartQty = useCallback((productId, nextQty, productObj) => {
    if (productObj?._id) {
      setProductMap((prev) => ({ ...prev, [productObj._id]: productObj }));
    }
    setCartQuantities((prev) => {
      const updated = { ...prev };
      if (nextQty <= 0) delete updated[productId];
      else updated[productId] = nextQty;
      return updated;
    });
  }, []);

  const cartItems = useMemo(
    () =>
      Object.entries(cartQuantities)
        .filter(([, qty]) => qty > 0)
        .map(([id, qty]) => {
          const prod = productMap[id];
          return prod
            ? {
                productId: id,
                name: prod.name,
                quantity: qty,
                unitPrice: Number(prod.currentPrice || 0),
                lineTotal: Number(prod.currentPrice || 0) * qty,
              }
            : null;
        })
        .filter(Boolean),
    [cartQuantities, productMap]
  );

  const totalCartQty = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems]
  );

  const totalCartAmount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.lineTotal, 0),
    [cartItems]
  );

  const handleConfirmOrder = async (e) => {
    e.preventDefault();
    const cleanName = customerName.trim();
    const cleanPhone = customerPhone.trim();
    if (cleanName.length < 2) {
      showError('Please enter your name (at least 2 characters).');
      return;
    }
    if (!/^[0-9+\-\s()]{7,20}$/.test(cleanPhone)) {
      showError('Please enter a valid phone number.');
      return;
    }
    if (cartItems.length === 0) {
      showError('Your cart is empty.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await createMenuOrderRequest({
        customerName: cleanName,
        customerPhone: cleanPhone,
        items: cartItems.map((i) => ({ productId: i.productId, quantity: i.quantity })),
      });
      const created = res?.data?.orderRequest;
      setActiveRequest(created);
      setCartQuantities({});
      setOrderModalOpen(false);
      showSuccess(
        `Order ${created?.requestCode || ''} sent to counter! Waiting for confirmation.`,
        'Order Sent'
      );
    } catch (err) {
      showError(err.message || 'Could not send order request.');
    } finally {
      setSubmitting(false);
    }
  };

  const showTenSecAlert = !expired && remainingSec > 0 && remainingSec <= 10;

  return (
    <div className="min-h-screen w-full bg-[#F1F5F9] text-[#0F172A] flex flex-col pb-24">
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/95 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <SnackExchangeLogo />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!expired && (
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-mono font-extrabold border ${
                  showTenSecAlert
                    ? 'bg-red-50 border-red-300 text-red-700 animate-pulse'
                    : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569]'
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                {formatCountdown(remainingSec)}
              </span>
            )}
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-xs font-extrabold">
              <BookOpen className="h-3.5 w-3.5 text-[#047857]" />
              <span className="hidden sm:inline">Digital Menu Card</span>
              <span className="sm:hidden">Menu</span>
            </div>
          </div>
        </div>
      </header>

      {showTenSecAlert && (
        <div className="sticky top-16 z-30 bg-red-600 text-white px-4 py-3 shadow-lg">
          <div className="max-w-7xl mx-auto flex items-center justify-center gap-2.5 text-center">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <p className="text-xs sm:text-sm font-extrabold">
              Menu card session expires in {remainingSec} second{remainingSec === 1 ? '' : 's'}! Please scan the QR again for the menu card.
            </p>
          </div>
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-5 space-y-4">
        {activeRequest && (
          <div
            className={`rounded-2xl border p-4 shadow-sm flex items-start justify-between gap-3 ${
              activeRequest.status === 'accepted'
                ? 'bg-[#ECFDF5] border-[#047857] text-[#065F46]'
                : activeRequest.status === 'rejected'
                  ? 'bg-red-50 border-red-300 text-red-800'
                  : 'bg-amber-50 border-amber-300 text-amber-900'
            }`}
          >
            <div className="flex items-start gap-3">
              {activeRequest.status === 'accepted' ? (
                <CheckCircle2 className="h-5 w-5 text-[#047857] shrink-0 mt-0.5" />
              ) : activeRequest.status === 'rejected' ? (
                <XCircle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
              ) : (
                <Clock className="h-5 w-5 text-amber-600 shrink-0 mt-0.5 animate-pulse" />
              )}
              <div>
                <p className="text-sm font-extrabold">
                  {activeRequest.status === 'accepted'
                    ? `Order Confirmed! (${activeRequest.requestCode})`
                    : activeRequest.status === 'rejected'
                      ? `Order Declined (${activeRequest.requestCode})`
                      : `Order Request Sent (${activeRequest.requestCode})`}
                </p>
                <p className="text-xs mt-0.5">
                  {activeRequest.status === 'accepted'
                    ? `Thank you, ${activeRequest.customerName}! Your order (${formatINR(activeRequest.totalAmount)}) has been confirmed by the counter.`
                    : activeRequest.status === 'rejected'
                      ? 'Please check with the counter person for assistance.'
                      : 'Waiting for the counter person to accept your order...'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveRequest(null)}
              className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
              aria-label="Dismiss status"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {expired ? (
          <div className="max-w-md mx-auto mt-10 rounded-3xl bg-white border border-[#E2E8F0] p-8 text-center shadow-md space-y-4">
            <div className="h-14 w-14 rounded-2xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center mx-auto">
              <QrCode className="h-7 w-7" />
            </div>
            <h1 className="text-xl font-extrabold text-[#0F172A]">
              Menu Card Session Expired
            </h1>
            <p className="text-sm text-[#475569] leading-relaxed">
              Your {durationMin}-minute menu card viewing session has ended. Please scan the Menu Card QR code on the display TV again to view the menu.
            </p>
          </div>
        ) : (
          <>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F172A]">
                Today&apos;s Menu Card
              </h1>
              <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
                Select dishes, add them to your cart, and send your order request to the counter.
              </p>
            </div>

            <MenuCardBooklet
              enableCart
              cartQuantities={cartQuantities}
              onChangeCartQty={handleChangeCartQty}
              onProductsLoaded={handleProductsLoaded}
            />
          </>
        )}
      </main>

      {/* Sticky Bottom Cart Bar */}
      {!expired && totalCartQty > 0 && (
        <div className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-[#E2E8F0] px-4 py-3 shadow-[0_-4px_20px_rgba(0,0,0,0.08)]">
          <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="h-10 w-10 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] flex items-center justify-center">
                <ShoppingBag className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-bold text-[#475569]">
                  {totalCartQty} {totalCartQty === 1 ? 'item' : 'items'} in cart
                </p>
                <p className="text-base font-mono font-extrabold text-[#0F172A]">
                  {formatINR(totalCartAmount)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOrderModalOpen(true)}
              className="px-6 py-3 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-sm font-extrabold shadow-md cursor-pointer transition-colors"
            >
              Order
            </button>
          </div>
        </div>
      )}

      {/* Customer Name & Phone Modal */}
      {orderModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Menu Order"
        >
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E2E8F0] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#047857] text-white">
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-5 w-5" />
                <div>
                  <h3 className="text-sm font-extrabold">Confirm Your Order</h3>
                  <p className="text-[11px] text-emerald-100">
                    {totalCartQty} {totalCartQty === 1 ? 'item' : 'items'} • {formatINR(totalCartAmount)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOrderModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
                aria-label="Close order modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmOrder} className="p-5 space-y-4">
              <div className="max-h-36 overflow-y-auto rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] p-3 space-y-1.5">
                {cartItems.map((item) => (
                  <div key={item.productId} className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#0F172A] truncate pr-2">
                      {item.name} × {item.quantity}
                    </span>
                    <span className="font-mono font-bold text-[#047857] shrink-0">
                      {formatINR(item.lineTotal)}
                    </span>
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0F172A] mb-1">
                  Your Name
                </label>
                <div className="relative">
                  <User className="h-4 w-4 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Enter your name"
                    className="w-full h-10 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] pl-9 pr-3 text-sm text-[#0F172A] focus:bg-white focus:border-[#047857] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0F172A] mb-1">
                  Phone Number
                </label>
                <div className="relative">
                  <Phone className="h-4 w-4 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="Enter phone number"
                    className="w-full h-10 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] pl-9 pr-3 text-sm text-[#0F172A] focus:bg-white focus:border-[#047857] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-sm font-extrabold shadow-md cursor-pointer disabled:opacity-60 transition-colors"
              >
                {submitting ? 'Sending Order...' : 'Confirm order'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
