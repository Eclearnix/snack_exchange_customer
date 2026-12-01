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

  useEffect(() => {
    const explicitSocketUrl = (import.meta.env.VITE_SOCKET_URL || '').trim();
    const isVercelSameOrigin =
      typeof window !== 'undefined' &&
      window.location.hostname.endsWith('.vercel.app') &&
      !explicitSocketUrl;

    // Vercel serverless deployment uses built-in REST polling fallback unless VITE_SOCKET_URL points to a WS host
    if (isVercelSameOrigin) {
      setSocket(null);
      setConnected(false);
      return undefined;
    }

    const socketUrl = resolveSocketUrl();
    const authPayload =
      isAuthenticated && token
        ? { token }
        : { channel: 'public_tv' };

    const client = io(socketUrl, {
      auth: authPayload,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1500,
    });

    client.on('connect', () => {
      setConnected(true);
    });

    client.on('disconnect', () => {
      setConnected(false);
    });

    client.on('connect_error', () => {
      setConnected(false);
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
    }),
    [socket, connected]
  );

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}
