import { useState } from 'react';
import { QrCode } from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import MenuCardBooklet from '../../components/menu/MenuCardBooklet';
import { MenuCardQrModal } from '../../components/common/LiveTvQrModal';

export default function CustomerMenuCardPage() {
  const [qrOpen, setQrOpen] = useState(false);

  return (
    <DashboardShell
      title="Menu Card"
      description="Select a category first to view Veg and Non-Veg dishes with photos, descriptions, and live costs."
      actions={
        <button
          type="button"
          onClick={() => setQrOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#ECFDF5] hover:bg-[#D1FAE5] border border-[#A7F3D0] text-xs font-extrabold text-[#065F46] transition-colors cursor-pointer"
        >
          <QrCode className="h-3.5 w-3.5 text-[#047857]" />
          <span>Menu Card QR</span>
        </button>
      }
    >
      <MenuCardBooklet useShellBack />
      <MenuCardQrModal isOpen={qrOpen} onClose={() => setQrOpen(false)} />
    </DashboardShell>
  );
}
