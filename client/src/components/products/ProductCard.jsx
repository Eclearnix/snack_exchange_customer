import ProductImage from './ProductImage';
import { formatINR } from '../../utils/currency';

export default function ProductCard({ product, qty = 0, onChangeQty }) {
  const pid = product._id || product.id;
  const availableStock = Math.max(
    0,
    Number(product.stock?.availableStock ?? product.availableStock ?? 0)
  );
  const isPlanetSoda =
    product.inventoryMode === 'soda_tank' ||
    String(product.category || '').trim().toLowerCase() === 'planet sodas';
  const isOutOfStock = isPlanetSoda && availableStock <= 0;
  const maxAllowed = isPlanetSoda ? availableStock : 9999;

  return (
    <div
      className={`rounded-2xl border p-3 transition-all flex items-center gap-3 ${
        qty > 0
          ? 'border-[#6D3FE0] bg-[#FBF9FF] shadow-sm'
          : isOutOfStock
          ? 'border-[#E5E7EB] bg-[#F9FAFB] opacity-70'
          : 'border-[#E5E7EB] bg-white hover:border-[#C4B5FD] hover:shadow-sm'
      }`}
    >
      {/* Left: Square Product Image */}
      <div className="h-20 w-20 rounded-xl overflow-hidden bg-[#FAFAFC] border border-[#E5E7EB] shrink-0">
        <ProductImage
          src={product.image}
          alt={product.name}
          className="h-full w-full object-cover"
        />
      </div>

      {/* Right: Product Name, Cost, Availability & +/- Stepper */}
      <div className="min-w-0 flex-1 flex flex-col justify-between gap-1.5">
        <div>
          <h3 className="text-xs font-bold text-[#1E1E2F] leading-snug line-clamp-2">
            {product.name}
          </h3>
          <div className="mt-1 flex items-center justify-between gap-2">
            <span className="text-sm font-extrabold text-[#6D3FE0] font-mono tabular-nums">
              {formatINR(product.currentPrice)}
            </span>
            <span
              className={`text-[10px] font-semibold font-mono ${
                isOutOfStock ? 'text-[#EF4444]' : 'text-[#6B7280]'
              }`}
            >
              {isPlanetSoda ? `Avail: ${availableStock}` : `${availableStock} pcs`}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div className="inline-flex items-center rounded-lg border border-[#E5E7EB] bg-white">
            <button
              type="button"
              disabled={qty <= 0}
              onClick={() => onChangeQty?.(pid, Math.max(0, qty - 1))}
              className="h-7 w-7 flex items-center justify-center text-sm font-bold text-[#1E1E2F] hover:bg-[#F3F4F6] rounded-l-lg disabled:opacity-40 cursor-pointer"
              aria-label={`Decrease ${product.name}`}
            >
              -
            </button>
            <span className="w-7 text-center text-xs font-bold font-mono tabular-nums text-[#1E1E2F]">
              {qty}
            </span>
            <button
              type="button"
              disabled={isOutOfStock || qty >= maxAllowed}
              onClick={() => onChangeQty?.(pid, Math.min(maxAllowed, qty + 1))}
              className="h-7 w-7 flex items-center justify-center text-sm font-bold text-[#6D3FE0] hover:bg-[#F5F3FF] rounded-r-lg disabled:opacity-40 cursor-pointer"
              aria-label={`Increase ${product.name}`}
            >
              +
            </button>
          </div>

          {qty > 0 && (
            <span className="text-[11px] font-bold text-[#1E1E2F] font-mono tabular-nums">
              {formatINR(qty * Number(product.currentPrice || 0))}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
