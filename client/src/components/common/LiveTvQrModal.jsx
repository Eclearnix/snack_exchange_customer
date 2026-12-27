import { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  Printer,
  QrCode,
  RotateCcw,
  Smartphone,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';

const PUBLIC_TV_URL_STORAGE_KEY = 'snack_exchange_public_tv_url';

const normalizeTvUrl = (raw) => {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (!parsed.pathname || parsed.pathname === '/') {
      parsed.pathname = '/tv';
    }
    return parsed.toString();
  } catch {
    return trimmed;
  }
};

export const getDefaultLiveTvUrl = () => {
  const configuredPublic = (import.meta.env.VITE_PUBLIC_TV_URL || '').trim();
  if (configuredPublic) {
    return normalizeTvUrl(configuredPublic);
  }
  if (typeof window === 'undefined') {
    return '/tv';
  }
  return `${window.location.origin}/tv`;
};

export const getLiveTvUrl = () => {
  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem(PUBLIC_TV_URL_STORAGE_KEY);
      if (saved && saved.trim()) {
        return normalizeTvUrl(saved);
      }
    } catch {
      // Ignore storage errors
    }
  }
  return getDefaultLiveTvUrl();
};

export const getMenuCardUrl = (scanToken = '') => {
  const tvUrl = getLiveTvUrl();
  try {
    const parsed = new URL(tvUrl);
    parsed.pathname = '/menu-card';
    parsed.search = scanToken ? `?s=${encodeURIComponent(scanToken)}` : '';
    parsed.hash = '';
    return parsed.toString();
  } catch {
    const suffix = scanToken ? `?s=${encodeURIComponent(scanToken)}` : '';
    if (typeof window !== 'undefined') {
      return `${window.location.origin}/menu-card${suffix}`;
    }
    return `/menu-card${suffix}`;
  }
};

const isLocalhostUrl = (url) => {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '::1';
  } catch {
    return false;
  }
};

/**
 * Compact scannable QR code card for the Public TV Display.
 */
export function LiveTvQrBadge({ onOpenModal, isDay = false }) {
  const [tvUrl, setTvUrl] = useState(() => getLiveTvUrl());

  useEffect(() => {
    const syncUrl = () => setTvUrl(getLiveTvUrl());
    window.addEventListener('snack-tv-url-updated', syncUrl);
    window.addEventListener('storage', syncUrl);
    return () => {
      window.removeEventListener('snack-tv-url-updated', syncUrl);
      window.removeEventListener('storage', syncUrl);
    };
  }, []);

  return (
    <button
      type="button"
      onClick={onOpenModal}
      title="Scan with mobile camera to open Live TV Analytics (click to enlarge or set mobile URL)"
      className={`group inline-flex items-center gap-2 rounded-xl border p-1.5 pr-2.5 transition-all cursor-pointer shrink-0 ${
        isDay
          ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
          : 'bg-slate-900/90 hover:bg-slate-800 border-slate-700 text-white'
      }`}
    >
      <div className="rounded-lg bg-white p-1 shadow-xs shrink-0">
        <QRCodeSVG
          value={tvUrl}
          size={58}
          level="M"
          bgColor="#FFFFFF"
          fgColor="#111827"
        />
      </div>
      <div className="text-left leading-tight">
        <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-emerald-500">
          <Smartphone className="h-3 w-3" />
          Mobile Live
        </span>
        <p className={`text-[11px] font-bold mt-0.5 ${isDay ? 'text-slate-900' : 'text-white'}`}>
          Scan QR
        </p>
        <p className={`text-[9px] ${isDay ? 'text-slate-500' : 'text-slate-400'}`}>
          View analytics
        </p>
      </div>
    </button>
  );
}

/**
 * Large scannable modal for customers & counter staff to scan or print the Live TV Analytics QR.
 */
