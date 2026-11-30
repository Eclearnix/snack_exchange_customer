import { createContext, useCallback, useEffect, useMemo, useState } from 'react';

const CART_STORAGE_KEY = 'snack_exchange_cart';

const readInitialCart = () => {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const CartContext = createContext(null);

export function CartProvider({ children }) {
  const [items, setItems] = useState(readInitialCart);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors
    }
  }, [items]);

  const addToCart = useCallback((product, quantity = 1) => {
    const maxAvailable = product.stock?.availableStock ?? product.availableStock ?? 0;
    if (maxAvailable <= 0) {
      throw new Error(`${product.name} is currently out of stock.`);
    }

    const qtyToAdd = Math.max(1, Math.floor(Number(quantity) || 1));

    setItems((prev) => {
      const existing = prev.find((item) => item.productId === product._id);
      if (existing) {
        const nextQty = Math.min(maxAvailable, existing.quantity + qtyToAdd);
        return prev.map((item) =>
          item.productId === product._id
            ? {
                ...item,
                quantity: nextQty,
                unitPrice: product.currentPrice,
                availableStock: maxAvailable,
              }
            : item
        );
      }

      return [
        ...prev,
        {
          productId: product._id,
          name: product.name,
          image: product.image,
          category: product.category,
          unitPrice: product.currentPrice,
          availableStock: maxAvailable,
          quantity: Math.min(maxAvailable, qtyToAdd),
        },
      ];
    });
  }, []);

  const updateQuantity = useCallback((productId, nextQty) => {
    const qty = Math.floor(Number(nextQty) || 0);
    if (qty <= 0) {
      setItems((prev) => prev.filter((item) => item.productId !== productId));
      return;
    }

    setItems((prev) =>
      prev.map((item) => {
        if (item.productId !== productId) return item;
        const capped = item.availableStock > 0 ? Math.min(item.availableStock, qty) : qty;
        return { ...item, quantity: capped };
      })
    );
  }, []);

  const removeFromCart = useCallback((productId) => {
    setItems((prev) => prev.filter((item) => item.productId !== productId));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const syncWithLiveProducts = useCallback((liveProducts = []) => {
    if (!liveProducts.length) return;
    const map = new Map(liveProducts.map((p) => [p._id, p]));

    setItems((prev) =>
      prev.map((item) => {
        const live = map.get(item.productId);
        if (!live) return item;
        const maxAvailable = live.stock?.availableStock ?? item.availableStock;
        return {
          ...item,
          availableStock: maxAvailable,
          livePrice: live.currentPrice,
          quantity: maxAvailable > 0 ? Math.min(item.quantity, maxAvailable) : item.quantity,
        };
      })
    );
  }, []);

  const acceptUpdatedPrices = useCallback((liveProducts = []) => {
    const map = new Map(liveProducts.map((p) => [p._id, p]));
    setItems((prev) =>
      prev.map((item) => {
        const live = map.get(item.productId);
        if (!live) return item;
        return {
          ...item,
          unitPrice: live.currentPrice,
          livePrice: live.currentPrice,
          availableStock: live.stock?.availableStock ?? item.availableStock,
        };
      })
    );
  }, []);

  const totalItems = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity, 0),
    [items]
  );

  const totalAmount = useMemo(
    () =>
      Math.round(
        items.reduce((sum, item) => sum + (item.livePrice ?? item.unitPrice) * item.quantity, 0) *
          100
      ) / 100,
    [items]
  );

  const value = useMemo(
    () => ({
      items,
      totalItems,
      totalAmount,
      addToCart,
      updateQuantity,
      removeFromCart,
      clearCart,
      syncWithLiveProducts,
      acceptUpdatedPrices,
    }),
    [
      items,
      totalItems,
      totalAmount,
      addToCart,
      updateQuantity,
      removeFromCart,
      clearCart,
      syncWithLiveProducts,
      acceptUpdatedPrices,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
