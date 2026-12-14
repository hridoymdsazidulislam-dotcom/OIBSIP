import React, { createContext, useContext, useEffect, useState } from 'react';
import { CartCustomSelection, CartEntry, PizzaItem } from '../types';

interface CartContextValue {
  items: CartEntry[];
  isDrawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  addPresetPizza: (pizza: PizzaItem) => void;
  addCustomPizza: (selection: CartCustomSelection) => void;
  updateQuantity: (key: string, delta: number) => void;
  removeItem: (key: string) => void;
  clearCart: () => void;
  itemCount: number;
  subtotal: number;
  tax: number;
  deliveryFee: number;
  totalAmount: number;
  toApiOrderPayload: () => {
    type: 'preset' | 'custom';
    pizzaId?: string;
    quantity: number;
    customization?: {
      baseId: string;
      sauceId: string;
      cheeseId: string;
      vegetableIds: string[];
    };
  }[];
}

const CartContext = createContext<CartContextValue | null>(null);
const CART_STORAGE_KEY = 'pizza_nova_cart_v1';

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartEntry[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter(
            (entry: any) =>
              entry &&
              typeof entry.key === 'string' &&
              typeof entry.quantity === 'number' &&
              (entry.type === 'preset'
                ? Boolean(entry.pizzaId)
                : Boolean(
                    entry.customization?.base?.id &&
                      entry.customization?.sauce?.id &&
                      entry.customization?.cheese?.id
                  ))
          );
        }
      }
    } catch {
      // Ignore invalid storage
    }
    return [];
  });
  const [isDrawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore quota errors
    }
  }, [items]);

  const addPresetPizza = (pizza: PizzaItem) => {
    if (!pizza?.id || pizza.inStock === false) return;
    const key = `preset:${pizza.id}`;
    setItems((prev) => {
      const existing = prev.find((i) => i.key === key);
      if (existing) {
        return prev.map((i) =>
          i.key === key ? { ...i, quantity: Math.min(25, i.quantity + 1) } : i
        );
      }
      return [
        ...prev,
        {
          key,
          type: 'preset',
          pizzaId: pizza.id,
          name: pizza.name,
          subtitle: `${pizza.defaultIngredients?.baseName || ''} · ${pizza.defaultIngredients?.sauceName || ''}`,
          unitPrice: pizza.price,
          quantity: 1,
          image: pizza.image,
        },
      ];
    });
    setDrawerOpen(true);
  };

  const addCustomPizza = (selection: CartCustomSelection) => {
    if (!selection?.base?.id || !selection?.sauce?.id || !selection?.cheese?.id) return;
    const safeVeggies = Array.isArray(selection.vegetables)
      ? selection.vegetables.filter((v) => Boolean(v?.id))
      : [];
    const vegIds = safeVeggies.map((v) => v.id).sort();
    const key = `custom:${selection.base.id}:${selection.sauce.id}:${selection.cheese.id}:${vegIds.join(',')}`;
    const vegTotal = safeVeggies.reduce((sum, v) => sum + v.price, 0);
    const unitPrice =
      selection.base.price + selection.sauce.price + selection.cheese.price + vegTotal;

    const vegSummary =
      safeVeggies.length > 0
        ? safeVeggies.map((v) => v.name).join(', ')
        : 'No extra vegetables';

    setItems((prev) => {
      const existing = prev.find((i) => i.key === key);
      if (existing) {
        return prev.map((i) =>
          i.key === key ? { ...i, quantity: Math.min(25, i.quantity + 1) } : i
        );
      }
      return [
        ...prev,
        {
          key,
          type: 'custom',
          name: `Custom ${selection.base.name}`,
          subtitle: `${selection.sauce.name} · ${selection.cheese.name} · ${vegSummary}`,
          unitPrice,
          quantity: 1,
          customization: selection,
        },
      ];
    });
    setDrawerOpen(true);
  };

  const updateQuantity = (key: string, delta: number) => {
    setItems((prev) =>
      prev
        .map((item) =>
          item.key === key
            ? { ...item, quantity: Math.min(25, Math.max(0, item.quantity + delta)) }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const removeItem = (key: string) => {
    setItems((prev) => prev.filter((item) => item.key !== key));
  };

  const clearCart = () => setItems([]);

  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);
  const subtotal = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const tax = Math.round(subtotal * 0.05);
  const deliveryFee = items.length === 0 ? 0 : subtotal >= 599 ? 0 : 40;
  const totalAmount = subtotal + tax + deliveryFee;

  const toApiOrderPayload = () =>
    items
      .filter((item) =>
        item.type === 'preset'
          ? Boolean(item.pizzaId)
          : Boolean(
              item.customization?.base?.id &&
                item.customization?.sauce?.id &&
                item.customization?.cheese?.id
            )
      )
      .map((item) => {
        if (item.type === 'preset') {
          return {
            type: 'preset' as const,
            pizzaId: item.pizzaId,
            quantity: item.quantity,
          };
        }
        return {
          type: 'custom' as const,
          quantity: item.quantity,
          customization: {
            baseId: item.customization!.base.id,
            sauceId: item.customization!.sauce.id,
            cheeseId: item.customization!.cheese.id,
            vegetableIds: Array.isArray(item.customization?.vegetables)
              ? item.customization!.vegetables.filter((v) => Boolean(v?.id)).map((v) => v.id)
              : [],
          },
        };
      });

  return (
    <CartContext.Provider
      value={{
        items,
        isDrawerOpen,
        setDrawerOpen,
        addPresetPizza,
        addCustomPizza,
        updateQuantity,
        removeItem,
        clearCart,
        itemCount,
        subtotal,
        tax,
        deliveryFee,
        totalAmount,
        toApiOrderPayload,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
