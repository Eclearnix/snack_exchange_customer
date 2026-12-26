import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';
import api from '../../services/api';

export default function OfflineWarningOverlay() {
  const [isOffline, setIsOffline] = useState(
    () => typeof navigator !== 'undefined' && navigator.onLine === false
  );
  const [checking, setChecking] = useState(false);

  const checkConnection = useCallback(async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setIsOffline(true);
      return false;
    }
    setChecking(true);
    try {
      await api.get('/health', { timeout: 4500 });
      setIsOffline(false);
      return true;
    } catch (err) {
      // Only treat as offline/unreachable if browser is offline or there is no HTTP response
      if (!err?.status && (typeof navigator === 'undefined' || !navigator.onLine || err?.code === 'ERR_NETWORK' || err?.code === 'ECONNABORTED')) {
        setIsOffline(true);
        return false;
      }
      setIsOffline(false);
      return true;
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    const handleOffline = () => setIsOffline(true);
    const handleOnline = () => {
      checkConnection();
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setIsOffline(true);
    }

    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [checkConnection]);

  useEffect(() => {
    if (!isOffline) return undefined;
    const retryTimer = setInterval(() => {
      checkConnection();
    }, 4000);
    return () => clearInterval(retryTimer);
  }, [isOffline, checkConnection]);

  if (!isOffline) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4"
      role="alertdialog"
      aria-modal="true"
      aria-label="Slow Internet Connection"
    >
      <div className="w-full max-w-sm rounded-3xl bg-white border border-[#E2E8F0] p-6 text-center shadow-2xl space-y-4">
        <div className="h-14 w-14 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
          <WifiOff className="h-7 w-7 animate-pulse" />
        </div>

        <div>
          <h2 className="text-lg font-extrabold text-[#0F172A]">
            Network connection Failed
          </h2>
          <p className="text-xs sm:text-sm text-[#475569] mt-1.5 leading-relaxed">
            Network connection Failed.. trying to reconnect..
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-xs font-bold">
          <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#047857]" />
          <span>{checking ? 'Checking connection...' : 'Reconnecting automatically...'}</span>
        </div>

        <button
          type="button"
          onClick={checkConnection}
          disabled={checking}
          className="w-full py-2.5 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-xs font-extrabold shadow-sm cursor-pointer disabled:opacity-60 transition-colors"
        >
          {checking ? 'Trying to connect...' : 'Retry Now'}
        </button>
      </div>
    </div>
  );
}
