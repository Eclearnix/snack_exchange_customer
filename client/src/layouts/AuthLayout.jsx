import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import SnackExchangeLogo from '../components/common/SnackExchangeLogo';

const SHOWCASE_VIDEO_SRC = encodeURI(
  '/images/Beverage_bottles_commercial_anim\u2026_e7f7259e_1080p.mp4'
);

export default function AuthLayout({ title, subtitle, children }) {
  const navigate = useNavigate();

  const handleBack = () => {
    if (window.history.state?.idx > 0) {
      navigate(-1);
      return;
    }
    navigate('/login');
  };

  return (
    <div className="min-h-screen w-full bg-white grid grid-cols-1 md:grid-cols-2">
      {/* Left Brand Showcase Panel with Full-Background Video */}
      <section className="relative min-h-[240px] bg-gradient-to-br from-[#5B2BD6] to-[#7C4DFF] text-white flex flex-col justify-start px-6 sm:px-12 py-10 overflow-hidden">
        <video
          src={SHOWCASE_VIDEO_SRC}
          autoPlay
          loop
          muted
          playsInline
          aria-label="Snack Exchange beverage market showcase video"
          className="absolute inset-0 w-full h-full object-cover object-center z-0"
        />
        <div
          className="absolute inset-0 z-[1] pointer-events-none"
          style={{
            background:
              'linear-gradient(155deg, rgba(91, 43, 214, 0.72) 0%, rgba(124, 77, 255, 0.38) 52%, rgba(30, 27, 75, 0.45) 100%)',
          }}
          aria-hidden="true"
        />

        <div className="relative z-10 max-w-md">
          <h2 className="text-2xl sm:text-4xl font-extrabold leading-tight tracking-tight drop-shadow">
            Trade Beverages.
            <br />
            Grow Your Portfolio.
          </h2>
          <p className="mt-3 text-sm text-white/90 leading-relaxed max-w-sm drop-shadow-sm">
            Explore the live beverage market, track price trends, and collect fresh drinks at market rates.
          </p>
          <div className="w-14 h-1 rounded-full bg-white mt-5" />
        </div>
      </section>

      {/* Right Form Panel */}
      <section className="relative bg-white flex flex-col items-center justify-center px-6 pt-14 pb-10 sm:px-10 sm:py-10">
        <button
          type="button"
          onClick={handleBack}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white hover:bg-[#F3EEFF] border border-gray-200 hover:border-[#6D3FE0]/30 shadow-sm text-xs font-semibold text-[#1E1B4B] hover:text-[#6D3FE0] transition-colors cursor-pointer absolute top-5 left-6"
        >
          <ArrowLeft className="h-3.5 w-3.5 text-[#6D3FE0]" />
          Back
        </button>

        <div className="hidden md:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-gray-200 shadow-sm text-xs font-semibold text-[#1E1B4B] absolute top-5 right-6">
          <span className="h-2 w-2 rounded-full bg-market-green" />
          Live Market
        </div>

        <div className="w-full max-w-sm">
          <div className="flex flex-col items-center text-center mb-6">
            <SnackExchangeLogo showTagline />
            <h1 className="text-2xl font-extrabold text-[#1E1B4B] mt-5 tracking-tight">
              {title}
            </h1>
            <p className="text-xs text-[#6B7280] mt-1">{subtitle}</p>
          </div>

          {children}
        </div>
      </section>
    </div>
  );
}
