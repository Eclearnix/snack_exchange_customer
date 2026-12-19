export default function SnackExchangeLogo({ showTagline = false }) {
  return (
    <div className="flex items-center gap-2.5">
      <img
        src="/images/snack-exchange-logo.jpg"
        alt="Snack Exchange"
        className="h-9 w-9 rounded-xl object-cover shrink-0 shadow-sm"
      />

      <div className="leading-tight">
        <div className="flex items-baseline gap-1 text-base font-extrabold tracking-tight">
          <span className="text-[#0F172A]">Snack</span>
          <span className="text-[#047857]">Exchange POS</span>
        </div>
        {showTagline && (
          <p className="text-[11px] font-semibold text-[#475569]">
            Taste the Market. Trade the Trend.
          </p>
        )}
      </div>
    </div>
  );
}
