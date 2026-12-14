import { Minus, Plus } from 'lucide-react';
import ProductImage from './ProductImage';
import { formatINR } from '../../utils/currency';

export default function ProductCard({
  product,
  qty = 0,
  onChangeQty,
  recipeStatus = null,
}) {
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
      className={`rounded-2xl bg-white border p-2.5 shadow-sm flex items-center gap-3 transition-all ${
        qty > 0
          ? 'border-[#7CE08A] ring-1 ring-[#7CE08A]/20'
          : isOutOfStock
          ? 'border-[#E5E7EB] opacity-75'
          : 'border-[#E5E7EB] hover:border-[#7CE08A]/50'
      }`}
    >
      {/* Left: Square Product Image */}
      <div className="h-20 w-20 rounded-xl overflow-hidden bg-[#FAFAFC] border border-[#E5E7EB] shrink-0">
        <ProductImage
          src={product.image}
          alt={product.name}
          className="h-full w-full"
        />
      </div>

      {/* Right: Name, Cost & Stock, + / - Stepper */}
      <div className="flex-1 min-w-0 flex flex-col justify-between gap-1.5">
        <div>
          <h3 className="text-xs font-extrabold text-[#113819] leading-snug line-clamp-2">
            {product.name}
          </h3>
          <div className="flex items-center justify-between gap-1.5 mt-0.5">
            <span className="text-sm font-mono font-extrabold text-[#15803D]">
              {formatINR(product.currentPrice)}
            </span>
            <span
              className={`text-[10px] font-mono truncate ${
                isOutOfStock ? 'text-[#EF4444]' : 'text-[#6B7280]'
              }`}
            >
              {isPlanetSoda ? `Avail: ${availableStock}` : `${availableStock} pcs`}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-1.5">
          <div className="inline-flex items-center rounded-lg border border-[#E5E7EB] bg-[#FAFAFC]">
            <button
              type="button"
              disabled={qty <= 0}
              onClick={() => onChangeQty?.(pid, Math.max(0, qty - 1))}
              className="p-1 text-[#6B7280] hover:text-[#113819] disabled:opacity-40 cursor-pointer"
              aria-label={`Decrease ${product.name}`}
            >
              <Minus className="h-3 w-3" />
            </button>
            <span className="px-2 text-xs font-mono font-extrabold text-[#113819] min-w-[1.4rem] text-center">
              {qty}
            </span>
            <button
              type="button"
              disabled={isOutOfStock || qty >= maxAllowed}
              onClick={() => onChangeQty?.(pid, Math.min(maxAllowed, qty + 1))}
              className="p-1 text-[#15803D] hover:text-[#15803D] disabled:opacity-40 cursor-pointer"
              aria-label={`Increase ${product.name}`}
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>

          {qty > 0 ? (
            <span className="text-[11px] font-bold text-[#113819] font-mono tabular-nums">
              {formatINR(qty * Number(product.currentPrice || 0))}
            </span>
          ) : recipeStatus === 'out_of_stock' ? (
            <span className="px-1.5 py-0.5 rounded bg-red-50 text-[#EF4444] text-[9px] font-bold">
              Ing. Out
            </span>
          ) : recipeStatus === 'low_stock' ? (
            <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 text-[9px] font-bold">
              Ing. Low
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
