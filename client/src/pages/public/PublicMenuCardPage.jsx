import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronUp,
  ClipboardList,
  Clock,
  Minus,
  Phone,
  Plus,
  QrCode,
  ShoppingBag,
  User,
  X,
  XCircle,
} from 'lucide-react';
import SnackExchangeLogo from '../../components/common/SnackExchangeLogo';
import MenuCardBooklet from '../../components/menu/MenuCardBooklet';
import ProductImage from '../../components/products/ProductImage';
import { useSocket } from '../../hooks/useSocket';
import { useToast } from '../../hooks/useToast';
import {
  createMenuOrderRequest,
  getMenuOrderRequestStatus,
} from '../../services/order.service';
import { getPublicShopSettings } from '../../services/product.service';
import { formatINR } from '../../utils/currency';

const MY_ORDERS_STORAGE_KEY = 'se_public_menu_orders_v1';
const MENU_SESSION_STORAGE_KEY = 'se_public_menu_session_v1';

const getScanTokenFromUrl = () => {
  if (typeof window === 'undefined') return 'default';
  try {
    return new URLSearchParams(window.location.search).get('s') || 'default';
  } catch {
    return 'default';
  }
};

const readStoredSession = () => {
  try {
    const raw = localStorage.getItem(MENU_SESSION_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const writeStoredSession = (session) => {
  try {
    localStorage.setItem(MENU_SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // ignore storage errors
  }
};

const readStoredMyOrders = () => {
  try {
    const raw = localStorage.getItem(MY_ORDERS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const formatCountdown = (totalSec) => {
  const safe = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

export default function PublicMenuCardPage() {
  const { socket } = useSocket();
  const { showError, showSuccess } = useToast();
  const scanToken = useMemo(() => getScanTokenFromUrl(), []);
  const initialSession = useMemo(() => {
    const stored = readStoredSession();
    if (stored && stored.scanToken === scanToken && Number.isFinite(stored.expiresAt)) {
      const rem = Math.max(0, Math.floor((stored.expiresAt - Date.now()) / 1000));
      return {
        sessionId: stored.sessionId || `${scanToken}:${stored.expiresAt}`,
        durationMin: Number(stored.durationMin || 5),
        remainingSec: rem,
        expired: rem <= 0,
      };
    }
    return null;
  }, [scanToken]);

  const [sessionId, setSessionId] = useState(() => initialSession?.sessionId || '');
  const [durationMin, setDurationMin] = useState(() => initialSession?.durationMin ?? 5);
  const [remainingSec, setRemainingSec] = useState(() => initialSession?.remainingSec ?? 5 * 60);
  const [expired, setExpired] = useState(() => initialSession?.expired ?? false);
  const alertedRef = useRef(false);

  // Cart, My Orders & Order Request state
  const [view, setView] = useState('menu'); // 'menu' | 'my_orders'
  const [orderTab, setOrderTab] = useState('current'); // 'current' | 'past'
  const [myOrders, setMyOrders] = useState(() => readStoredMyOrders());
  const [productMap, setProductMap] = useState({});
  const [cartQuantities, setCartQuantities] = useState({});
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [advertisements, setAdvertisements] = useState({
    mode: 'images',
    images: [],
    video: '',
    slideIntervalSec: 4,
  });
  const [adSlideIdx, setAdSlideIdx] = useState(0);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [activeRequest, setActiveRequest] = useState(() => {
    const stored = readStoredMyOrders();
    const sid = initialSession?.sessionId;
    if (!sid) return null;
    return stored.find((o) => o.sessionId === sid) || null;
  });

  useEffect(() => {
    try {
      localStorage.setItem(MY_ORDERS_STORAGE_KEY, JSON.stringify(myOrders.slice(0, 30)));
    } catch {
      // ignore storage errors
    }
  }, [myOrders]);

  useEffect(() => {
    let mounted = true;
    getPublicShopSettings()
      .then((res) => {
        if (!mounted) return;
        const mins = Math.max(1, Number(res?.data?.menuCardDurationMin || 5));
        if (res?.data?.advertisements) {
          setAdvertisements(res.data.advertisements);
          setAdSlideIdx(0);
        }
        const stored = readStoredSession();
        if (stored && stored.scanToken === scanToken && Number.isFinite(stored.expiresAt)) {
          const rem = Math.max(0, Math.floor((stored.expiresAt - Date.now()) / 1000));
          setSessionId(stored.sessionId || `${scanToken}:${stored.expiresAt}`);
          setDurationMin(Number(stored.durationMin || mins));
          setRemainingSec(rem);
          setExpired(rem <= 0);
          return;
        }
        const expiresAt = Date.now() + mins * 60 * 1000;
        const nextSessionId = `${scanToken}:${expiresAt}`;
        writeStoredSession({ scanToken, sessionId: nextSessionId, durationMin: mins, expiresAt });
        setSessionId(nextSessionId);
        setActiveRequest(null);
        setDurationMin(mins);
        setRemainingSec(mins * 60);
        setExpired(false);
        alertedRef.current = false;
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [scanToken]);

  useEffect(() => {
    if (!socket) return undefined;
    const onSettings = (payload) => {
      if (payload?.advertisements) {
        setAdvertisements(payload.advertisements);
        setAdSlideIdx(0);
      }
      if (payload?.menuCardDurationMin) {
        const mins = Math.max(1, Number(payload.menuCardDurationMin));
        const expiresAt = Date.now() + mins * 60 * 1000;
        const nextSessionId = `${scanToken}:${expiresAt}`;
        writeStoredSession({ scanToken, sessionId: nextSessionId, durationMin: mins, expiresAt });
        setSessionId(nextSessionId);
        setDurationMin(mins);
        setRemainingSec(mins * 60);
        setExpired(false);
        alertedRef.current = false;
      }
    };
    socket.on('shop:settings', onSettings);
    return () => socket.off('shop:settings', onSettings);
  }, [socket, scanToken]);

  useEffect(() => {
    if (
      advertisements?.mode !== 'images' ||
      !Array.isArray(advertisements.images) ||
      advertisements.images.length <= 1
    ) {
      return undefined;
    }
    const sec = Math.max(2, Number(advertisements.slideIntervalSec || 4));
    const timer = setInterval(() => {
      setAdSlideIdx((prev) => (prev + 1) % advertisements.images.length);
    }, sec * 1000);
    return () => clearInterval(timer);
  }, [advertisements]);

  // Prevent mobile sideways edge-swipe from exiting QR Menu Card; route it to in-app Back
  const handleSwipeBack = useCallback(() => {
    if (orderModalOpen) {
      setOrderModalOpen(false);
      return true;
    }
    if (cartDrawerOpen) {
      setCartDrawerOpen(false);
      return true;
    }
    if (view === 'my_orders') {
      setView('menu');
      return true;
    }
    const evt = new CustomEvent('se:menu-back', { cancelable: true });
    const notCancelled = window.dispatchEvent(evt);
    return !notCancelled;
  }, [orderModalOpen, cartDrawerOpen, view]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    if (!window.history.state?.seMenuGuard) {
      window.history.pushState({ ...(window.history.state || {}), seMenuGuard: true }, '');
    }
    const onPopState = () => {
      handleSwipeBack();
      window.history.pushState({ ...(window.history.state || {}), seMenuGuard: true }, '');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [handleSwipeBack]);

  const swipeStartRef = useRef(null);
  const handleTouchStart = (e) => {
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    swipeStartRef.current = { x: t.clientX, y: t.clientY, time: Date.now() };
  };
  const handleTouchEnd = (e) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start || e.changedTouches.length !== 1) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = Math.abs(t.clientY - start.y);
    const dt = Date.now() - start.time;
    if (dx > 75 && dy < 45 && dt < 550) {
      handleSwipeBack();
    }
  };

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

  // Listen & poll for counter person Accept / Reject confirmation across all pending My Orders
  const applyOrderStatusUpdate = useCallback(
    (updated) => {
      if (!updated?._id) return;
      setMyOrders((prev) => {
        let changedTo = null;
        const next = prev.map((o) => {
          if (String(o._id) !== String(updated._id)) return o;
          if (o.status !== updated.status) {
            changedTo = updated.status;
          }
          return { ...o, ...updated };
        });
        if (changedTo === 'accepted') {
          showSuccess(
            `Order Confirmed! Your order ${updated.requestCode} has been accepted by the counter.`,
            'Order Confirmed'
          );
        } else if (changedTo === 'rejected') {
          showError(
            `Your order ${updated.requestCode} was declined by the counter.`,
            'Order Rejected'
          );
        }
        return next;
      });
      setActiveRequest((prev) =>
        prev && String(prev._id) === String(updated._id) ? { ...prev, ...updated } : prev
      );
    },
    [showSuccess, showError]
  );

  useEffect(() => {
    if (!socket) return undefined;
    socket.on('menu-order:updated', applyOrderStatusUpdate);
    return () => socket.off('menu-order:updated', applyOrderStatusUpdate);
  }, [socket, applyOrderStatusUpdate]);

  useEffect(() => {
    const pendingIds = myOrders.filter((o) => o.status === 'pending').map((o) => o._id);
    if (pendingIds.length === 0) return undefined;

    const checkPending = () => {
      pendingIds.forEach((id) => {
        getMenuOrderRequestStatus(id)
          .then((res) => {
            if (res?.data?.orderRequest) {
              applyOrderStatusUpdate(res.data.orderRequest);
            }
          })
          .catch(() => {});
      });
    };

    const pollId = setInterval(checkPending, 4000);
    return () => clearInterval(pollId);
  }, [myOrders, applyOrderStatusUpdate]);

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
                image: prod.image || '',
                category: prod.category || '',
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
    if (cleanPhone && !/^[0-9+\-\s()]{7,20}$/.test(cleanPhone)) {
      showError('Please enter a valid phone number or leave it blank.');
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
      if (created) {
        const taggedOrder = {
          ...created,
          sessionId: sessionId || scanToken,
        };
        setMyOrders((prev) => [taggedOrder, ...prev.filter((o) => o._id !== taggedOrder._id)]);
        setActiveRequest(taggedOrder);
        setOrderTab('current');
      }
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
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2">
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
            <button
              type="button"
              onClick={() => setView((v) => (v === 'my_orders' ? 'menu' : 'my_orders'))}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-extrabold cursor-pointer transition-colors ${
                view === 'my_orders'
                  ? 'bg-[#047857] border-[#047857] text-white'
                  : 'bg-white border-[#E2E8F0] hover:border-[#047857]/50 text-[#0F172A]'
              }`}
            >
              <ClipboardList className="h-3.5 w-3.5" />
              <span>My Orders</span>
              {myOrders.length > 0 && (
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                    view === 'my_orders'
                      ? 'bg-white text-[#047857]'
                      : 'bg-[#ECFDF5] text-[#047857]'
                  }`}
                >
                  {myOrders.length}
                </span>
              )}
            </button>
            <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-xs font-extrabold">
              <BookOpen className="h-3.5 w-3.5 text-[#047857]" />
              <span>Menu Card</span>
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

      <main
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-5 space-y-4"
      >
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
                    ? `Thank you, ${activeRequest.customerName}! Your order (${formatINR(activeRequest.totalAmount)}) is confirmed by the counter.`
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

        {view === 'my_orders' ? (() => {
          const currentOrders = myOrders.filter(
            (o) => sessionId && o.sessionId === sessionId
          );
          const pastOrders = myOrders.filter(
            (o) => !sessionId || o.sessionId !== sessionId
          );
          const activeOrderList = orderTab === 'past' ? pastOrders : currentOrders;

          return (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setView('menu')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-xs sm:text-sm font-extrabold shadow-sm cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back to Menu Card</span>
              </button>
              <h1 className="text-lg sm:text-xl font-extrabold text-[#0F172A]">My Orders</h1>
            </div>

            {/* Category Tabs: Current Orders vs Past Orders */}
            <div className="inline-flex rounded-xl bg-white border border-[#E2E8F0] p-1 shadow-xs">
              <button
                type="button"
                onClick={() => setOrderTab('current')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                  orderTab === 'current'
                    ? 'bg-[#047857] text-white shadow-xs'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Current Orders ({currentOrders.length})
              </button>
              <button
                type="button"
                onClick={() => setOrderTab('past')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                  orderTab === 'past'
                    ? 'bg-[#047857] text-white shadow-xs'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Past Orders ({pastOrders.length})
              </button>
            </div>

            {activeOrderList.length === 0 ? (
              <div className="rounded-2xl bg-white border border-[#E2E8F0] p-10 text-center">
                <ClipboardList className="h-10 w-10 text-[#94A3B8] mx-auto mb-2" />
                <p className="text-sm font-bold text-[#0F172A]">
                  {orderTab === 'current'
                    ? 'No current orders in this session'
                    : 'No past orders'}
                </p>
                <p className="text-xs text-[#475569] mt-1">
                  {orderTab === 'current'
                    ? pastOrders.length > 0
                      ? 'Add items from the Menu Card to place a new order, or switch to Past Orders to view earlier orders.'
                      : 'Add items from the Menu Card and tap Order to place your first request.'
                    : 'Orders from previous QR scan sessions will appear here.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeOrderList.map((order) => {
                  const isAccepted = order.status === 'accepted';
                  const isPending = order.status === 'pending';
                  const isPast = orderTab === 'past';
                  return (
                    <div
                      key={order._id}
                      className={`rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-sm space-y-3 ${
                        isPast ? 'opacity-90' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-mono font-extrabold text-[#047857]">
                              {order.requestCode}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase border ${
                                isPast
                                  ? 'bg-slate-100 text-[#475569] border-slate-200'
                                  : 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]'
                              }`}
                            >
                              {isPast ? 'Past Order' : 'Current Order'}
                            </span>
                          </div>
                          <p className="text-sm font-extrabold text-[#0F172A] mt-0.5">
                            {order.customerName}
                            {order.customerPhone ? ` • ${order.customerPhone}` : ''}
                          </p>
                          {order.createdAt && (
                            <p className="text-[11px] text-[#64748B] mt-0.5">
                              {new Date(order.createdAt).toLocaleString('en-IN', {
                                day: '2-digit',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </p>
                          )}
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase border ${
                            isAccepted
                              ? 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]'
                              : isPending
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-red-50 text-red-700 border-red-200'
                          }`}
                        >
                          {isAccepted ? 'Order Confirmed' : isPending ? 'Pending' : 'Declined'}
                        </span>
                      </div>

                      <div className="rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] p-3 space-y-1.5">
                        {(order.items || []).map((item, idx) => (
                          <div key={idx} className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-[#0F172A]">
                              {item.productName} × {item.quantity}
                            </span>
                            <span className="font-mono font-bold text-[#0F172A]">
                              {formatINR(item.lineTotal)}
                            </span>
                          </div>
                        ))}
                        <div className="pt-2 border-t border-[#E2E8F0] flex items-center justify-between text-sm font-extrabold">
                          <span>Total</span>
                          <span className="font-mono text-[#047857]">
                            {formatINR(order.totalAmount)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          );
        })() : expired ? (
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

            {((advertisements.mode === 'video' && advertisements.video) ||
              (advertisements.mode === 'images' && advertisements.images?.length > 0)) && (
              <div className="relative w-full rounded-2xl overflow-hidden border border-[#E2E8F0] bg-white shadow-sm aspect-[16/7] sm:aspect-[16/5]">
                <span className="absolute top-2.5 right-2.5 z-10 px-2.5 py-0.5 rounded-full bg-slate-950/75 backdrop-blur-xs text-white text-[10px] font-extrabold uppercase tracking-wider border border-white/20 shadow-sm">
                  Ads
                </span>
                {advertisements.mode === 'video' && advertisements.video ? (
                  <video
                    src={advertisements.video}
                    autoPlay
                    loop
                    muted
                    playsInline
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <>
                    <img
                      src={advertisements.images[adSlideIdx % advertisements.images.length]}
                      alt={`Promotion ${(adSlideIdx % advertisements.images.length) + 1}`}
                      className="w-full h-full object-cover transition-opacity duration-500"
                    />
                    {advertisements.images.length > 1 && (
                      <div className="absolute bottom-2.5 inset-x-0 flex items-center justify-center gap-1.5">
                        {advertisements.images.map((_, idx) => (
                          <span
                            key={idx}
                            className={`h-1.5 rounded-full transition-all ${
                              idx === adSlideIdx % advertisements.images.length
                                ? 'w-5 bg-[#047857]'
                                : 'w-1.5 bg-white/75'
                            }`}
                          />
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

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
      {!expired && view === 'menu' && totalCartQty > 0 && (
        <div className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-[#E2E8F0] px-4 py-3 shadow-[0_-4px_20px_rgba(0,0,0,0.08)]">
          <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setCartDrawerOpen(true)}
              className="flex items-center gap-2.5 text-left rounded-xl hover:bg-[#F8FAFC] px-2 py-1 -ml-2 transition-colors cursor-pointer min-w-0"
              aria-label="View and edit cart items"
            >
              <span className="h-10 w-10 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] flex items-center justify-center shrink-0">
                <ShoppingBag className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#475569] inline-flex items-center gap-1">
                  <span>
                    {totalCartQty} {totalCartQty === 1 ? 'item' : 'items'} in cart
                  </span>
                  <ChevronUp className="h-3.5 w-3.5 text-[#047857]" />
                </p>
                <p className="text-base font-mono font-extrabold text-[#0F172A]">
                  {formatINR(totalCartAmount)}
                </p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setOrderModalOpen(true)}
              className="px-6 py-3 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-sm font-extrabold shadow-md cursor-pointer transition-colors shrink-0"
            >
              Order
            </button>
          </div>
        </div>
      )}

      {/* Cart Items Popup (Remove / Adjust Qty directly with - / +) */}
      {cartDrawerOpen && totalCartQty > 0 && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Your Cart"
          onClick={() => setCartDrawerOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-white border border-[#E2E8F0] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#047857] text-white">
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-5 w-5" />
                <div>
                  <h3 className="text-sm font-extrabold">Your Cart</h3>
                  <p className="text-[11px] text-emerald-100">
                    {totalCartQty} {totalCartQty === 1 ? 'item' : 'items'} • {formatINR(totalCartAmount)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCartDrawerOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
                aria-label="Close cart popup"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 max-h-[60vh] overflow-y-auto">
              {cartItems.map((item) => (
                <div
                  key={item.productId}
                  className="rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] p-3 flex items-center justify-between gap-3"
                >
                  <div className="h-12 w-12 rounded-xl overflow-hidden bg-white border border-[#E2E8F0] p-1 shrink-0 flex items-center justify-center">
                    <ProductImage
                      src={item.image}
                      alt={item.name}
                      category={item.category}
                      variant="banner"
                      className="h-full w-full"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm font-extrabold text-[#0F172A] truncate">
                      {item.name}
                    </p>
                    <p className="text-xs font-mono font-bold text-[#059669] mt-0.5">
                      {formatINR(item.unitPrice)} × {item.quantity} = {formatINR(item.lineTotal)}
                    </p>
                  </div>

                  <div className="inline-flex items-center rounded-xl border border-[#047857] bg-[#047857] text-white overflow-hidden shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        handleChangeCartQty(item.productId, Math.max(0, item.quantity - 1))
                      }
                      className="h-8 w-8 flex items-center justify-center hover:bg-[#065F46] cursor-pointer"
                      aria-label={`Remove ${item.name}`}
                    >
                      <Minus className="h-3.5 w-3.5 stroke-[2.5]" />
                    </button>
                    <span className="px-2.5 text-xs font-mono font-extrabold">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleChangeCartQty(item.productId, item.quantity + 1)}
                      className="h-8 w-8 flex items-center justify-center hover:bg-[#065F46] cursor-pointer"
                      aria-label={`Add ${item.name}`}
                    >
                      <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="p-4 border-t border-[#E2E8F0] flex items-center justify-between gap-3 bg-white">
              <div>
                <p className="text-[11px] font-bold text-[#475569]">Total Amount</p>
                <p className="text-base font-mono font-extrabold text-[#0F172A]">
                  {formatINR(totalCartAmount)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCartDrawerOpen(false);
                  setOrderModalOpen(true);
                }}
                className="px-6 py-2.5 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-sm font-extrabold shadow-md cursor-pointer transition-colors"
              >
                Order
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Customer Name (Mandatory) & Phone (Optional) Modal */}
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
                  Your Name <span className="text-red-600">*</span>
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
                  Phone Number <span className="text-xs font-normal text-[#64748B]">(Optional)</span>
                </label>
                <div className="relative">
                  <Phone className="h-4 w-4 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="Enter phone number (optional)"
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
