import type { Request, Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/authMiddleware.ts';
import type { IOrderItem, OrderStatus } from '../models/Order.ts';
import { dataService, type InventoryRecord } from '../services/dataService.ts';
import {
  emitCatalogSalesUpdated,
  emitOrderStatusUpdated,
} from '../services/socketService.ts';
import { isValidRecordId } from './adminManagementController.ts';

export interface ClientCartItemInput {
  type: 'preset' | 'custom';
  pizzaId?: string;
  quantity: number;
  customization?: {
    baseId: string;
    sauceId: string;
    cheeseId: string;
    vegetableIds: string[];
  };
}

export interface ComputedOrderQuote {
  items: IOrderItem[];
  stockDecrements: { id: string; quantity: number; name: string }[];
  subtotal: number;
  tax: number;
  deliveryFee: number;
  totalAmount: number;
}

export async function calculateServerOrderQuote(
  rawItems: unknown
): Promise<{ quote?: ComputedOrderQuote; error?: string }> {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { error: 'Your cart is empty.' };
  }

  const [pizzas, inventory] = await Promise.all([
    dataService.listPizzas(),
    dataService.listInventory(),
  ]);

  const pizzaMap = new Map(pizzas.map((p) => [p.id, p]));
  const invById = new Map(inventory.map((i) => [i.id, i]));
  const invByName = new Map(inventory.map((i) => [i.name.toLowerCase(), i]));

  const requiredStock = new Map<string, { item: InventoryRecord; qty: number }>();
  const addStockNeed = (item: InventoryRecord, qty: number) => {
    const existing = requiredStock.get(item.id);
    if (existing) {
      existing.qty += qty;
    } else {
      requiredStock.set(item.id, { item, qty });
    }
  };

  const resolvedItems: IOrderItem[] = [];
  let subtotal = 0;

  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') {
      return { error: 'Invalid cart item payload.' };
    }
    const item = raw as ClientCartItemInput;
    const qty = Number(item.quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > 25) {
      return { error: 'Item quantity must be between 1 and 25.' };
    }

    if (item.type === 'preset') {
      if (typeof item.pizzaId !== 'string') {
        return { error: 'Missing pizzaId for preset pizza.' };
      }
      const pizza = pizzaMap.get(item.pizzaId);
      if (!pizza || !pizza.isAvailable) {
        return { error: 'Selected pizza is unavailable.' };
      }

      // Link preset ingredients to live stock
      const defaults = pizza.defaultIngredients;
      const base = defaults?.baseName
        ? invByName.get(defaults.baseName.toLowerCase())
        : undefined;
      const sauce = defaults?.sauceName
        ? invByName.get(defaults.sauceName.toLowerCase())
        : undefined;
      const cheese = defaults?.cheeseName
        ? invByName.get(defaults.cheeseName.toLowerCase())
        : undefined;
      if (base) addStockNeed(base, qty);
      if (sauce) addStockNeed(sauce, qty);
      if (cheese) addStockNeed(cheese, qty);
      for (const vName of Array.isArray(defaults?.vegetableNames)
        ? defaults.vegetableNames
        : []) {
        const veg = invByName.get(vName.toLowerCase());
        if (veg) addStockNeed(veg, qty);
      }

      const lineTotal = pizza.price * qty;
      subtotal += lineTotal;
      resolvedItems.push({
        type: 'preset',
        pizzaId: pizza.id,
        name: pizza.name,
        quantity: qty,
        unitPrice: pizza.price,
        lineTotal,
      });
    } else if (item.type === 'custom') {
      const cust = item.customization;
      if (!cust || typeof cust !== 'object') {
        return { error: 'Custom pizza ingredients are required.' };
      }
      const base = typeof cust.baseId === 'string' ? invById.get(cust.baseId) : undefined;
      const sauce = typeof cust.sauceId === 'string' ? invById.get(cust.sauceId) : undefined;
      const cheese = typeof cust.cheeseId === 'string' ? invById.get(cust.cheeseId) : undefined;

      if (!base || base.category !== 'base') {
        return { error: 'Please select a valid pizza base.' };
      }
      if (!sauce || sauce.category !== 'sauce') {
        return { error: 'Please select a valid pizza sauce.' };
      }
      if (!cheese || cheese.category !== 'cheese') {
        return { error: 'Please select a valid cheese.' };
      }

      const vegIds = Array.isArray(cust.vegetableIds)
        ? Array.from(new Set(cust.vegetableIds.filter((v): v is string => typeof v === 'string')))
        : [];
      const vegItems: InventoryRecord[] = [];
      for (const vid of vegIds) {
        const vItem = invById.get(vid);
        if (!vItem || vItem.category !== 'vegetable') {
          return { error: 'Invalid vegetable selection.' };
        }
        vegItems.push(vItem);
      }

      addStockNeed(base, qty);
      addStockNeed(sauce, qty);
      addStockNeed(cheese, qty);
      for (const v of vegItems) {
        addStockNeed(v, qty);
      }

      const vegPrice = vegItems.reduce((sum, v) => sum + v.price, 0);
      const unitPrice = base.price + sauce.price + cheese.price + vegPrice;
      const lineTotal = unitPrice * qty;
      subtotal += lineTotal;

      resolvedItems.push({
        type: 'custom',
        name: `Custom ${base.name}`,
        quantity: qty,
        unitPrice,
        lineTotal,
        customization: {
          baseId: base.id,
          baseName: base.name,
          sauceId: sauce.id,
          sauceName: sauce.name,
          cheeseId: cheese.id,
          cheeseName: cheese.name,
          vegetableIds: vegItems.map((v) => v.id),
          vegetableNames: vegItems.map((v) => v.name),
        },
      });
    } else {
      return { error: 'Unsupported item type.' };
    }
  }

  // Validate stock across total aggregated requirements
  const stockDecrements: { id: string; quantity: number; name: string }[] = [];
  for (const [id, entry] of requiredStock.entries()) {
    if (!entry.item.isAvailable || entry.item.stock < entry.qty) {
      return {
        error: `Insufficient stock for "${entry.item.name}" (requested ${entry.qty}, available ${entry.item.stock}).`,
      };
    }
    stockDecrements.push({ id, quantity: entry.qty, name: entry.item.name });
  }

  const tax = Math.round(subtotal * 0.05);
  const deliveryFee = subtotal >= 599 ? 0 : 40;
  const totalAmount = subtotal + tax + deliveryFee;

  return {
    quote: {
      items: resolvedItems,
      stockDecrements,
      subtotal,
      tax,
      deliveryFee,
      totalAmount,
    },
  };
}

