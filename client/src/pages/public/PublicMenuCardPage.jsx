import { BookOpen } from 'lucide-react';
import SnackExchangeLogo from '../../components/common/SnackExchangeLogo';
import MenuCardBooklet from '../../components/menu/MenuCardBooklet';

export default function PublicMenuCardPage() {
  return (
    <div className="min-h-screen w-full bg-[#F1F5F9] text-[#0F172A] flex flex-col">
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/95 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <SnackExchangeLogo />
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-xs font-extrabold shrink-0">
            <BookOpen className="h-3.5 w-3.5 text-[#047857]" />
            <span>Digital Menu Card</span>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-5">
        <div className="mb-4">
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F172A]">
            Today&apos;s Menu Card
          </h1>
          <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
            Browse all dishes we are serving with live prices, descriptions, and photos.
          </p>
        </div>

        <MenuCardBooklet />
      </main>
    </div>
  );
}
