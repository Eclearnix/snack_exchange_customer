import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, BookOpen, Clock, QrCode } from 'lucide-react';
import SnackExchangeLogo from '../../components/common/SnackExchangeLogo';
import MenuCardBooklet from '../../components/menu/MenuCardBooklet';
import { useSocket } from '../../hooks/useSocket';
import { getPublicShopSettings } from '../../services/product.service';

const formatCountdown = (totalSec) => {
  const safe = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

export default function PublicMenuCardPage() {
  const { socket } = useSocket();
  const [durationMin, setDurationMin] = useState(5);
  const [remainingSec, setRemainingSec] = useState(5 * 60);
  const [expired, setExpired] = useState(false);
  const alertedRef = useRef(false);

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

  const showTenSecAlert = !expired && remainingSec > 0 && remainingSec <= 10;

  return (
    <div className="min-h-screen w-full bg-[#F1F5F9] text-[#0F172A] flex flex-col">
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

      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-5">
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
            <div className="mb-4">
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F172A]">
                Today&apos;s Menu Card
              </h1>
              <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
                Browse categories, Veg &amp; Non-Veg dishes, descriptions, and live prices.
              </p>
            </div>

            <MenuCardBooklet />
          </>
        )}
      </main>
    </div>
  );
}