export async function previewQuote(req: Request, res: Response): Promise<void> {
  const { items } = req.body ?? {};
  const result = await calculateServerOrderQuote(items);
  if (result.error || !result.quote) {
    res.status(400).json({ error: result.error || 'Could not calculate order quote.' });
    return;
  }
  res.json({
    subtotal: result.quote.subtotal,
    tax: result.quote.tax,
    deliveryFee: result.quote.deliveryFee,
    totalAmount: result.quote.totalAmount,
    items: result.quote.items,
  });
}

export async function getMyOrders(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.auth) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const orders = await dataService.listOrders(req.auth.id);
  res.json({ orders });
}

export async function getOrderById(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.auth) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const orderId = String(req.params.id || '');
  if (!isValidRecordId(orderId)) {
    res.status(400).json({ error: 'Invalid order ID format' });
    return;
  }
  const order = await dataService.findOrderById(orderId);
  if (!order) {
    res.status(404).json({ error: 'Order not found' });
    return;
  }
  if (req.auth.role !== 'admin' && order.userId !== req.auth.id) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }
  res.json({ order });
}

export async function getAllOrders(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const orders = await dataService.listOrders();
  res.json({ orders });
}

const ALLOWED_STATUSES: OrderStatus[] = [
  'Order Received',
  'In Kitchen',
  'Sent to Delivery',
  'Delivered',
  'Cancelled',
];

export async function updateOrderStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
  const orderId = String(req.params.id || '');
  if (!isValidRecordId(orderId)) {
    res.status(400).json({ error: 'Invalid order ID format' });
    return;
  }
  const { status, note } = req.body ?? {};

  if (typeof status !== 'string' || !ALLOWED_STATUSES.includes(status as OrderStatus)) {
    res.status(400).json({
      error: `Invalid order status. Allowed values: ${ALLOWED_STATUSES.join(', ')}`,
    });
    return;
  }

  const updated = await dataService.updateOrderStatus(
    orderId,
    status as OrderStatus,
    typeof note === 'string' && note.trim() ? note.trim() : undefined
  );

  if (!updated) {
    res.status(404).json({ error: 'Order not found' });
    return;
  }

  emitOrderStatusUpdated(updated);
  if (status === 'Cancelled') {
    emitCatalogSalesUpdated();
  }
  res.json({ order: updated });
}
