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
import { formatINR } from '../../utils/currency';

const DEMAND_BADGE = {
  HIGH: 'bg-market-green/10 text-market-green border-market-green/30',
  NORMAL: 'bg-market-blue/10 text-market-blue border-market-blue/30',
  LOW: 'bg-market-red/10 text-market-red border-market-red/30',
};

export default function ProductCard({ product, onBuyNow, buyingProductId = '' }) {
  const { addToCart } = useCart();
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);

  const span = Math.max(product.maxPrice - product.minPrice, 1);
  const progress = Math.min(
    100,
    Math.max(0, ((product.currentPrice - product.minPrice) / span) * 100)
  );
  const ticker = product.name.slice(0, 4).toUpperCase();
  const availableStock = product.stock?.availableStock ?? 0;
  const isOutOfStock = availableStock === 0;
  const isLowStock = product.stock?.isLowStock;
  const isBuying = buyingProductId === product._id;

  const delta = product.pricing?.delta ?? 0;
  const direction = product.pricing?.direction || 'neutral';
  const demandState = product.pricing?.demandState || 'NORMAL';

  const handleAddToCart = () => {
    if (isOutOfStock) return;
    addToCart(product, qty);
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
    <div className="bg-market-card border border-slate-800 hover:border-market-blue/50 rounded-xl p-5 transition-all flex flex-col justify-between shadow-lg">
      <div>
        {/* Card Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <ProductImage src={product.image} alt={product.name} className="h-14 w-14" />
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-market-text">{product.name}</h3>
                <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-market-muted">
                  {ticker}
                </span>
              </div>
              <p className="text-xs text-market-muted mt-0.5">{product.category}</p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border ${
              isOutOfStock
                ? 'bg-market-red/10 text-market-red border-market-red/30'
                : isLowStock
                  ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                  : 'bg-market-green/10 text-market-green border-market-green/25'
            }`}
          >
            {isOutOfStock ? 'Out of Stock' : isLowStock ? `Low (${availableStock})` : `${availableStock} In Stock`}
          </span>
        </div>

        {/* Description */}
        <p className="text-xs text-market-muted mt-4 line-clamp-2 leading-relaxed">
          {product.description}
        </p>

        {/* Live Market Price Block */}
        <div className="mt-4 rounded-lg bg-market-bg/85 border border-slate-800 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded border ${
                DEMAND_BADGE[demandState] || DEMAND_BADGE.NORMAL
              }`}
            >
              {demandState} DEMAND
            </span>

            {direction === 'up' ? (
              <span className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-market-green">
                <TrendingUp className="h-3.5 w-3.5" />
                +{formatINR(delta)}
              </span>
            ) : direction === 'down' ? (
              <span className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-market-red">
                <TrendingDown className="h-3.5 w-3.5" />
                {formatINR(delta)}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs font-mono text-market-muted">
                <Minus className="h-3.5 w-3.5" />
                ₹0
              </span>
            )}
          </div>

          <p className="text-2xl font-bold font-mono text-market-text mt-2">
            {formatINR(product.currentPrice)}
          </p>

          {/* Price Band Bar */}
          <div className="mt-3">
            <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  direction === 'up'
                    ? 'bg-market-green'
                    : direction === 'down'
                      ? 'bg-market-red'
                      : 'bg-market-blue'
                }`}
                style={{ width: `${progress}%` }}
              />
            </div>
            <div className="flex justify-between text-[11px] font-mono text-market-muted mt-1.5">
              <span>Min {formatINR(product.minPrice)}</span>
              <span>Max {formatINR(product.maxPrice)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Quantity + Buy Now / Cart Actions */}
      <div className="mt-4 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center rounded-lg bg-market-bg border border-slate-700">
            <button
              type="button"
              disabled={isOutOfStock || qty <= 1}
              onClick={() => setQty((q) => Math.max(1, q - 1))}
              className="p-2 text-market-muted hover:text-market-text disabled:opacity-40 cursor-pointer"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="px-2.5 text-xs font-mono font-semibold text-market-text">
              {qty}
            </span>
            <button
              type="button"
              disabled={isOutOfStock || qty >= availableStock}
              onClick={() => setQty((q) => Math.min(availableStock, q + 1))}
              className="p-2 text-market-muted hover:text-market-text disabled:opacity-40 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          <span className="text-xs font-mono text-market-muted">
            Total: <strong className="text-market-text">{formatINR(product.currentPrice * qty)}</strong>
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={isOutOfStock || isBuying}
            onClick={handleAddToCart}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
              added
                ? 'bg-market-blue text-white'
                : 'bg-slate-800 hover:bg-slate-700 border border-slate-700 text-market-text'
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
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-market-green hover:bg-green-500 px-2.5 py-2 text-xs font-bold text-slate-950 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Zap className="h-3.5 w-3.5" />
            {isBuying ? 'Buying...' : 'Buy Now'}
          </button>
        </div>

        <Link
          to={`/customer/products/${product._id}`}
          className="inline-flex items-center justify-center gap-1.5 w-full rounded-lg bg-market-bg/80 hover:bg-slate-800 text-market-muted hover:text-market-text border border-slate-800 px-3 py-1.5 text-[11px] font-medium transition-colors"
        >
          View Price Chart &amp; Details
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}
