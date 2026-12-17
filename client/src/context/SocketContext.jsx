import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { getShopSettings } from '../services/product.service';

export const SocketContext = createContext(null);

const resolveSocketUrl = () => {
  const configured = (import.meta.env.VITE_SOCKET_URL || '').trim();
  if (configured) return configured;

  const apiUrl = (import.meta.env.VITE_API_URL || '').trim();
  if (apiUrl.startsWith('http://') || apiUrl.startsWith('https://')) {
    return apiUrl.replace(/\/api\/?$/, '');
  }

  return typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5000';
};

export function SocketProvider({ children }) {
  const { token, isAuthenticated } = useAuth();
  const toastCtx = useToast();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [apiConnected, setApiConnected] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState('connecting');
  const [allowCounterProductManipulation, setAllowCounterProductManipulation] = useState(false);
  const [tvSyncIntervalSec, setTvSyncIntervalSec] = useState(30);
  const [sirenAlertDurationSec, setSirenAlertDurationSec] = useState(5);

  const refreshShopSettings = useCallback(async () => {
    if (!isAuthenticated || !token) {
      setAllowCounterProductManipulation(false);
      setTvSyncIntervalSec(30);
      setSirenAlertDurationSec(5);
      return;
    }
    try {
      const res = await getShopSettings();
      const settings = res.data?.settings;
      setAllowCounterProductManipulation(Boolean(settings?.allowCounterProductManipulation));
      const nextSyncSec = Number(settings?.tvSyncIntervalSec);
      if (Number.isFinite(nextSyncSec) && nextSyncSec >= 5) {
        setTvSyncIntervalSec(nextSyncSec);
      }
      const nextSirenSec = Number(settings?.sirenAlertDurationSec);
      if (Number.isFinite(nextSirenSec) && nextSirenSec >= 2) {
        setSirenAlertDurationSec(nextSirenSec);
      }
    } catch {
      // Ignore transient read errors
    }
  }, [isAuthenticated, token]);

  useEffect(() => {
    refreshShopSettings();
  }, [refreshShopSettings]);

  useEffect(() => {
    const explicitSocketUrl = (import.meta.env.VITE_SOCKET_URL || '').trim();
    const isVercelSameOrigin =
      typeof window !== 'undefined' &&
      window.location.hostname.endsWith('.vercel.app') &&
      !explicitSocketUrl;

    // Vercel serverless deployment uses REST auto-sync polling instead of persistent WebSockets
    if (isVercelSameOrigin) {
      let cancelled = false;
      setSocket(null);
      setConnected(false);

      if (isAuthenticated) {
        setApiConnected(true);
        setConnectionStatus('connected');
      } else {
        setConnectionStatus('connecting');
      }

      const verifyHealth = async () => {
        try {
          const res = await fetch('/api/health');
          if (!cancelled) {
            setApiConnected(res.ok);
            setConnectionStatus(res.ok ? 'connected' : 'offline');
          }
        } catch {
          if (!cancelled) {
            setApiConnected(false);
            setConnectionStatus('offline');
          }
        }
      };

      verifyHealth();
      const pollId = setInterval(verifyHealth, 15000);

      return () => {
        cancelled = true;
        clearInterval(pollId);
      };
    }

    const socketUrl = resolveSocketUrl();
    const authPayload =
      isAuthenticated && token
        ? { token }
        : { channel: 'public_tv' };

    setConnectionStatus('connecting');

    const client = io(socketUrl, {
      auth: authPayload,
      transports: ['polling', 'websocket'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1500,
    });

    client.on('connect', () => {
      setConnected(true);
      setApiConnected(true);
      setConnectionStatus('connected');
    });

    client.on('disconnect', () => {
      setConnected(false);
      setConnectionStatus('connecting');
    });

    client.on('connect_error', () => {
      setConnected(false);
      setConnectionStatus(isAuthenticated ? 'connected' : 'connecting');
      setApiConnected(Boolean(isAuthenticated));
    });

    client.on('shopSettingsUpdated', (payload) => {
      if (payload?.allowCounterProductManipulation !== undefined) {
        setAllowCounterProductManipulation(Boolean(payload.allowCounterProductManipulation));
      }
      if (payload?.tvSyncIntervalSec !== undefined) {
        const nextSyncSec = Number(payload.tvSyncIntervalSec);
        if (Number.isFinite(nextSyncSec) && nextSyncSec >= 5) {
          setTvSyncIntervalSec(nextSyncSec);
        }
      }
      if (payload?.sirenAlertDurationSec !== undefined) {
        const nextSirenSec = Number(payload.sirenAlertDurationSec);
        if (Number.isFinite(nextSirenSec) && nextSirenSec >= 2) {
          setSirenAlertDurationSec(nextSirenSec);
        }
      }
    });

    client.on('local_inventory:alert', (payload) => {
      if (isAuthenticated && payload?.message) {
        toastCtx?.showWarning?.(payload.message, 'Inventory Alert');
      }
    });

    client.on('product:created', (payload) => {
      if (isAuthenticated && payload?.product?.name) {
        toastCtx?.showInfo?.(`New product added: ${payload.product.name}`, 'Product Added');
      }
    });

    client.on('product:deleted', (payload) => {
      if (isAuthenticated && (payload?.name || payload?.productId)) {
        toastCtx?.showWarning?.(
          `Product removed: ${payload.name || payload.productId}`,
          'Product Removed'
        );
      }
    });

    client.on('inventory:updated', (payload) => {
      if (!isAuthenticated || !payload) return;
      const name = payload.productId?.name || payload.productName;
      const avail = Number(payload.availableStock ?? 0);
      const low = Number(payload.lowStockThreshold ?? 10);
      if (name && avail <= 0) {
        toastCtx?.showWarning?.(`${name} is now out of stock.`, 'Stock Alert');
      } else if (name && avail <= low) {
        toastCtx?.showWarning?.(`${name} is running low (${avail} left).`, 'Low Stock Alert');
      }
    });

    setSocket(client);

    return () => {
      setConnected(false);
      client.disconnect();
    };
  }, [token, isAuthenticated, refreshShopSettings]);

  // Keep Counter Person settings synced when Socket.IO is offline
  useEffect(() => {
    if (!isAuthenticated || connected) return undefined;
    const settingsPoll = setInterval(() => {
      refreshShopSettings();
    }, 15000);
    return () => clearInterval(settingsPoll);
  }, [isAuthenticated, connected, refreshShopSettings]);

  const value = useMemo(
    () => ({
      socket,
      connected,
      isConnected: connected || apiConnected || connectionStatus === 'connected',
      connectionStatus,
      allowCounterProductManipulation,
      tvSyncIntervalSec,
      sirenAlertDurationSec,
      refreshShopSettings,
    }),
    [
      socket,
      connected,
      apiConnected,
      connectionStatus,
      allowCounterProductManipulation,
      tvSyncIntervalSec,
      sirenAlertDurationSec,
      refreshShopSettings,
    ]
  );

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}
