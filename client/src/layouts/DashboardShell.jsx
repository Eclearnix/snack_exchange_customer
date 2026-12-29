import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  BellRing,
  BookOpen,
  Boxes,
  ClipboardList,
  Download,
  LogOut,
  Moon,
  Package,
  Receipt,
  RefreshCw,
  Settings,
  ShoppingBag,
  Sun,
  Tv,
  User,
  X,
} from 'lucide-react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import JellyRadio from '../components/common/JellyRadio';
import NotificationBell from '../components/common/NotificationBell';
import SnackExchangeLogo from '../components/common/SnackExchangeLogo';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../hooks/useAuth';
import { useSocket } from '../hooks/useSocket';
import { useToast } from '../hooks/useToast';
import { getIncomingMenuOrders, getVapidPublicKey, subscribeOrderPush } from '../services/order.service';
import { formatINR } from '../utils/currency';
import {
  ensurePushSubscription,
  playNewOrderChime,
  requestSystemNotificationPermission,
  showSystemOrderNotification,
  unlockNotificationAudio,
} from '../utils/notificationSound';

const COUNTER_NAV_LINKS = [
  { label: 'Counter Billing', to: '/customer/dashboard', icon: Receipt },
  { label: 'Orders', to: '/customer/orders-hub', icon: ShoppingBag },
  { label: 'Live TV', to: '/tv', icon: Tv },
  { label: 'Bill History', to: '/customer/orders', icon: ClipboardList },
  { label: 'Sales Analytics', to: '/customer/analytics', icon: BarChart3 },
  { label: 'Settings', to: '/customer/profile', icon: Settings },
];

