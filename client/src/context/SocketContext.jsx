import { createContext, useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from '../hooks/useAuth';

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
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [apiConnected, setApiConnected] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState('connecting');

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
      const pollId = setInterval(verifyHealth, 30000);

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

    setSocket(client);

    return () => {
      setConnected(false);
      client.disconnect();
    };
  }, [token, isAuthenticated]);

  const value = useMemo(
    () => ({
      socket,
      connected,
      isConnected: connected || apiConnected || connectionStatus === 'connected',
      connectionStatus,
    }),
    [socket, connected, apiConnected, connectionStatus]
  );

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}
