import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Clock, QrCode } from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import MenuCardBooklet from '../../components/menu/MenuCardBooklet';
import { MenuCardQrModal } from '../../components/common/LiveTvQrModal';
import { useSocket } from '../../hooks/useSocket';
import { useToast } from '../../hooks/useToast';
import { getPublicShopSettings } from '../../services/product.service';

const formatCountdown = (totalSec) => {
  const safe = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

export default function CustomerMenuCardPage() {
  const navigate = useNavigate();
  const { socket } = useSocket();
  const { showError } = useToast();
  const [qrOpen, setQrOpen] = useState(false);
  const [remainingSec, setRemainingSec] = useState(null);
  const alertedTenSecRef = useRef(false);

  useEffect(() => {
    let mounted = true;
    getPublicShopSettings()
      .then((res) => {
        if (!mounted) return;
        const mins = Math.max(1, Number(res?.data?.menuCardDurationMin || 5));
        setRemainingSec(mins * 60);
        alertedTenSecRef.current = false;
      })
      .catch(() => {
        if (!mounted) return;
        setRemainingSec(5 * 60);
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!socket) return undefined;
    const onSettings = (payload) => {
      if (payload?.menuCardDurationMin) {
        const mins = Math.max(1, Number(payload.menuCardDurationMin));
        setRemainingSec(mins * 60);
        alertedTenSecRef.current = false;
      }
    };
    socket.on('shop:settings', onSettings);
    return () => socket.off('shop:settings', onSettings);
  }, [socket]);

  useEffect(() => {
    if (remainingSec === null) return undefined;
    if (remainingSec <= 0) {
      showError(
        'Menu card session expired. Scan the QR again for the menu card.',
        'Menu Card Exited'
      );
      navigate('/customer/dashboard', { replace: true });
      return undefined;
    }

    if (remainingSec === 10 && !alertedTenSecRef.current) {
      alertedTenSecRef.current = true;
      showError(
        'Menu card session expires in 10 seconds. Scan the QR again for the menu card.',
        'Expiring Soon'
      );
    }

    const timer = setTimeout(() => {
      setRemainingSec((prev) => (prev === null ? null : Math.max(0, prev - 1)));
    }, 1000);
    return () => clearTimeout(timer);
  }, [remainingSec, navigate, showError]);

  const showTenSecAlert = remainingSec !== null && remainingSec > 0 && remainingSec <= 10;

  return (
    <DashboardShell
      title="Menu Card"
      description="Select a category first to view Veg and Non-Veg dishes with photos, descriptions, and live costs."
      actions={
        <div className="flex items-center gap-2">
          {remainingSec !== null && (
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-mono font-extrabold border ${
                showTenSecAlert
                  ? 'bg-red-50 border-red-300 text-red-700 animate-pulse'
                  : 'bg-white border-[#E2E8F0] text-[#475569]'
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              {formatCountdown(remainingSec)}
            </span>
          )}
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#ECFDF5] hover:bg-[#D1FAE5] border border-[#A7F3D0] text-xs font-extrabold text-[#065F46] transition-colors cursor-pointer"
          >
            <QrCode className="h-3.5 w-3.5 text-[#047857]" />
            <span>Menu Card QR</span>
          </button>
        </div>
      }
    >
      {showTenSecAlert && (
        <div className="mb-4 rounded-2xl bg-red-600 text-white px-4 py-3 shadow-md flex items-center gap-2.5">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <p className="text-xs sm:text-sm font-extrabold">
            Menu card session expires in {remainingSec} second{remainingSec === 1 ? '' : 's'}! Scan the QR again for the menu card.
          </p>
        </div>
      )}

      <MenuCardBooklet />
      <MenuCardQrModal isOpen={qrOpen} onClose={() => setQrOpen(false)} />
    </DashboardShell>
  );
}