export default function LiveTvQrModal({ isOpen, onClose }) {
  const [copied, setCopied] = useState(false);
  const [tvUrl, setTvUrl] = useState(() => getLiveTvUrl());
  const [customUrlInput, setCustomUrlInput] = useState(() => getLiveTvUrl());

  useEffect(() => {
    if (isOpen) {
      const current = getLiveTvUrl();
      setTvUrl(current);
      setCustomUrlInput(current);
    }
  }, [isOpen]);

  if (!isOpen) {
    return null;
  }

  const localhostActive = isLocalhostUrl(tvUrl);

  const handleSaveCustomUrl = (e) => {
    e.preventDefault();
    const normalized = normalizeTvUrl(customUrlInput) || getDefaultLiveTvUrl();
    try {
      window.localStorage.setItem(PUBLIC_TV_URL_STORAGE_KEY, normalized);
    } catch {
      // Ignore storage errors
    }
    setTvUrl(normalized);
    setCustomUrlInput(normalized);
    window.dispatchEvent(new Event('snack-tv-url-updated'));
  };

  const handleResetUrl = () => {
    try {
      window.localStorage.removeItem(PUBLIC_TV_URL_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    const fallback = getDefaultLiveTvUrl();
    setTvUrl(fallback);
    setCustomUrlInput(fallback);
    window.dispatchEvent(new Event('snack-tv-url-updated'));
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(tvUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Live TV Analytics QR Code"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white border border-[#E2E8F0] shadow-2xl overflow-hidden text-[#0F172A]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-r from-[#047857] to-[#7C4DFF] px-5 py-4 flex items-center justify-between text-white">
          <div className="flex items-center gap-2">
            <QrCode className="h-5 w-5" />
            <div>
              <h3 className="text-sm font-extrabold">Live TV Analytics QR</h3>
              <p className="text-[11px] text-white/80">
                Scan on mobile to watch live drink prices &amp; graphs
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR modal"
            className="p-1 rounded-lg bg-white/15 hover:bg-white/25 text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 flex flex-col items-center text-center">
          {localhostActive && (
            <div className="mb-3 w-full rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-left text-[11px] text-amber-900 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                <strong>On localhost:</strong> Phones cannot reach <code>localhost</code>. Paste your{' '}
                <strong>deployed Vercel URL</strong> or your <strong>PC Wi-Fi IP</strong> (e.g.{' '}
                <code>http://192.168.x.x:5173/tv</code>) below so mobile scanning works.
              </span>
            </div>
          )}

          <div className="rounded-2xl bg-white p-3.5 border-2 border-[#047857]/20 shadow-md">
            <QRCodeSVG
              value={tvUrl}
              size={204}
              level="M"
              bgColor="#FFFFFF"
              fgColor="#0F172A"
            />
          </div>

          <p className="mt-3 text-xs font-bold text-[#0F172A]">
            Point any mobile camera at this QR code
          </p>
          <p className="mt-1 text-[11px] font-mono text-[#475569] break-all bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 w-full">
            {tvUrl}
          </p>

          <form onSubmit={handleSaveCustomUrl} className="mt-3 w-full flex items-center gap-1.5 print:hidden">
            <input
              type="text"
              value={customUrlInput}
              onChange={(e) => setCustomUrlInput(e.target.value)}
              placeholder="https://your-site.vercel.app/tv or http://192.168.x.x:5173/tv"
              className="flex-1 min-w-0 rounded-lg bg-[#FAFAFC] border border-[#E2E8F0] focus:border-[#047857] focus:bg-white focus:outline-none px-2.5 py-1.5 text-[11px] font-mono text-[#0F172A]"
              aria-label="Mobile QR Target URL"
            />
            <button
              type="submit"
              className="px-2.5 py-1.5 rounded-lg bg-[#0F172A] hover:bg-[#312E81] text-white text-[11px] font-bold cursor-pointer shrink-0"
            >
              Set URL
            </button>
            <button
              type="button"
              onClick={handleResetUrl}
              title="Reset to current site URL"
              className="p-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-[#475569] cursor-pointer shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </form>

          <div className="mt-3 grid grid-cols-3 gap-2 w-full print:hidden">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl bg-[#ECFDF5] hover:bg-[#A7F3D0] text-[#047857] text-xs font-bold cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-[#0F172A] text-xs font-bold cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </button>
            <a
              href={tvUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl bg-[#047857] hover:bg-[#047857] text-white text-xs font-bold"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Compact scannable QR code card for the Digital Menu Card on Public TV Display.
 */
export function MenuCardQrBadge({ onOpenModal, isDay = false }) {
  const [scanToken, setScanToken] = useState(() => String(Math.floor(Date.now() / 15000)));
  const [menuUrl, setMenuUrl] = useState(() => getMenuCardUrl(scanToken));

  useEffect(() => {
    const syncUrl = () => setMenuUrl(getMenuCardUrl(scanToken));
    syncUrl();
    window.addEventListener('snack-tv-url-updated', syncUrl);
    window.addEventListener('storage', syncUrl);
    return () => {
      window.removeEventListener('snack-tv-url-updated', syncUrl);
      window.removeEventListener('storage', syncUrl);
    };
  }, [scanToken]);

  useEffect(() => {
    const rotate = setInterval(() => {
      setScanToken(String(Math.floor(Date.now() / 15000)));
    }, 15000);
    return () => clearInterval(rotate);
  }, []);

  return (
    <button
      type="button"
      onClick={onOpenModal}
      title="Scan with mobile camera to view our Digital Menu Card"
      className={`group inline-flex items-center gap-2 rounded-xl border p-1.5 pr-2.5 transition-all cursor-pointer shrink-0 ${
        isDay
          ? 'bg-emerald-50/80 hover:bg-emerald-100/80 border-emerald-200 text-slate-800'
          : 'bg-emerald-950/60 hover:bg-emerald-900/70 border-emerald-700/70 text-white'
      }`}
    >
      <div className="rounded-lg bg-white p-1 shadow-xs shrink-0">
        <QRCodeSVG
          value={menuUrl}
          size={58}
          level="M"
          bgColor="#FFFFFF"
          fgColor="#111827"
        />
      </div>
      <div className="text-left leading-tight">
        <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-emerald-500">
          <BookOpen className="h-3 w-3" />
          Menu Card
        </span>
        <p className={`text-[11px] font-bold mt-0.5 ${isDay ? 'text-slate-900' : 'text-white'}`}>
          Scan Menu
        </p>
        <p className={`text-[9px] ${isDay ? 'text-slate-500' : 'text-slate-300'}`}>
          Dishes &amp; prices
        </p>
      </div>
    </button>
  );
}

/**
 * Large scannable modal for the Digital Menu Card QR.
 */
export function MenuCardQrModal({ isOpen, onClose }) {
  const [copied, setCopied] = useState(false);
  const [menuUrl, setMenuUrl] = useState(() =>
    getMenuCardUrl(String(Math.floor(Date.now() / 15000)))
  );

  useEffect(() => {
    if (isOpen) {
      setMenuUrl(getMenuCardUrl(String(Math.floor(Date.now() / 15000))));
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(menuUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Digital Menu Card QR Code"
    >
      <div className="w-full max-w-md rounded-2xl bg-white border border-[#E2E8F0] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#047857] text-white">
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5" />
            <div>
              <h3 className="text-sm font-extrabold">Digital Menu Card QR</h3>
              <p className="text-[11px] text-emerald-100">
                Customers can scan to view dishes, images &amp; prices
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/15 transition-colors cursor-pointer"
            aria-label="Close Menu QR modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 flex flex-col items-center text-center">
          <div className="p-4 rounded-2xl bg-white border-2 border-[#E2E8F0] shadow-sm">
            <QRCodeSVG
              value={menuUrl}
              size={204}
              level="M"
              bgColor="#FFFFFF"
              fgColor="#0F172A"
            />
          </div>

          <p className="mt-3 text-xs font-bold text-[#0F172A]">
            Scan to open Snack Exchange Menu Card
          </p>
          <p className="mt-1 text-[11px] font-mono text-[#475569] break-all bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 w-full">
            {menuUrl}
          </p>

          <div className="mt-4 grid grid-cols-3 gap-2 w-full print:hidden">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl bg-[#ECFDF5] hover:bg-[#A7F3D0] text-[#047857] text-xs font-bold cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-[#0F172A] text-xs font-bold cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </button>
            <a
              href={menuUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl bg-[#047857] text-white text-xs font-bold"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
