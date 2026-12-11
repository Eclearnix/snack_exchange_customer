import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Minus,
  Plus,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import ProductImage from './ProductImage';
import { formatINR } from '../../utils/currency';

const DEMAND_BADGE = {
  HIGH: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  NORMAL: 'bg-[#F3EEFF] text-[#6D3FE0] border-[#6D3FE0]/25',
  LOW: 'bg-red-50 text-red-700 border-red-200',
};

export default function ProductCard({ product, qty = 0, onChangeQty }) {
  const isDynamicSoda =
    product.pricingMode !== 'fixed_pos' &&
    String(product.category || '').trim().toLowerCase() === 'planet sodas';
  const span = Math.max(product.maxPrice - product.minPrice, 1);
  const progress = Math.min(
    100,
    Math.max(0, ((product.currentPrice - product.minPrice) / span) * 100)
  );
  const ticker = product.name.slice(0, 4).toUpperCase();
  const availableStock = product.stock?.availableStock ?? 0;
  const piecesSold = product.stock?.piecesSold ?? 0;
  const isOutOfStock = availableStock === 0;
  const isLowStock = product.stock?.isLowStock;
  const isSelected = qty > 0 && !isOutOfStock;

  const delta = product.pricing?.delta ?? 0;
  const direction = product.pricing?.direction || 'neutral';
  const demandState =
    isLowStock || isOutOfStock ? 'HIGH' : product.pricing?.demandState || 'NORMAL';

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
          : 'border border-[#E5E7EB] hover:border-[#6D3FE0]/50 shadow-sm hover:shadow-md'
      }`}
    >
      {/* Large Full-Width Product Image Header */}
      <div className="relative w-full h-48 sm:h-52 overflow-hidden bg-[#FAFAFC] border-b border-[#E5E7EB]">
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
          className={`absolute top-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border shadow-sm backdrop-blur-sm ${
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

      {/* Compact Details & Counter Stepper */}
      <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
        <div>
          {/* Compact Title & Category */}
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1 min-w-0">
              <h3 className="text-xs font-extrabold text-[#1E1B4B] truncate">{product.name}</h3>
              <span className="text-[8px] font-mono font-semibold px-1 py-0.5 rounded bg-[#F3EEFF] text-[#6D3FE0] shrink-0">
                {ticker}
              </span>
            </div>
            <p className="text-[10px] text-[#6B7280] truncate shrink-0">{product.category}</p>
          </div>

          {/* Live Price Strip (Dynamic for planet Sodas, Fixed POS for all others) */}
          <div className="mt-1.5 rounded-lg bg-[#FAFAFC] border border-[#E5E7EB] px-2 py-1.5">
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-extrabold font-mono text-[#1E1B4B]">
                  {formatINR(product.currentPrice)}
                </span>
                {isDynamicSoda ? (
                  <span
                    className={`text-[8px] font-bold uppercase px-1 py-0.5 rounded border leading-none ${
                      DEMAND_BADGE[demandState] || DEMAND_BADGE.NORMAL
                    }`}
                  >
                    {demandState}
                  </span>
                ) : (
                  <span className="text-[8px] font-bold uppercase px-1 py-0.5 rounded border leading-none bg-gray-100 text-[#6B7280] border-[#E5E7EB]">
                    FIXED POS
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[9px] font-medium text-[#6B7280]">
                  {piecesSold} sold
                </span>
                {isDynamicSoda && (
                  direction === 'up' ? (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-mono font-bold text-emerald-600">
                      <TrendingUp className="h-2.5 w-2.5" />+{formatINR(delta)}
                    </span>
                  ) : direction === 'down' ? (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-mono font-bold text-market-red">
                      <TrendingDown className="h-2.5 w-2.5" />{formatINR(delta)}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-mono text-[#6B7280]">
                      ₹0
                    </span>
                  )
                )}
              </div>
            </div>

            {isDynamicSoda ? (
              <div className="mt-1.5 flex items-center gap-1.5 text-[9px] font-mono text-[#6B7280]">
                <span className="shrink-0">{formatINR(product.minPrice)}</span>
                <div className="h-1 flex-1 rounded-full bg-gray-200 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      direction === 'up'
                        ? 'bg-market-green'
                        : direction === 'down'
                          ? 'bg-market-red'
                          : 'bg-[#6D3FE0]'
                    }`}
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <span className="shrink-0">{formatINR(product.maxPrice)}</span>
              </div>
            ) : (
              <div className="mt-1 flex items-center justify-between text-[9px] font-mono text-[#6B7280]">
                <span>Stock Left: {availableStock} pcs</span>
                <span>Fixed Price</span>
              </div>
            )}
          </div>
        </div>

        {/* Single Compact Bottom Row: Stepper + Subtotal + Chart Link */}
        <div className="flex items-center justify-between gap-1.5">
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
              className="p-1 text-[#6B7280] hover:text-[#1E1B4B] disabled:opacity-40 cursor-pointer"
            >
              <Minus className="h-3 w-3" />
            </button>
            <span className="px-2 text-xs font-mono font-extrabold text-[#1E1B4B] min-w-[1.5rem] text-center">
              {qty}
            </span>
            <button
              type="button"
              disabled={isOutOfStock || qty >= availableStock}
              onClick={() => setSafeQty(qty + 1)}
              aria-label={`Increase ${product.name} count`}
              className="p-1 text-[#6D3FE0] hover:text-[#5B2BD6] disabled:opacity-40 cursor-pointer"
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>

          <span
            className={`text-[11px] font-mono font-extrabold ${
              isSelected ? 'text-[#6D3FE0]' : 'text-[#1E1B4B]'
            }`}
          >
            {formatINR(product.currentPrice * qty)}
          </span>

          <Link
            to={`/customer/products/${product._id}`}
            title="View Price Chart & Details"
            className="inline-flex items-center gap-0.5 rounded-lg bg-[#FAFAFC] hover:bg-gray-100 text-[#6B7280] hover:text-[#1E1B4B] border border-[#E5E7EB] px-2 py-1 text-[10px] font-semibold transition-colors shrink-0"
          >
            Chart
            <ArrowUpRight className="h-2.5 w-2.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
