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
      <div className="relative w-full h-44 sm:h-48 overflow-hidden bg-[#FAFAFC] border-b border-[#E5E7EB]">
        <ProductImage
          src={product.image}
          alt={product.name}
          variant="banner"
          className="w-full h-full transition-transform duration-300 group-hover:scale-105"
        />

        {isSelected && (
          <span className="absolute top-3 left-3 inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#6D3FE0] text-white shadow-sm">
            {qty} Selected
          </span>
        )}

        <span
          className={`absolute top-3 right-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border shadow-sm backdrop-blur-sm ${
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

      {/* Card Body + Counter Stepper */}
      <div className="p-5 flex-1 flex flex-col justify-between">
        <div>
          {/* Title & Category */}
          <div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <h3 className="text-base font-bold text-[#1E1B4B]">{product.name}</h3>
              <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[#F3EEFF] text-[#6D3FE0]">
                {ticker}
              </span>
            </div>
            <p className="text-xs text-[#6B7280] mt-0.5">{product.category}</p>
          </div>

          {/* Description */}
          <p className="text-xs text-[#6B7280] mt-2.5 line-clamp-2 leading-relaxed">
            {product.description}
          </p>

          {/* Live Market Price Block */}
          <div className="mt-4 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span
                className={`text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded border ${
                  DEMAND_BADGE[demandState] || DEMAND_BADGE.NORMAL
                }`}
              >
                {demandState} DEMAND
              </span>

              {direction === 'up' ? (
                <span className="inline-flex items-center gap-1 text-xs font-mono font-bold text-emerald-600">
                  <TrendingUp className="h-3.5 w-3.5" />
                  +{formatINR(delta)}
                </span>
              ) : direction === 'down' ? (
                <span className="inline-flex items-center gap-1 text-xs font-mono font-bold text-market-red">
                  <TrendingDown className="h-3.5 w-3.5" />
                  {formatINR(delta)}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-mono text-[#6B7280]">
                  <Minus className="h-3.5 w-3.5" />
                  ₹0
                </span>
              )}
            </div>

            <p className="text-2xl font-extrabold font-mono text-[#1E1B4B] mt-2">
              {formatINR(product.currentPrice)}
            </p>
            <p className="text-[11px] font-medium text-[#6B7280] mt-1">
              {isOutOfStock
                ? `${piecesSold} sold • Sold out due to high demand`
                : isLowStock
                  ? `${piecesSold} sold • Low stock = High demand`
                  : demandState === 'HIGH'
                    ? `${piecesSold} sold • Selling fast right now`
                    : demandState === 'LOW'
                      ? `${piecesSold} sold • Plenty in stock`
                      : `${piecesSold} sold • Steady buying`}
            </p>

            {/* Price Band Bar */}
            <div className="mt-3">
              <div className="h-1.5 w-full rounded-full bg-gray-200 overflow-hidden">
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
              <div className="flex justify-between text-[11px] font-mono text-[#6B7280] mt-1.5">
                <span>Min {formatINR(product.minPrice)}</span>
                <span>Max {formatINR(product.maxPrice)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Counter Quantity Stepper + Details Link */}
        <div className="mt-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div
              className={`inline-flex items-center rounded-xl border ${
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
                className="p-2.5 text-[#6B7280] hover:text-[#1E1B4B] disabled:opacity-40 cursor-pointer"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="px-3.5 text-sm font-mono font-extrabold text-[#1E1B4B] min-w-[2.25rem] text-center">
                {qty}
              </span>
              <button
                type="button"
                disabled={isOutOfStock || qty >= availableStock}
                onClick={() => setSafeQty(qty + 1)}
                aria-label={`Increase ${product.name} count`}
                className="p-2.5 text-[#6D3FE0] hover:text-[#5B2BD6] disabled:opacity-40 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            <div className="text-right">
              <span className="block text-[10px] uppercase tracking-wider text-[#6B7280] font-semibold">
                Subtotal
              </span>
              <strong
                className={`text-sm font-mono font-extrabold ${
                  isSelected ? 'text-[#6D3FE0]' : 'text-[#1E1B4B]'
                }`}
              >
                {formatINR(product.currentPrice * qty)}
              </strong>
            </div>
          </div>

          <Link
            to={`/customer/products/${product._id}`}
            className="inline-flex items-center justify-center gap-1.5 w-full rounded-xl bg-[#FAFAFC] hover:bg-gray-100 text-[#6B7280] hover:text-[#1E1B4B] border border-[#E5E7EB] px-3 py-1.5 text-[11px] font-semibold transition-colors"
          >
            View Price Chart &amp; Details
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
