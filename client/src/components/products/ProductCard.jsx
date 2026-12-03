import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Check,
  Minus,
  Plus,
  ShoppingCart,
  TrendingDown,
  TrendingUp,
  Zap,
} from 'lucide-react';
import ProductImage from './ProductImage';
import { useCart } from '../../hooks/useCart';
import { useToast } from '../../hooks/useToast';
import { formatINR } from '../../utils/currency';

const DEMAND_BADGE = {
  HIGH: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  NORMAL: 'bg-[#F3EEFF] text-[#6D3FE0] border-[#6D3FE0]/25',
  LOW: 'bg-red-50 text-red-700 border-red-200',
};

export default function ProductCard({ product, onBuyNow, buyingProductId = '' }) {
  const { addToCart } = useCart();
  const { showSuccess } = useToast();
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);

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
  const isBuying = buyingProductId === product._id;

  const delta = product.pricing?.delta ?? 0;
  const direction = product.pricing?.direction || 'neutral';
  const demandState =
    isLowStock || isOutOfStock ? 'HIGH' : product.pricing?.demandState || 'NORMAL';

  const handleAddToCart = () => {
    if (isOutOfStock) return;
    addToCart(product, qty);
    showSuccess(`Added ${qty} × ${product.name} to cart.`, 'Added to Cart');
    setAdded(true);
    setQty(1);
    setTimeout(() => setAdded(false), 1500);
  };

  const handleBuyNow = async () => {
    if (isOutOfStock || !onBuyNow) return;
    await onBuyNow(product, qty);
    setQty(1);
  };

  return (
    <div className="group overflow-hidden bg-white border border-[#E5E7EB] hover:border-[#6D3FE0]/50 rounded-2xl transition-all flex flex-col justify-between shadow-sm hover:shadow-md">
      {/* Large Full-Width Product Image Header */}
      <div className="relative w-full h-44 sm:h-48 overflow-hidden bg-[#FAFAFC] border-b border-[#E5E7EB]">
        <ProductImage
          src={product.image}
          alt={product.name}
          variant="banner"
          className="w-full h-full transition-transform duration-300 group-hover:scale-105"
        />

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

      {/* Card Body + Actions */}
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

        {/* Quantity + Buy Now / Cart Actions */}
        <div className="mt-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center rounded-lg bg-[#FAFAFC] border border-[#E5E7EB]">
              <button
                type="button"
                disabled={isOutOfStock || qty <= 1}
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="p-2 text-[#6B7280] hover:text-[#1E1B4B] disabled:opacity-40 cursor-pointer"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="px-2.5 text-xs font-mono font-bold text-[#1E1B4B]">
                {qty}
              </span>
              <button
                type="button"
                disabled={isOutOfStock || qty >= availableStock}
                onClick={() => setQty((q) => Math.min(availableStock, q + 1))}
                className="p-2 text-[#6B7280] hover:text-[#1E1B4B] disabled:opacity-40 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            <span className="text-xs font-mono text-[#6B7280]">
              Total: <strong className="text-[#1E1B4B]">{formatINR(product.currentPrice * qty)}</strong>
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={isOutOfStock || isBuying}
              onClick={handleAddToCart}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                added
                  ? 'bg-[#6D3FE0] text-white'
                  : 'bg-[#F3EEFF] hover:bg-[#E9DFFE] text-[#6D3FE0] border border-[#6D3FE0]/20'
              }`}
            >
              {added ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Added
                </>
              ) : (
                <>
                  <ShoppingCart className="h-3.5 w-3.5" />
                  Add Cart
                </>
              )}
            </button>

            <button
              type="button"
              disabled={isOutOfStock || isBuying}
              onClick={handleBuyNow}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#6D3FE0] to-[#5B2BD6] hover:brightness-95 px-2.5 py-2 text-xs font-bold text-white shadow-sm transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Zap className="h-3.5 w-3.5" />
              {isBuying ? 'Buying...' : 'Buy Now'}
            </button>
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
