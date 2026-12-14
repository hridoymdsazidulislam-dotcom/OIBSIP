import type { Response } from 'express';
import cron from 'node-cron';
import type { AuthenticatedRequest } from '../middleware/authMiddleware.ts';
import type { InventoryCategory } from '../models/Inventory.ts';
import { dataService } from '../services/dataService.ts';
import { emitInventoryUpdated } from '../services/socketService.ts';
import { runLowStockCheck, startStockCronJob } from '../services/stockCronService.ts';

import { isValidRecordId } from './adminManagementController.ts';

const VALID_CATEGORIES: InventoryCategory[] = ['base', 'sauce', 'cheese', 'vegetable'];

export async function listInventory(req: AuthenticatedRequest, res: Response): Promise<void> {
  const categoryParam = req.query.category;
  const category =
    typeof categoryParam === 'string' && VALID_CATEGORIES.includes(categoryParam as InventoryCategory)
      ? (categoryParam as InventoryCategory)
      : undefined;

  const items = await dataService.listInventory(category);
  res.json({ items });
}

export async function createInventoryItem(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const { name, category, description, price, stock, unit, threshold, isAvailable } = req.body ?? {};

  if (typeof name !== 'string' || name.trim().length < 2) {
    res.status(400).json({ error: 'Ingredient name must be at least 2 characters.' });
    return;
  }
  if (typeof category !== 'string' || !VALID_CATEGORIES.includes(category as InventoryCategory)) {
    res.status(400).json({ error: 'Category must be base, sauce, cheese, or vegetable.' });
    return;
  }
  const numPrice = Number(price);
  const numStock = Number(stock);
  const numThreshold = threshold !== undefined ? Number(threshold) : 20;

  if (!Number.isFinite(numPrice) || numPrice < 0) {
    res.status(400).json({ error: 'Price must be a valid non-negative number.' });
    return;
  }
  if (!Number.isFinite(numStock) || numStock < 0) {
    res.status(400).json({ error: 'Stock must be a valid non-negative number.' });
    return;
  }

  const item = await dataService.createInventoryItem({
    name: name.trim(),
    category: category as InventoryCategory,
    description: typeof description === 'string' ? description.trim() : '',
    price: Math.round(numPrice),
    stock: Math.round(numStock),
    unit: typeof unit === 'string' && unit.trim() ? unit.trim() : 'units',
    threshold: Number.isFinite(numThreshold) && numThreshold >= 0 ? Math.round(numThreshold) : 20,
    isAvailable: typeof isAvailable === 'boolean' ? isAvailable : true,
  });

  emitInventoryUpdated();
  res.status(201).json({ item });
}

export async function updateInventoryItem(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const id = String(req.params.id || '');
  if (!isValidRecordId(id)) {
    res.status(400).json({ error: 'Invalid inventory ID format.' });
    return;
  }
  const { name, category, description, price, stock, unit, threshold, isAvailable } = req.body ?? {};

  const updates: Record<string, unknown> = {};
  if (typeof name === 'string' && name.trim().length >= 2) updates.name = name.trim();
  if (typeof category === 'string' && VALID_CATEGORIES.includes(category as InventoryCategory)) {
    updates.category = category;
  }
  if (typeof description === 'string') updates.description = description.trim();
  if (price !== undefined) {
    const p = Number(price);
    if (!Number.isFinite(p) || p < 0) {
      res.status(400).json({ error: 'Price must be non-negative.' });
      return;
    }
    updates.price = Math.round(p);
  }
  if (stock !== undefined) {
    const s = Number(stock);
    if (!Number.isFinite(s) || s < 0) {
      res.status(400).json({ error: 'Stock must be non-negative.' });
      return;
    }
    updates.stock = Math.round(s);
  }
  if (typeof unit === 'string' && unit.trim()) updates.unit = unit.trim();
  if (threshold !== undefined) {
    const t = Number(threshold);
    if (Number.isFinite(t) && t >= 0) updates.threshold = Math.round(t);
  }
  if (typeof isAvailable === 'boolean') updates.isAvailable = isAvailable;

  const updated = await dataService.updateInventoryItem(id, updates);
  if (!updated) {
    res.status(404).json({ error: 'Inventory item not found.' });
    return;
  }

  emitInventoryUpdated();
  res.json({ item: updated });
}

export async function deleteInventoryItem(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const id = String(req.params.id || '');
  if (!isValidRecordId(id)) {
    res.status(400).json({ error: 'Invalid inventory ID format.' });
    return;
  }
  const deleted = await dataService.deleteInventoryItem(id);
  if (!deleted) {
    res.status(404).json({ error: 'Inventory item not found.' });
    return;
  }
  emitInventoryUpdated();
  res.json({ message: 'Inventory item removed.' });
}

