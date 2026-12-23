import { Minus, Plus } from 'lucide-react';
import ProductImage from './ProductImage';
import { formatINR } from '../../utils/currency';

export default function ProductCard({
  product,
  qty = 0,
  onChangeQty,
  sodaVariant = 'regular',
  onChangeSodaVariant,
  recipeStatus = null,
  makeableUnits = null,
  hasExpiredIngredient = false,
}) {
  const pid = product._id || product.id;
  const isPlanetSoda =
    product.inventoryMode === 'soda_tank' ||
    String(product.category || '').trim().toLowerCase() === 'planet sodas';
  const effectivePrice = isPlanetSoda
    ? sodaVariant === 'add_on'
      ? 20
      : sodaVariant === 'reorder'
        ? 10
        : product.currentPrice
    : product.currentPrice;
  const rawStock = Math.max(
    0,
    Number(product.stock?.availableStock ?? product.availableStock ?? 0)
  );
  const hasRecipe = makeableUnits !== null && makeableUnits !== undefined;
  const isExpired = Boolean(
    isPlanetSoda || !hasRecipe ? product.stock?.isExpired : hasExpiredIngredient
  );
  const availableStock = isExpired
    ? 0
    : isPlanetSoda
      ? rawStock
      : hasRecipe
        ? Math.max(0, Number(makeableUnits))
        : 0;
  const isOutOfStock = isExpired || (isPlanetSoda ? availableStock <= 0 : !hasRecipe || availableStock <= 0);
  const maxAllowed = availableStock;

  return (
    <div
      className={`rounded-2xl bg-white border p-2.5 shadow-sm flex items-center gap-3 transition-all ${
        qty > 0
          ? 'border-[#047857] ring-1 ring-[#047857]/20'
          : isOutOfStock
          ? 'border-[#E2E8F0] opacity-75'
          : 'border-[#E2E8F0] hover:border-[#047857]/50'
      }`}
    >
      {/* Left: Square Product Image */}
      <div className="h-20 w-20 rounded-xl overflow-hidden bg-[#FAFAFC] border border-[#E2E8F0] shrink-0">
        <ProductImage
          src={product.image}
          alt={product.name}
          className="h-full w-full"
        />
      </div>

      {/* Right: Name, Cost & Stock, + / - Stepper */}
      <div className="flex-1 min-w-0 flex flex-col justify-between gap-1.5">
        <div>
          <h3 className="text-xs font-extrabold text-[#0F172A] leading-snug line-clamp-2">
            {product.name}
          </h3>
          <div className="flex items-center justify-between gap-1.5 mt-0.5">
            <span className="text-sm font-mono font-extrabold text-[#047857]">
              {formatINR(effectivePrice)}
            </span>
            <span
              className={`text-[10px] font-mono truncate ${
                isOutOfStock ? 'text-[#EF4444]' : 'text-[#475569]'
              }`}
            >
              {isPlanetSoda ? `Avail: ${availableStock}` : `${availableStock} pcs`}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-1.5">
          <div className="inline-flex items-center rounded-xl border border-[#E2E8F0] bg-[#FAFAFC] overflow-hidden">
            <button
              type="button"
              disabled={qty <= 0}
              onClick={() => onChangeQty?.(pid, Math.max(0, qty - 1))}
              className="h-10 w-10 sm:h-9 sm:w-9 flex items-center justify-center text-[#475569] hover:text-[#0F172A] hover:bg-slate-200/60 active:bg-slate-200 disabled:opacity-40 cursor-pointer transition-colors"
              aria-label={`Decrease ${product.name}`}
            >
              <Minus className="h-4 w-4 stroke-[2.5]" />
            </button>
            <span className="px-2.5 text-sm font-mono font-extrabold text-[#0F172A] min-w-[2rem] text-center">
              {qty}
            </span>
            <button
              type="button"
              disabled={isOutOfStock || qty >= maxAllowed}
              onClick={() => onChangeQty?.(pid, Math.min(maxAllowed, qty + 1))}
              className="h-10 w-10 sm:h-9 sm:w-9 flex items-center justify-center text-[#047857] hover:bg-[#ECFDF5] active:bg-[#D1FAE5] disabled:opacity-40 cursor-pointer transition-colors"
              aria-label={`Increase ${product.name}`}
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
            </button>
          </div>

          {qty > 0 ? (
            <span className="text-[11px] font-bold text-[#0F172A] font-mono tabular-nums">
              {formatINR(qty * Number(effectivePrice || 0))}
            </span>
          ) : isExpired ? (
            <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[9px] font-extrabold">
              Product Expired
            </span>
          ) : !isPlanetSoda && !hasRecipe ? (
            <span className="px-1.5 py-0.5 rounded bg-red-50 text-[#EF4444] text-[9px] font-bold">
              No Recipe
            </span>
          ) : recipeStatus === 'out_of_stock' || isOutOfStock ? (
            <span className="px-1.5 py-0.5 rounded bg-red-50 text-[#EF4444] text-[9px] font-bold">
              {isPlanetSoda ? 'Out' : 'Ing. Out'}
            </span>
          ) : recipeStatus === 'low_stock' ? (
            <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 text-[9px] font-bold">
              Ing. Low
            </span>
          ) : null}
        </div>

        {isPlanetSoda && (
          <div className="grid grid-cols-3 gap-1 pt-0.5">
            {[
              { key: 'regular', label: 'Regular' },
              { key: 'add_on', label: 'Add-on ₹20' },
              { key: 'reorder', label: 'Re-order ₹10' },
            ].map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => onChangeSodaVariant?.(pid, opt.key)}
                className={`py-1 px-1 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer truncate ${
                  sodaVariant === opt.key
                    ? 'bg-[#047857] text-white border-[#047857]'
                    : 'bg-[#FAFAFC] text-[#475569] border-[#E2E8F0] hover:border-[#047857]/40'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
