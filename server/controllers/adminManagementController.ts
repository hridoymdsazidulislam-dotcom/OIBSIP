import crypto from 'crypto';
import type { Response } from 'express';
import type { AuthenticatedRequest } from '../middleware/authMiddleware.ts';
import { dataService, isValidPaidOrderStatus, type PizzaRecord } from '../services/dataService.ts';
import { emitInventoryUpdated } from '../services/socketService.ts';

const VALID_PIZZA_CATEGORIES: PizzaRecord['category'][] = [
  'Classic',
  'Signature',
  'Gourmet',
  'Spicy',
];

export function isValidRecordId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{8,64}$/.test(id);
}

function sanitizeImageUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//')) return null;
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
    return null;
  } catch {
    return null;
  }
}

function slugifyName(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${base || 'pizza'}-${crypto.randomBytes(3).toString('hex')}`;
}

export async function listCustomers(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const [users, orders] = await Promise.all([
    dataService.listUsers(),
    dataService.listOrders(),
  ]);

  const orderStats = new Map<
    string,
    { orderCount: number; totalSpent: number; lastOrderAt: string | null }
  >();

  for (const order of orders) {
    const prev = orderStats.get(order.userId) || {
      orderCount: 0,
      totalSpent: 0,
      lastOrderAt: null,
    };
    prev.orderCount += 1;
    if (isValidPaidOrderStatus(order.status, order.payment?.status)) {
      prev.totalSpent += order.totalAmount;
    }
    if (!prev.lastOrderAt || new Date(order.createdAt) > new Date(prev.lastOrderAt)) {
      prev.lastOrderAt = order.createdAt;
    }
    orderStats.set(order.userId, prev);
  }

  const customers = users.map((u) => {
    const stats = orderStats.get(u.id) || {
      orderCount: 0,
      totalSpent: 0,
      lastOrderAt: null,
    };
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      phone: u.phone || '',
      deliveryAddress: u.deliveryAddress || u.address || '',
      isVerified: Boolean(u.isVerified),
      role: 'customer' as const,
      orderCount: stats.orderCount,
      totalSpent: stats.totalSpent,
      lastOrderAt: stats.lastOrderAt,
      createdAt: u.createdAt,
    };
  });

  res.json({ customers });
}

export async function listAdminPizzas(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const pizzas = await dataService.listPizzas();
  res.json({ pizzas });
}

export async function createAdminPizza(req: AuthenticatedRequest, res: Response): Promise<void> {
  const {
    name,
    category,
    description,
    price,
    image,
    prepTimeMinutes,
    isPopular,
    isAvailable,
    defaultIngredients,
  } = req.body ?? {};

  if (typeof name !== 'string' || name.trim().length < 2) {
    res.status(400).json({ error: 'Pizza name must be at least 2 characters.' });
    return;
  }
  if (typeof category !== 'string' || !VALID_PIZZA_CATEGORIES.includes(category as PizzaRecord['category'])) {
    res.status(400).json({ error: 'Category must be Classic, Signature, Gourmet, or Spicy.' });
    return;
  }
  if (typeof description !== 'string' || description.trim().length < 5) {
    res.status(400).json({ error: 'Description must be at least 5 characters.' });
    return;
  }

  const numPrice = Number(price);
  if (!Number.isFinite(numPrice) || numPrice < 1) {
    res.status(400).json({ error: 'Price must be a valid positive number.' });
    return;
  }

  const numPrep = prepTimeMinutes !== undefined ? Number(prepTimeMinutes) : 20;
  if (!Number.isFinite(numPrep) || numPrep < 5 || numPrep > 120) {
    res.status(400).json({ error: 'Prep time must be between 5 and 120 minutes.' });
    return;
  }

  const cleanImage =
    sanitizeImageUrl(image) || '/src/assets/images/pizza_margherita_1796892872909.jpg';
  if (typeof image === 'string' && image.trim() && !sanitizeImageUrl(image)) {
    res.status(400).json({ error: 'Image must be a valid http(s) URL or relative asset path.' });
    return;
  }

  const ing = defaultIngredients && typeof defaultIngredients === 'object' ? defaultIngredients : {};
  const baseName =
    typeof ing.baseName === 'string' && ing.baseName.trim()
      ? ing.baseName.trim()
      : 'Classic Hand-Tossed';
  const sauceName =
    typeof ing.sauceName === 'string' && ing.sauceName.trim()
      ? ing.sauceName.trim()
      : 'San Marzano Marinara';
  const cheeseName =
    typeof ing.cheeseName === 'string' && ing.cheeseName.trim()
      ? ing.cheeseName.trim()
      : 'Fresh Buffalo Mozzarella';
  const vegetableNames = Array.isArray(ing.vegetableNames)
    ? ing.vegetableNames.filter((v: unknown): v is string => typeof v === 'string' && v.trim().length > 0).map((v: string) => v.trim())
    : [];

  const pizza = await dataService.createPizza({
    name: name.trim(),
    slug: slugifyName(name),
    category: category as PizzaRecord['category'],
    description: description.trim(),
    price: Math.round(numPrice),
    image: cleanImage,
    prepTimeMinutes: Math.round(numPrep),
    isPopular: Boolean(isPopular),
    isAvailable: typeof isAvailable === 'boolean' ? isAvailable : true,
    defaultIngredients: {
      baseName,
      sauceName,
      cheeseName,
      vegetableNames,
    },
  });

  emitInventoryUpdated();
  res.status(201).json({ pizza });
}

export async function updateAdminPizza(req: AuthenticatedRequest, res: Response): Promise<void> {
  const id = String(req.params.id || '');
  if (!isValidRecordId(id)) {
    res.status(400).json({ error: 'Invalid pizza ID format.' });
    return;
  }

  const existing = await dataService.findPizzaById(id);
  if (!existing) {
    res.status(404).json({ error: 'Pizza not found.' });
    return;
  }

  const {
    name,
    category,
    description,
    price,
    image,
    prepTimeMinutes,
    isPopular,
    isAvailable,
    defaultIngredients,
  } = req.body ?? {};

  const updates: Partial<PizzaRecord> = {};

  if (typeof name === 'string' && name.trim().length >= 2) {
    updates.name = name.trim();
  }
  if (typeof category === 'string') {
    if (!VALID_PIZZA_CATEGORIES.includes(category as PizzaRecord['category'])) {
      res.status(400).json({ error: 'Category must be Classic, Signature, Gourmet, or Spicy.' });
      return;
    }
    updates.category = category as PizzaRecord['category'];
  }
  if (typeof description === 'string' && description.trim().length >= 5) {
    updates.description = description.trim();
  }
  if (price !== undefined) {
    const numPrice = Number(price);
    if (!Number.isFinite(numPrice) || numPrice < 1) {
      res.status(400).json({ error: 'Price must be a valid positive number.' });
      return;
    }
    updates.price = Math.round(numPrice);
  }
  if (prepTimeMinutes !== undefined) {
    const numPrep = Number(prepTimeMinutes);
    if (!Number.isFinite(numPrep) || numPrep < 5 || numPrep > 120) {
      res.status(400).json({ error: 'Prep time must be between 5 and 120 minutes.' });
      return;
    }
    updates.prepTimeMinutes = Math.round(numPrep);
  }
  if (typeof image === 'string' && image.trim()) {
    const cleanImage = sanitizeImageUrl(image);
    if (!cleanImage) {
      res.status(400).json({ error: 'Image must be a valid http(s) URL or relative asset path.' });
      return;
    }
    updates.image = cleanImage;
  }
  if (typeof isPopular === 'boolean') updates.isPopular = isPopular;
  if (typeof isAvailable === 'boolean') updates.isAvailable = isAvailable;
  if (defaultIngredients && typeof defaultIngredients === 'object') {
    updates.defaultIngredients = {
      baseName:
        typeof defaultIngredients.baseName === 'string' && defaultIngredients.baseName.trim()
          ? defaultIngredients.baseName.trim()
          : existing.defaultIngredients.baseName,
      sauceName:
        typeof defaultIngredients.sauceName === 'string' && defaultIngredients.sauceName.trim()
          ? defaultIngredients.sauceName.trim()
          : existing.defaultIngredients.sauceName,
      cheeseName:
        typeof defaultIngredients.cheeseName === 'string' && defaultIngredients.cheeseName.trim()
          ? defaultIngredients.cheeseName.trim()
          : existing.defaultIngredients.cheeseName,
      vegetableNames: Array.isArray(defaultIngredients.vegetableNames)
        ? defaultIngredients.vegetableNames
            .filter((v: unknown): v is string => typeof v === 'string' && v.trim().length > 0)
            .map((v: string) => v.trim())
        : existing.defaultIngredients.vegetableNames,
    };
  }

  const updated = await dataService.updatePizza(id, updates);
  if (!updated) {
    res.status(404).json({ error: 'Pizza not found.' });
    return;
  }

  emitInventoryUpdated();
  res.json({ pizza: updated });
}

export async function deleteAdminPizza(req: AuthenticatedRequest, res: Response): Promise<void> {
  const id = String(req.params.id || '');
  if (!isValidRecordId(id)) {
    res.status(400).json({ error: 'Invalid pizza ID format.' });
    return;
  }
  const deleted = await dataService.deletePizza(id);
  if (!deleted) {
    res.status(404).json({ error: 'Pizza not found.' });
    return;
  }
  emitInventoryUpdated();
  res.json({ message: 'Pizza removed from menu.' });
}

export async function listPayments(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const orders = await dataService.listOrders();
  const payments = orders.map((order) => ({
    orderId: order.id,
    orderNumber: order.orderNumber,
    customerName: order.customerName,
    customerEmail: order.customerEmail,
    amount: order.totalAmount,
    subtotal: order.subtotal,
    tax: order.tax,
    deliveryFee: order.deliveryFee,
    method: order.payment?.method || 'razorpay_test',
    razorpayOrderId: order.payment?.razorpayOrderId || '',
    razorpayPaymentId: order.payment?.razorpayPaymentId || '',
    status: order.payment?.status || 'pending',
    verifiedAt: order.payment?.verifiedAt || null,
    orderStatus: order.status,
    createdAt: order.createdAt,
  }));

  const validPaidPayments = payments.filter((p) =>
    isValidPaidOrderStatus(p.orderStatus, p.status)
  );
  const summary = {
    totalRevenue: validPaidPayments.reduce((sum, p) => sum + p.amount, 0),
    totalTaxCollected: validPaidPayments.reduce((sum, p) => sum + p.tax, 0),
    totalTransactions: payments.length,
    paidCount: validPaidPayments.length,
    pendingCount: payments.filter((p) => p.status === 'pending').length,
    failedCount: payments.filter((p) => p.status === 'failed').length,
  };

  res.json({ payments, summary });
}

export async function listEmailLogs(req: AuthenticatedRequest, res: Response): Promise<void> {
  const typeParam = typeof req.query.type === 'string' ? req.query.type.trim() : 'all';
  const logs = await dataService.listAdminEmailLogs(true);
  const filtered =
    typeParam !== 'all' ? logs.filter((entry) => entry.type === typeParam) : logs;
  res.json({ emailLogs: filtered });
}
