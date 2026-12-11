import { Minus, Plus } from 'lucide-react';
import ProductImage from './ProductImage';
import { formatINR } from '../../utils/currency';

export default function ProductCard({ product, qty = 0, onChangeQty }) {
  const isPlanetSoda =
    product.inventoryMode === 'soda_tank' ||
    String(product.category || '').trim().toLowerCase() === 'planet sodas';
  const availableStock = product.stock?.availableStock ?? 0;
  const isOutOfStock = availableStock === 0;
  const isLowStock = Boolean(product.stock?.isLowStock);
  const isSelected = qty > 0 && !isOutOfStock;

  const setSafeQty = (nextQty) => {
    if (isOutOfStock) return;
    const clamped = Math.max(0, Math.min(availableStock, nextQty));
    onChangeQty?.(product._id, clamped);
  };

  return (
    <div
      className={`group overflow-hidden bg-white rounded-2xl transition-all flex flex-col justify-between ${
        isSelected
          ? 'border-2 border-[#6D3FE0] ring-2 ring-[#6D3FE0]/15 shadow-md'
          : 'border border-[#E5E7EB] hover:border-[#6D3FE0]/50 shadow-sm'
      }`}
    >
      {/* 1:1 Square Product Image (matches square product images with full display) */}
      <div className="relative w-full aspect-square overflow-hidden bg-[#FAFAFC] border-b border-[#E5E7EB]">
        <ProductImage
          src={product.image}
          alt={product.name}
          variant="banner"
          className="w-full h-full transition-transform duration-300 group-hover:scale-105"
        />

        {isSelected && (
          <span className="absolute top-2 left-2 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#6D3FE0] text-white shadow-sm">
            {qty} Selected
          </span>
        )}

        <span
          className={`absolute top-2 right-2 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border shadow-sm backdrop-blur-sm ${
            isOutOfStock
              ? 'bg-red-50/95 text-red-700 border-red-200'
              : isLowStock
                ? 'bg-amber-50/95 text-amber-700 border-amber-200'
                : 'bg-emerald-50/95 text-emerald-700 border-emerald-200'
          }`}
        >
          {isOutOfStock ? 'Out of Stock' : isLowStock ? 'Low Stock' : 'In Stock'}
        </span>
      </div>

      {/* Essential Counter Details Only: Name, Cost, Availability/Stock, Billing Stepper */}
      <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
        <div className="space-y-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-xs font-extrabold text-[#1E1B4B] leading-snug line-clamp-2">
              {product.name}
            </h3>
            <span className="text-sm font-extrabold font-mono text-[#6D3FE0] shrink-0">
              {formatINR(product.currentPrice)}
            </span>
          </div>

          <div className="flex items-center justify-between text-[11px] text-[#6B7280]">
            <span className="truncate">{product.category}</span>
            <span className="font-mono font-bold text-[#1E1B4B] shrink-0">
              {isPlanetSoda
                ? `Availability: ${availableStock}`
                : `Stock: ${availableStock} pcs`}
            </span>
          </div>
        </div>

        {/* Billing Stepper */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E5E7EB]/70">
          <div
            className={`inline-flex items-center rounded-lg border ${
              isSelected
                ? 'bg-[#F3EEFF] border-[#6D3FE0]/40'
                : 'bg-[#FAFAFC] border-[#E5E7EB]'
            }`}
          >
            <button
              type="button"
              disabled={isOutOfStock || qty <= 0}
              onClick={() => setSafeQty(qty - 1)}
              aria-label={`Decrease ${product.name} count`}
              className="p-1.5 text-[#6B7280] hover:text-[#1E1B4B] disabled:opacity-40 cursor-pointer"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="px-2.5 text-xs font-mono font-extrabold text-[#1E1B4B] min-w-[1.75rem] text-center">
              {qty}
            </span>
            <button
              type="button"
              disabled={isOutOfStock || qty >= availableStock}
              onClick={() => setSafeQty(qty + 1)}
              aria-label={`Increase ${product.name} count`}
              className="p-1.5 text-[#6D3FE0] hover:text-[#5B2BD6] disabled:opacity-40 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          <span
            className={`text-xs font-mono font-extrabold ${
              isSelected ? 'text-[#6D3FE0]' : 'text-[#1E1B4B]'
            }`}
          >
            {formatINR(product.currentPrice * qty)}
          </span>
        </div>
      </div>
    </div>
  );
}
