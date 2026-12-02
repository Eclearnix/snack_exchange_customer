import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

export const ToastContext = createContext(null);

const DEFAULT_DURATION_MS = 4000;

const VARIANT_CONFIG = {
  error: {
    defaultTitle: 'Error',
    border: 'border-red-200',
    iconBg: 'bg-red-50 text-[#EF4444]',
    titleColor: 'text-red-900',
    barColor: 'bg-[#EF4444]',
    Icon: AlertCircle,
  },
  success: {
    defaultTitle: 'Success',
    border: 'border-emerald-200',
    iconBg: 'bg-emerald-50 text-[#22C55E]',
    titleColor: 'text-emerald-950',
    barColor: 'bg-[#22C55E]',
    Icon: CheckCircle2,
  },
  warning: {
    defaultTitle: 'Warning',
    border: 'border-amber-200',
    iconBg: 'bg-amber-50 text-amber-600',
    titleColor: 'text-amber-950',
    barColor: 'bg-amber-500',
    Icon: AlertTriangle,
  },
  info: {
    defaultTitle: 'Notice',
    border: 'border-[#6D3FE0]/25',
    iconBg: 'bg-[#F3EEFF] text-[#6D3FE0]',
    titleColor: 'text-[#1E1B4B]',
    barColor: 'bg-[#6D3FE0]',
    Icon: Info,
  },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());

  const dismissToast = useCallback((id) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    ({ type = 'info', title, message, duration = DEFAULT_DURATION_MS }) => {
      const cleanMessage = String(message || '').trim();
      if (!cleanMessage) return null;

      const safeType = VARIANT_CONFIG[type] ? type : 'info';
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      setToasts((prev) => {
        // Replace existing identical active toast so repeated events refresh the 4s timer cleanly
        const deduped = prev.filter((t) => {
          const same = t.type === safeType && t.message === cleanMessage;
          if (same) {
            const oldTimer = timersRef.current.get(t.id);
            if (oldTimer) {
              clearTimeout(oldTimer);
              timersRef.current.delete(t.id);
            }
          }
          return !same;
        });

        const next = [
          ...deduped,
          {
            id,
            type: safeType,
            title: title || VARIANT_CONFIG[safeType].defaultTitle,
            message: cleanMessage,
            duration,
          },
        ];

        // Keep stack compact (at most 4 cards)
        if (next.length > 4) {
          const removed = next.shift();
          const t = timersRef.current.get(removed.id);
          if (t) {
            clearTimeout(t);
            timersRef.current.delete(removed.id);
          }
        }

        return next;
      });

      const timer = setTimeout(() => {
        dismissToast(id);
      }, duration);
      timersRef.current.set(id, timer);

      return id;
    },
    [dismissToast]
  );

  const showError = useCallback(
    (message, title = 'Error') => showToast({ type: 'error', title, message }),
    [showToast]
  );

  const showSuccess = useCallback(
    (message, title = 'Success') => showToast({ type: 'success', title, message }),
    [showToast]
  );

  const showWarning = useCallback(
    (message, title = 'Warning') => showToast({ type: 'warning', title, message }),
    [showToast]
  );

  const showInfo = useCallback(
    (message, title = 'Notice') => showToast({ type: 'info', title, message }),
    [showToast]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  const value = useMemo(
    () => ({
      showToast,
      showError,
      showSuccess,
      showWarning,
      showInfo,
      dismissToast,
    }),
    [showToast, showError, showSuccess, showWarning, showInfo, dismissToast]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}

      {/* Top-Right 4s Notification Cards */}
      <div
        className="fixed top-4 right-4 z-[9999] flex flex-col gap-2.5 w-[calc(100vw-2rem)] sm:w-[360px] pointer-events-none print:hidden"
        aria-live="polite"
        aria-atomic="false"
      >
        {toasts.map((toast) => {
          const cfg = VARIANT_CONFIG[toast.type] || VARIANT_CONFIG.info;
          const IconComponent = cfg.Icon;

          return (
            <div
              key={toast.id}
              role={toast.type === 'error' ? 'alert' : 'status'}
              className={`pointer-events-auto relative rounded-2xl bg-white border ${cfg.border} shadow-xl shadow-slate-900/10 overflow-hidden animate-toast-in`}
            >
              <div className="p-3.5 pr-9 flex items-start gap-3">
                <div className={`p-2 rounded-xl shrink-0 ${cfg.iconBg}`}>
                  <IconComponent className="h-4 w-4" />
                </div>

                <div className="min-w-0 flex-1">
                  <p className={`text-xs font-extrabold tracking-tight ${cfg.titleColor}`}>
                    {toast.title}
                  </p>
                  <p className="text-xs text-[#4B5563] mt-0.5 leading-snug break-words">
                    {toast.message}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  className="absolute top-2.5 right-2.5 p-1 rounded-lg text-gray-400 hover:text-[#1E1B4B] hover:bg-gray-100 transition-colors cursor-pointer"
                  aria-label="Close notification"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="h-1 w-full bg-gray-100 overflow-hidden">
                <div
                  className={`h-full ${cfg.barColor} animate-toast-progress`}
                  style={{ animationDuration: `${toast.duration}ms` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