export default function DashboardShell({ title, description, actions = null, children }) {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const {
    socket,
    connected: socketConnected,
    isConnected,
    connectionStatus,
    allowCounterProductManipulation,
  } = useSocket();
  const { showInfo } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [installPrompt, setInstallPrompt] = useState(null);
  const [pwaRefreshing, setPwaRefreshing] = useState(false);
  const [pendingOrderCount, setPendingOrderCount] = useState(0);
  const [incomingBannerOrder, setIncomingBannerOrder] = useState(null);
  const seenOrderIdsRef = useRef(new Set());
  const seededOrdersRef = useRef(false);
  const bannerTimerRef = useRef(null);

  useEffect(() => {
    ensurePushSubscription({ getVapidPublicKey, subscribeOrderPush });
    const onUnlock = async () => {
      unlockNotificationAudio();
      const perm = await requestSystemNotificationPermission();
      if (perm === 'granted') {
        ensurePushSubscription({ getVapidPublicKey, subscribeOrderPush });
      }
    };
    window.addEventListener('pointerdown', onUnlock, { passive: true });
    window.addEventListener('keydown', onUnlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onUnlock);
      window.removeEventListener('keydown', onUnlock);
    };
  }, []);

  const triggerIncomingOrderAlert = useCallback(
    (order) => {
      if (!order?._id || seenOrderIdsRef.current.has(String(order._id))) return;
      seenOrderIdsRef.current.add(String(order._id));
      playNewOrderChime();
      const itemCount = (order.items || []).reduce((sum, i) => sum + Number(i.quantity || 1), 0);
      const summaryText = `${order.customerName} • ${itemCount} item${itemCount === 1 ? '' : 's'} • ${formatINR(order.totalAmount || 0)}`;
      showInfo(
        `New QR order ${order.requestCode} from ${order.customerName} (${itemCount} item${itemCount === 1 ? '' : 's'} • ${formatINR(order.totalAmount || 0)}).`,
        'Incoming QR Order'
      );
      showSystemOrderNotification({
        title: `New QR Order • ${order.requestCode}`,
        body: `${summaryText}. Tap to view & accept.`,
        tag: `qr-order-${order._id}`,
        url: '/customer/orders-hub',
      });
      setIncomingBannerOrder(order);
      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = setTimeout(() => {
        setIncomingBannerOrder((curr) =>
          curr && String(curr._id) === String(order._id) ? null : curr
        );
      }, 12000);
    },
    [showInfo]
  );

  const syncPendingOrders = useCallback(async () => {
    try {
      const res = await getIncomingMenuOrders();
      const list = res?.data?.orders || [];
      const pending = list.filter((o) => o.status === 'pending');
      setPendingOrderCount(pending.length);

      if (!seededOrdersRef.current) {
        list.forEach((o) => {
          if (o?._id) seenOrderIdsRef.current.add(String(o._id));
        });
        seededOrdersRef.current = true;
        return;
      }

      pending.forEach((o) => {
        if (o?._id && !seenOrderIdsRef.current.has(String(o._id))) {
          triggerIncomingOrderAlert(o);
        }
      });
    } catch {
      // ignore transient network errors
    }
  }, [triggerIncomingOrderAlert]);

  useEffect(() => {
    syncPendingOrders();
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      syncPendingOrders();
    }, 30000);
    return () => {
      clearInterval(timer);
      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    };
  }, [syncPendingOrders]);

  useEffect(() => {
    if (!socket) return undefined;
    const onNewMenuOrder = (order) => {
      if (!order?.requestCode) return;
      triggerIncomingOrderAlert(order);
      setPendingOrderCount((prev) => prev + 1);
    };
    const onOrderChanged = () => {
      syncPendingOrders();
    };
    socket.on('menu-order:created', onNewMenuOrder);
    socket.on('menu-order:updated', onOrderChanged);
    socket.on('menu-order:deleted', onOrderChanged);
    return () => {
      socket.off('menu-order:created', onNewMenuOrder);
      socket.off('menu-order:updated', onOrderChanged);
      socket.off('menu-order:deleted', onOrderChanged);
    };
  }, [socket, triggerIncomingOrderAlert, syncPendingOrders]);

  const handleMobileRefresh = () => {
    setPwaRefreshing(true);
    window.dispatchEvent(new CustomEvent('se:pwa-refresh'));
    setTimeout(() => setPwaRefreshing(false), 650);
  };

  useEffect(() => {
    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    const handleInstalled = () => setInstallPrompt(null);
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const userInitial = (user?.name || 'C').trim().slice(0, 1).toUpperCase();
  const [avatarErr, setAvatarErr] = useState(false);

  const renderUserAvatar = (sizeClass = 'h-6 w-6 text-[11px]') => (
    <span
      className={`relative inline-flex items-center justify-center rounded-lg bg-[#047857] text-white font-extrabold overflow-hidden shrink-0 shadow-xs ${sizeClass}`}
    >
      {user?.avatar && !avatarErr ? (
        <img
          src={user.avatar}
          alt={user?.name || 'Profile'}
          referrerPolicy="no-referrer"
          onError={() => setAvatarErr(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span>{userInitial}</span>
      )}
    </span>
  );

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice.catch(() => {});
    setInstallPrompt(null);
  };

  const mobileEssentialTabs = [
    { label: 'Billing', to: '/customer/dashboard', icon: Receipt },
    ...(allowCounterProductManipulation
      ? [
          { label: 'Products', to: '/customer/manage-products', icon: Package },
          { label: 'Stocks', to: '/customer/manage-stock', icon: Boxes },
        ]
      : []),
    { label: 'Orders', to: '/customer/orders-hub', icon: ShoppingBag },
    { label: 'Settings', to: '/customer/profile', icon: Settings },
  ];

  const visibleNavLinks = allowCounterProductManipulation
    ? [
        ...COUNTER_NAV_LINKS.slice(0, 2),
        {
          label: 'Manage Products',
          to: '/customer/manage-products',
          icon: Package,
          isProductManager: true,
        },
        {
          label: 'Product Stock',
          to: '/customer/manage-stock',
          icon: Boxes,
          isStockManager: true,
        },
        ...COUNTER_NAV_LINKS.slice(2),
      ]
    : COUNTER_NAV_LINKS;

  const activeNavValue = visibleNavLinks.some((item) => item.to === location.pathname)
    ? location.pathname
    : '/customer/dashboard';

  const navItems = visibleNavLinks.map((item) => {
    const Icon = item.icon;
    return {
      value: item.to,
      icon: Icon ? <Icon className="h-3.5 w-3.5" /> : null,
      label: item.label,
    };
  });

  const handleNavChange = (routePath) => {
    if (routePath !== location.pathname) {
      navigate(routePath);
    }
  };

  const handleBack = useCallback(() => {
    const evt = new CustomEvent('se:pwa-back', { cancelable: true });
    const notCancelled = window.dispatchEvent(evt);
    if (!notCancelled) return;
    if (location.pathname !== '/customer/dashboard') {
      navigate('/customer/dashboard');
      return;
    }
    if (window.history.state?.idx > 0) {
      navigate(-1);
    }
  }, [location.pathname, navigate]);

  // Prevent mobile edge-swipe back from exiting the PWA; route it through in-app Back
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    if (!window.history.state?.seGuard) {
      window.history.pushState({ ...(window.history.state || {}), seGuard: true }, '');
    }

    const onPopState = () => {
      const evt = new CustomEvent('se:pwa-back', { cancelable: true });
      const notCancelled = window.dispatchEvent(evt);
      if (!notCancelled) {
        window.history.pushState({ ...(window.history.state || {}), seGuard: true }, '');
        return;
      }
      if (location.pathname !== '/customer/dashboard') {
        navigate('/customer/dashboard', { replace: true });
      }
      window.history.pushState({ ...(window.history.state || {}), seGuard: true }, '');
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [location.pathname, navigate]);

  // Also support horizontal swipe-right gesture on mobile PWA content to go back
  const swipeStartRef = useRef(null);
  const handleTouchStart = (e) => {
    if (window.innerWidth >= 1024 || e.touches.length !== 1) return;
    const t = e.touches[0];
    swipeStartRef.current = { x: t.clientX, y: t.clientY, time: Date.now() };
  };
  const handleTouchEnd = (e) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start || window.innerWidth >= 1024 || e.changedTouches.length !== 1) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = Math.abs(t.clientY - start.y);
    const dt = Date.now() - start.time;
    if (dx > 80 && dy < 45 && dt < 550) {
      handleBack();
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-[#F1F5F9] text-[#0F172A] flex flex-col">
      {/* Desktop Hover-Expandable Side Panel (Nav + Settings/Actions) */}
      <aside
        className="hidden lg:flex fixed left-0 top-0 bottom-0 z-40 w-16 hover:w-72 transition-all duration-200 ease-out group flex-col justify-between bg-white/95 backdrop-blur border-r border-[#E2E8F0] shadow-sm hover:shadow-xl overflow-hidden print:hidden"
      >
        <div className="flex flex-col min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
          {/* Brand */}
          <div className="h-16 px-3.5 flex items-center gap-3 border-b border-[#E2E8F0] shrink-0">
            <NavLink to="/customer/dashboard" className="flex items-center gap-2.5 min-w-0">
              <div className="h-9 w-9 rounded-xl bg-[#047857] flex items-center justify-center shrink-0 shadow-sm">
                <Receipt className="h-4 w-4 text-[#0F172A]" />
              </div>
              <div className="opacity-0 group-hover:opacity-100 transition-opacity duration-150 whitespace-nowrap">
                <SnackExchangeLogo />
              </div>
            </NavLink>
          </div>

          {/* Navigation */}
          <nav className="p-2.5 space-y-1" aria-label="Counter Navigation">
            <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#475569] opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
              Navigation
            </p>
            {visibleNavLinks.map((item) => {
              const Icon = item.icon || Receipt;
              const isActive = activeNavValue === item.to;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  title={item.label}
                  className={`flex items-center gap-3 px-2.5 py-2.5 rounded-xl text-[13px] transition-colors whitespace-nowrap ${
                    isActive
                      ? 'text-[#047857] font-semibold bg-transparent'
                      : 'text-[#64748B] font-medium hover:text-[#047857] hover:bg-gray-50/70'
                  }`}
                >
                  <div className="relative shrink-0">
                    <Icon className="h-[18px] w-[18px]" />
                    {item.to === '/customer/orders-hub' && pendingOrderCount > 0 && (
                      <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[9px] font-extrabold flex items-center justify-center shadow-xs">
                        {pendingOrderCount > 9 ? '9+' : pendingOrderCount}
                      </span>
                    )}
                  </div>
                  <span className="opacity-0 group-hover:opacity-100 transition-opacity duration-150 flex-1 flex items-center justify-between gap-2">
                    <span>{item.label}</span>
                    {item.to === '/customer/orders-hub' && pendingOrderCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-extrabold">
                        {pendingOrderCount}
                      </span>
                    )}
                  </span>
                </NavLink>
              );
            })}
          </nav>

        </div>

        {/* Bottom Status + User + Logout */}
        <div className="p-2.5 border-t border-[#E2E8F0] space-y-2 shrink-0 bg-white">
          <div
            className={`flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap ${
              isConnected
                ? 'bg-[#ECFDF5] text-[#047857] border-[#047857]/40'
                : connectionStatus === 'offline'
                  ? 'bg-red-50 text-red-700 border-red-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
            }`}
            title={
              socketConnected
                ? 'Real-time Socket.IO connected'
                : isConnected
                  ? 'Connected (auto-sync active)'
                  : 'Connecting to live stream...'
            }
          >
            <div className="relative shrink-0 flex items-center justify-center">
              {renderUserAvatar('h-6 w-6 text-[11px]')}
              <span
                className={`absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full ring-1 ring-white ${
                  isConnected
                    ? 'bg-market-green animate-pulse'
                    : connectionStatus === 'offline'
                      ? 'bg-market-red'
                      : 'bg-amber-500'
                }`}
              />
            </div>
            <span className="opacity-0 group-hover:opacity-100 transition-opacity duration-150 truncate">
              {isConnected
                ? `Connected${user?.name ? ` • ${user.name}` : ''}`
                : connectionStatus === 'offline'
                  ? 'Offline'
                  : 'Connecting...'}
            </span>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            title="Logout"
            className="w-full flex items-center gap-3 px-2.5 py-2 rounded-xl bg-white hover:bg-red-50 border border-[#E2E8F0] hover:border-red-200 text-xs font-semibold text-[#0F172A] hover:text-red-600 transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="h-4 w-4 text-market-red shrink-0" />
            <span className="opacity-0 group-hover:opacity-100 transition-opacity duration-150">
              Logout
            </span>
          </button>
        </div>
      </aside>

      {/* Mobile / Tablet Header */}
      <header className="lg:hidden sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/95 backdrop-blur print:hidden">
        <div className="w-full px-4 h-14 flex items-center justify-between gap-3">
          <NavLink to="/customer/dashboard">
            <SnackExchangeLogo />
          </NavLink>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              title={isDark ? 'Light Mode' : 'Dark Mode'}
              className="inline-flex items-center justify-center h-8 w-8 rounded-lg bg-[#ECFDF5] border border-[#047857]/30 text-[#047857] active:scale-95 transition-transform cursor-pointer"
            >
              {isDark ? <Sun className="h-3.5 w-3.5 text-amber-500" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={handleMobileRefresh}
              aria-label="Refresh data"
              title="Refresh"
              className="inline-flex items-center justify-center h-8 w-8 rounded-lg bg-[#ECFDF5] border border-[#047857]/30 text-[#047857] active:scale-95 transition-transform cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${pwaRefreshing ? 'animate-spin' : ''}`} />
            </button>
            {installPrompt && (
              <button
                type="button"
                onClick={handleInstallPwa}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#047857] text-white text-xs font-bold shadow-sm cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Install</span>
              </button>
            )}
            <NotificationBell />
          </div>
        </div>
      </header>

      <main
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="flex-1 w-full max-w-full overflow-x-hidden lg:pl-20 px-3 sm:px-6 lg:pr-8 py-4 pb-24 lg:pb-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5 print:hidden">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={handleBack}
              className="mt-0.5 inline-flex items-center gap-2.5 px-6 py-3.5 lg:px-3 lg:py-1.5 min-h-[48px] lg:min-h-0 rounded-2xl lg:rounded-xl bg-[#047857] hover:bg-[#065F46] lg:bg-white lg:hover:bg-[#ECFDF5] border border-[#047857] lg:border-[#E2E8F0] lg:hover:border-[#047857]/40 text-base lg:text-xs font-extrabold lg:font-semibold text-white lg:text-[#0F172A] lg:hover:text-[#047857] shadow-md lg:shadow-sm transition-colors cursor-pointer shrink-0"
              aria-label="Go back"
            >
              <ArrowLeft className="h-5 w-5 lg:h-3.5 lg:w-3.5 text-white lg:text-[#047857]" />
              Back
            </button>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#0F172A]">
                {title}
              </h1>
              {description && <p className="text-xs sm:text-sm text-[#475569] mt-0.5">{description}</p>}
            </div>
          </div>

          <div className="shrink-0 flex items-center gap-2">
            {actions}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-white hover:bg-[#ECFDF5] border border-[#E2E8F0] hover:border-[#047857]/40 text-xs font-bold text-[#0F172A] shadow-xs transition-colors cursor-pointer"
            >
              {isDark ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-500" />
                  <span>Light</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-[#047857]" />
                  <span>Dark</span>
                </>
              )}
            </button>
            <NotificationBell className="hidden lg:inline-flex" />
          </div>
        </div>

        {children}
      </main>

      {/* Mobile-Style Floating Incoming QR Order Notification Banner */}
      {incomingBannerOrder && (
        <div
          role="alert"
          className="fixed top-3 left-1/2 -translate-x-1/2 z-[130] w-[calc(100%-1.5rem)] max-w-md rounded-2xl bg-[#0F172A] text-white border border-[#047857] shadow-2xl p-3.5 flex items-center gap-3 print:hidden"
        >
          <button
            type="button"
            onClick={() => {
              setIncomingBannerOrder(null);
              navigate('/customer/orders-hub');
            }}
            className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
          >
            <div className="h-10 w-10 rounded-xl bg-[#047857] text-white flex items-center justify-center shrink-0 animate-pulse">
              <BellRing className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
                  New QR Order
                </span>
                <span className="text-[11px] font-mono font-bold text-white/80">
                  {incomingBannerOrder.requestCode}
                </span>
              </div>
              <p className="text-sm font-extrabold text-white truncate">
                {incomingBannerOrder.customerName} • {formatINR(incomingBannerOrder.totalAmount || 0)}
              </p>
              <p className="text-[11px] text-emerald-200 font-semibold">
                Tap here to view &amp; accept order
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => setIncomingBannerOrder(null)}
            aria-label="Dismiss order notification"
            className="p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Mobile PWA Bottom Navigation (Only Essential Features: Billing, Products, Stocks) */}
      <nav
        aria-label="Mobile Counter Bottom Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-[#E2E8F0] shadow-[0_-4px_20px_rgba(0,0,0,0.06)] print:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="flex flex-row items-center justify-around h-16">
          {mobileEssentialTabs.map((tab) => {
            const Icon = tab.icon;
            const active = location.pathname === tab.to;
            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                className={`flex-1 flex flex-col items-center justify-center gap-1 text-[11px] font-bold transition-colors ${
                  active ? 'text-[#047857]' : 'text-[#64748B]'
                }`}
              >
                <span
                  className={`relative px-3.5 py-1 rounded-full transition-colors ${
                    active ? 'bg-[#ECFDF5]' : ''
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {tab.to === '/customer/orders-hub' && pendingOrderCount > 0 && (
                    <span className="absolute -top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[9px] font-extrabold flex items-center justify-center shadow-xs">
                      {pendingOrderCount > 9 ? '9+' : pendingOrderCount}
                    </span>
                  )}
                </span>
                <span>{tab.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