export async function getAdminAnalytics(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const startDateParam =
    typeof req.query.startDate === 'string' && req.query.startDate.trim()
      ? req.query.startDate.trim()
      : null;
  const endDateParam =
    typeof req.query.endDate === 'string' && req.query.endDate.trim()
      ? req.query.endDate.trim()
      : null;

  if (startDateParam && Number.isNaN(new Date(startDateParam).getTime())) {
    res.status(400).json({ error: 'Invalid startDate format.' });
    return;
  }
  if (endDateParam && Number.isNaN(new Date(endDateParam).getTime())) {
    res.status(400).json({ error: 'Invalid endDate format.' });
    return;
  }

  const [orders, inventory, userCount, settings, pizzas, pizzaSalesAnalytics] = await Promise.all([
    dataService.listOrders(),
    dataService.listInventory(),
    dataService.countUsers(),
    dataService.getNotificationSettings(),
    dataService.listPizzas(),
    dataService.aggregatePizzaSales({
      startDate: startDateParam,
      endDate: endDateParam,
    }),
  ]);

  const paidOrders = orders.filter((o) => {
    const payStatus = (o.payment?.status || '').toLowerCase();
    const orderStatus = (o.status || '').toLowerCase();
    return (
      (payStatus === 'paid' || payStatus === 'completed' || payStatus === 'confirmed') &&
      orderStatus !== 'cancelled' &&
      orderStatus !== 'canceled' &&
      orderStatus !== 'failed'
    );
  });

  const totalRevenue = paidOrders.reduce((sum, o) => sum + o.totalAmount, 0);
  const totalOrders = orders.length;
  const activeOrders = orders.filter(
    (o) => !['Delivered', 'Cancelled', 'Failed'].includes(o.status)
  ).length;
  const deliveredOrders = orders.filter((o) => o.status === 'Delivered').length;
  const lowStockItems = inventory.filter((i) => i.stock < i.threshold);

  const statusBreakdown = [
    'Order Received',
    'In Kitchen',
    'Sent to Delivery',
    'Delivered',
    'Cancelled',
    'Failed',
  ].map((status) => ({
    status,
    count: orders.filter((o) => o.status === status).length,
  }));

  // Stock summary by category
  const categorySummary = VALID_CATEGORIES.map((category) => {
    const items = inventory.filter((i) => i.category === category);
    const totalStock = items.reduce((sum, i) => sum + i.stock, 0);
    const lowCount = items.filter((i) => i.stock < i.threshold).length;
    return {
      category: category.charAt(0).toUpperCase() + category.slice(1) + 's',
      totalStock,
      itemCount: items.length,
      lowCount,
    };
  });

  // Top-selling items across valid paid orders (preset + custom) for backward-compatible overview
  const paidItemSalesMap = new Map<string, { name: string; quantity: number; revenue: number }>();
  for (const order of paidOrders) {
    for (const item of Array.isArray(order.items) ? order.items : []) {
      const existing = paidItemSalesMap.get(item.name) || {
        name: item.name,
        quantity: 0,
        revenue: 0,
      };
      existing.quantity += item.quantity;
      existing.revenue += item.lineTotal;
      paidItemSalesMap.set(item.name, existing);
    }
  }
  const topPizzas = Array.from(paidItemSalesMap.values())
    .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue)
    .slice(0, 6);

  // Revenue over last 7 days from valid paid orders
  const dailyMap = new Map<string, { date: string; revenue: number; orders: number }>();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    dailyMap.set(key, { date: label, revenue: 0, orders: 0 });
  }
  for (const order of paidOrders) {
    const key = order.createdAt.slice(0, 10);
    const bucket = dailyMap.get(key);
    if (bucket) {
      bucket.revenue += order.totalAmount;
      bucket.orders += 1;
    }
  }

  res.json({
    metrics: {
      totalRevenue,
      totalOrders,
      activeOrders,
      deliveredOrders,
      lowStockCount: lowStockItems.length,
      customerCount: userCount,
      menuCount: pizzas.length,
      avgOrderValue: paidOrders.length > 0 ? Math.round(totalRevenue / paidOrders.length) : 0,
    },
    lowStockItems,
    statusBreakdown,
    categorySummary,
    revenueSeries: Array.from(dailyMap.values()),
    topPizzas,
    pizzaSalesAnalytics,
    recentOrders: orders.slice(0, 5),
    settings,
  });
}

export async function getNotificationSettings(
  _req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const [settings, emailLogs] = await Promise.all([
    dataService.getNotificationSettings(),
    dataService.listAdminEmailLogs(),
  ]);
  res.json({ settings, emailLogs });
}

export async function updateNotificationSettings(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const { adminEmail, lowStockAlertsEnabled, defaultThreshold, cronSchedule } = req.body ?? {};
  const updates: Record<string, unknown> = {};
  if (typeof adminEmail === 'string') {
    const cleanEmail = adminEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Please provide a valid admin notification email.' });
      return;
    }
    updates.adminEmail = cleanEmail;
  }
  if (typeof lowStockAlertsEnabled === 'boolean') {
    updates.lowStockAlertsEnabled = lowStockAlertsEnabled;
  }
  if (defaultThreshold !== undefined) {
    const t = Number(defaultThreshold);
    if (!Number.isFinite(t) || t < 1) {
      res.status(400).json({ error: 'Default threshold must be at least 1.' });
      return;
    }
    updates.defaultThreshold = Math.round(t);
  }
  if (typeof cronSchedule === 'string' && cronSchedule.trim()) {
    const expr = cronSchedule.trim();
    if (!cron.validate(expr)) {
      res.status(400).json({ error: 'Invalid cron schedule expression.' });
      return;
    }
    updates.cronSchedule = expr;
  }

  const settings = await dataService.upsertNotificationSettings(updates);
  if (updates.cronSchedule) {
    await startStockCronJob(settings.cronSchedule);
  }
  res.json({ settings });
}

export async function triggerLowStockCheckNow(
  _req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const result = await runLowStockCheck(true);
  const emailLogs = await dataService.listAdminEmailLogs();
  res.json({
    ...result,
    emailLogs,
  });
}
