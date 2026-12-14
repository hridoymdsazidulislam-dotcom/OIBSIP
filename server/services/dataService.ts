import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { getDbMode } from '../config/db.ts';
import { AdminModel } from '../models/Admin.ts';
import { EmailLogModel } from '../models/EmailLog.ts';
import { type InventoryCategory, InventoryModel } from '../models/Inventory.ts';
import { NotificationSettingsModel } from '../models/NotificationSettings.ts';
import { type IOrderItem, OrderModel, type OrderStatus } from '../models/Order.ts';
import { PizzaModel } from '../models/Pizza.ts';
import { UserModel } from '../models/User.ts';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  phone: string;
  address: string;
  deliveryAddress: string;
  isVerified: boolean;
  verificationToken: string | null;
  verificationExpires: string | null;
  resetPasswordToken: string | null;
  resetPasswordExpires: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: 'admin';
  createdAt: string;
  updatedAt: string;
}

export interface InventoryRecord {
  id: string;
  name: string;
  category: InventoryCategory;
  description: string;
  price: number;
  stock: number;
  unit: string;
  threshold: number;
  isAvailable: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PizzaRecord {
  id: string;
  name: string;
  slug: string;
  category: 'Classic' | 'Signature' | 'Gourmet' | 'Spicy';
  description: string;
  price: number;
  image: string;
  prepTimeMinutes: number;
  isPopular: boolean;
  isAvailable: boolean;
  defaultIngredients: {
    baseName: string;
    sauceName: string;
    cheeseName: string;
    vegetableNames: string[];
  };
  createdAt: string;
  updatedAt: string;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryAddress: string;
  notes?: string;
  items: IOrderItem[];
  subtotal: number;
  tax: number;
  deliveryFee: number;
  totalAmount: number;
  status: OrderStatus;
  statusHistory: {
    status: OrderStatus;
    timestamp: string;
    note: string;
  }[];
  payment: {
    method: 'razorpay_test';
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
    status: 'paid' | 'completed' | 'confirmed' | 'pending' | 'failed';
    verifiedAt: string | null;
  };
  createdAt: string;
  updatedAt: string;
}

export interface PizzaSalesRankingItem {
  rank: number;
  pizzaId: string;
  pizzaName: string;
  category: string;
  unitPrice: number;
  totalSold: number;
  totalRevenue: number;
  orderCount: number;
  image?: string;
}

export interface PizzaSalesAnalyticsSummary {
  dateRange: {
    startDate: string | null;
    endDate: string | null;
  };
  bestSellingPizza: PizzaSalesRankingItem | null;
  totalUnitsSold: number;
  totalPizzaRevenue: number;
  paidOrdersCount: number;
  rankings: PizzaSalesRankingItem[];
}

export function isValidPaidOrderStatus(orderStatus?: string, paymentStatus?: string): boolean {
  const normalizedPay = (paymentStatus || '').trim().toLowerCase();
  const normalizedOrder = (orderStatus || '').trim().toLowerCase();
  const isPaid =
    normalizedPay === 'paid' || normalizedPay === 'completed' || normalizedPay === 'confirmed';
  const isCancelledOrFailed =
    normalizedOrder === 'cancelled' ||
    normalizedOrder === 'canceled' ||
    normalizedOrder === 'failed';
  return isPaid && !isCancelledOrFailed;
}

export interface NotificationSettingsRecord {
  id: string;
  adminEmail: string;
  lowStockAlertsEnabled: boolean;
  defaultThreshold: number;
  cronSchedule: string;
  lastCheckedAt: string | null;
  lastAlertSentAt: string | null;
}

export interface EmailLogRecord {
  id: string;
  to: string;
  subject: string;
  type: 'verification' | 'reset' | 'low-stock' | 'order';
  summary: string;
  sentVia: 'smtp' | 'failed' | 'preview-outbox';
  createdAt: string;
}

interface LocalStore {
  users: UserRecord[];
  admins: AdminRecord[];
  inventory: InventoryRecord[];
  pizzas: PizzaRecord[];
  orders: OrderRecord[];
  notificationSettings: NotificationSettingsRecord[];
  emailLogs: EmailLogRecord[];
}

const STORE_PATH = path.resolve(process.cwd(), 'server', 'data', 'store.json');

function createEmptyStore(): LocalStore {
  return {
    users: [],
    admins: [],
    inventory: [],
    pizzas: [],
    orders: [],
    notificationSettings: [],
    emailLogs: [],
  };
}

function readLocalStore(): LocalStore {
  try {
    if (!fs.existsSync(STORE_PATH)) {
      return createEmptyStore();
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<LocalStore>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      admins: Array.isArray(parsed.admins) ? parsed.admins : [],
      inventory: Array.isArray(parsed.inventory) ? parsed.inventory : [],
      pizzas: Array.isArray(parsed.pizzas) ? parsed.pizzas : [],
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      notificationSettings: Array.isArray(parsed.notificationSettings)
        ? parsed.notificationSettings
        : [],
      emailLogs: Array.isArray(parsed.emailLogs) ? parsed.emailLogs : [],
    };
  } catch {
    return createEmptyStore();
  }
}

function writeLocalStore(store: LocalStore): void {
  const dir = path.dirname(STORE_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

function genId(): string {
  return crypto.randomBytes(12).toString('hex');
}

function convertDatesDeep(value: unknown): unknown {
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (Array.isArray(value)) {
    return value.map((item) => convertDatesDeep(item));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k === '_id' || k === '__v') continue;
      out[k] = convertDatesDeep(v);
    }
    return out;
  }
  return value;
}

function serializeDoc<T>(doc: any): T {
  const raw = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  if (raw._id && !raw.id) {
    raw.id = String(raw._id);
  }
  return convertDatesDeep(raw) as T;
}

function normalizeUserRecord(user: UserRecord): UserRecord {
  const resolvedAddress = (user.deliveryAddress || user.address || '').trim();
  return {
    ...user,
    address: resolvedAddress,
    deliveryAddress: resolvedAddress,
  };
}

export const dataService = {
  // ---------- USERS ----------
  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const clean = email.toLowerCase().trim();
    if (getDbMode() === 'mongodb') {
      const doc = await UserModel.findOne({ email: clean });
      return doc ? normalizeUserRecord(serializeDoc<UserRecord>(doc)) : null;
    }
    const store = readLocalStore();
    const found = store.users.find((u) => u.email === clean);
    return found ? normalizeUserRecord(found) : null;
  },

  async findUserById(id: string): Promise<UserRecord | null> {
    if (getDbMode() === 'mongodb') {
      const doc = await UserModel.findById(id).catch(() => null);
      return doc ? normalizeUserRecord(serializeDoc<UserRecord>(doc)) : null;
    }
    const store = readLocalStore();
    const found = store.users.find((u) => u.id === id);
    return found ? normalizeUserRecord(found) : null;
  },

  async findUserByVerificationToken(token: string): Promise<UserRecord | null> {
    if (getDbMode() === 'mongodb') {
      const doc = await UserModel.findOne({ verificationToken: token });
      return doc ? normalizeUserRecord(serializeDoc<UserRecord>(doc)) : null;
    }
    const store = readLocalStore();
    const found = store.users.find((u) => u.verificationToken === token);
    return found ? normalizeUserRecord(found) : null;
  },

  async findUserByResetToken(token: string): Promise<UserRecord | null> {
    if (getDbMode() === 'mongodb') {
      const doc = await UserModel.findOne({ resetPasswordToken: token });
      return doc ? normalizeUserRecord(serializeDoc<UserRecord>(doc)) : null;
    }
    const store = readLocalStore();
    const found = store.users.find((u) => u.resetPasswordToken === token);
    return found ? normalizeUserRecord(found) : null;
  },

  async createUser(input: Omit<UserRecord, 'id' | 'createdAt' | 'updatedAt'>): Promise<UserRecord> {
    const resolvedAddress = (input.deliveryAddress || input.address || '').trim();
    const normalizedInput = {
      ...input,
      address: resolvedAddress,
      deliveryAddress: resolvedAddress,
    };
    if (getDbMode() === 'mongodb') {
      const doc = await UserModel.create({
        ...normalizedInput,
        verificationExpires: normalizedInput.verificationExpires
          ? new Date(normalizedInput.verificationExpires)
          : null,
        resetPasswordExpires: normalizedInput.resetPasswordExpires
          ? new Date(normalizedInput.resetPasswordExpires)
          : null,
      });
      return normalizeUserRecord(serializeDoc<UserRecord>(doc));
    }
    const store = readLocalStore();
    const now = new Date().toISOString();
    const record: UserRecord = {
      ...normalizedInput,
      id: genId(),
      createdAt: now,
      updatedAt: now,
    };
    store.users.push(record);
    writeLocalStore(store);
    return normalizeUserRecord(record);
  },

  async updateUser(id: string, updates: Partial<UserRecord>): Promise<UserRecord | null> {
    const sanitizedUpdates: Partial<UserRecord> = { ...updates };
    const rawDelivery =
      typeof sanitizedUpdates.deliveryAddress === 'string'
        ? sanitizedUpdates.deliveryAddress.trim()
        : '';
    const rawAddress =
      typeof sanitizedUpdates.address === 'string' ? sanitizedUpdates.address.trim() : '';
    const candidateAddress = rawDelivery || rawAddress || undefined;

    // Never overwrite an existing saved address with an empty value
    delete sanitizedUpdates.deliveryAddress;
    delete sanitizedUpdates.address;
    if (candidateAddress && candidateAddress.length > 0) {
      sanitizedUpdates.deliveryAddress = candidateAddress;
      sanitizedUpdates.address = candidateAddress;
    }

    if (typeof sanitizedUpdates.phone === 'string' && !sanitizedUpdates.phone.trim()) {
      delete sanitizedUpdates.phone;
    }

    if (getDbMode() === 'mongodb') {
      const doc = await UserModel.findByIdAndUpdate(
        id,
        { $set: sanitizedUpdates },
        { new: true }
      ).catch(() => null);
      return doc ? normalizeUserRecord(serializeDoc<UserRecord>(doc)) : null;
    }
    const store = readLocalStore();
    const idx = store.users.findIndex((u) => u.id === id);
    if (idx === -1) return null;
    store.users[idx] = {
      ...store.users[idx],
      ...sanitizedUpdates,
      updatedAt: new Date().toISOString(),
    };
    writeLocalStore(store);
    return normalizeUserRecord(store.users[idx]);
  },

  async deleteUser(id: string): Promise<boolean> {
    if (getDbMode() === 'mongodb') {
      const res = await UserModel.findByIdAndDelete(id).catch(() => null);
      return Boolean(res);
    }
    const store = readLocalStore();
    const prevLen = store.users.length;
    store.users = store.users.filter((u) => u.id !== id);
    if (store.users.length !== prevLen) {
      writeLocalStore(store);
      return true;
    }
    return false;
  },

  async countUsers(): Promise<number> {
    if (getDbMode() === 'mongodb') {
      return UserModel.countDocuments();
    }
    return readLocalStore().users.length;
  },

  async listUsers(): Promise<UserRecord[]> {
    if (getDbMode() === 'mongodb') {
      const docs = await UserModel.find().sort({ createdAt: -1 });
      return docs.map((d) => normalizeUserRecord(serializeDoc<UserRecord>(d)));
    }
    return readLocalStore()
      .users.map(normalizeUserRecord)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  // ---------- ADMINS ----------
  async countAdmins(): Promise<number> {
    if (getDbMode() === 'mongodb') {
      return AdminModel.countDocuments();
    }
    return readLocalStore().admins.length;
  },

  async findAdminByEmail(email: string): Promise<AdminRecord | null> {
    const clean = email.toLowerCase().trim();
    if (getDbMode() === 'mongodb') {
      const doc = await AdminModel.findOne({ email: clean });
      return doc ? serializeDoc<AdminRecord>(doc) : null;
    }
    const store = readLocalStore();
    return store.admins.find((a) => a.email === clean) || null;
  },

  async findFirstAdmin(): Promise<AdminRecord | null> {
    if (getDbMode() === 'mongodb') {
      const doc = await AdminModel.findOne();
      return doc ? serializeDoc<AdminRecord>(doc) : null;
    }
    const store = readLocalStore();
    return store.admins[0] || null;
  },

  async upsertAdmin(input: { name: string; email: string; passwordHash: string }): Promise<AdminRecord> {
    const cleanEmail = input.email.toLowerCase().trim();
    if (getDbMode() === 'mongodb') {
      const doc = await AdminModel.findOneAndUpdate(
        { email: cleanEmail },
        { $set: { name: input.name, email: cleanEmail, passwordHash: input.passwordHash, role: 'admin' } },
        { new: true, upsert: true }
      );
      return serializeDoc<AdminRecord>(doc);
    }
    const store = readLocalStore();
    const now = new Date().toISOString();
    const existingIdx = store.admins.findIndex((a) => a.email === cleanEmail);
    if (existingIdx !== -1) {
      store.admins[existingIdx] = {
        ...store.admins[existingIdx],
        name: input.name,
        passwordHash: input.passwordHash,
        updatedAt: now,
      };
      writeLocalStore(store);
      return store.admins[existingIdx];
    }
    const record: AdminRecord = {
      id: genId(),
      name: input.name,
      email: cleanEmail,
      passwordHash: input.passwordHash,
      role: 'admin',
      createdAt: now,
      updatedAt: now,
    };
    store.admins.push(record);
    writeLocalStore(store);
    return record;
  },

  // ---------- INVENTORY ----------
  async listInventory(category?: InventoryCategory): Promise<InventoryRecord[]> {
    if (getDbMode() === 'mongodb') {
      const query = category ? { category } : {};
      const docs = await InventoryModel.find(query).sort({ category: 1, name: 1 });
      return docs.map((d) => serializeDoc<InventoryRecord>(d));
    }
    const store = readLocalStore();
    return store.inventory
      .filter((item) => !category || item.category === category)
      .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  },

  async findInventoryById(id: string): Promise<InventoryRecord | null> {
    if (getDbMode() === 'mongodb') {
      const doc = await InventoryModel.findById(id).catch(() => null);
      return doc ? serializeDoc<InventoryRecord>(doc) : null;
    }
    return readLocalStore().inventory.find((i) => i.id === id) || null;
  },

  async findInventoryByName(name: string): Promise<InventoryRecord | null> {
    if (getDbMode() === 'mongodb') {
      const doc = await InventoryModel.findOne({ name });
      return doc ? serializeDoc<InventoryRecord>(doc) : null;
    }
    return readLocalStore().inventory.find((i) => i.name.toLowerCase() === name.toLowerCase()) || null;
  },

  async createInventoryItem(
    input: Omit<InventoryRecord, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<InventoryRecord> {
    if (getDbMode() === 'mongodb') {
      const doc = await InventoryModel.create(input);
      return serializeDoc<InventoryRecord>(doc);
    }
    const store = readLocalStore();
    const now = new Date().toISOString();
    const item: InventoryRecord = {
      ...input,
      id: genId(),
      createdAt: now,
      updatedAt: now,
    };
    store.inventory.push(item);
    writeLocalStore(store);
    return item;
  },

  async updateInventoryItem(
    id: string,
    updates: Partial<InventoryRecord>
  ): Promise<InventoryRecord | null> {
    if (getDbMode() === 'mongodb') {
      const doc = await InventoryModel.findByIdAndUpdate(id, { $set: updates }, { new: true }).catch(
        () => null
      );
      return doc ? serializeDoc<InventoryRecord>(doc) : null;
    }
    const store = readLocalStore();
    const idx = store.inventory.findIndex((i) => i.id === id);
    if (idx === -1) return null;
    store.inventory[idx] = {
      ...store.inventory[idx],
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    writeLocalStore(store);
    return store.inventory[idx];
  },

  async deleteInventoryItem(id: string): Promise<boolean> {
    if (getDbMode() === 'mongodb') {
      const res = await InventoryModel.findByIdAndDelete(id).catch(() => null);
      return Boolean(res);
    }
    const store = readLocalStore();
    const prevLen = store.inventory.length;
    store.inventory = store.inventory.filter((i) => i.id !== id);
    if (store.inventory.length !== prevLen) {
      writeLocalStore(store);
      return true;
    }
    return false;
  },

  async decrementInventoryBatch(
    decrements: { id: string; quantity: number }[]
  ): Promise<{ ok: boolean; error?: string }> {
    if (getDbMode() === 'mongodb') {
      // Verify all items first
      const items = await InventoryModel.find({
        _id: { $in: decrements.map((d) => d.id) },
      });
      const itemMap = new Map(items.map((i) => [String(i._id), i]));
      for (const dec of decrements) {
        const item = itemMap.get(dec.id);
        if (!item) return { ok: false, error: `Ingredient not found (${dec.id})` };
        if (item.stock < dec.quantity) {
          return { ok: false, error: `Insufficient stock for ${item.name}` };
        }
      }
      const completed: { id: string; quantity: number }[] = [];
      for (const dec of decrements) {
        const updated = await InventoryModel.findOneAndUpdate(
          { _id: dec.id, stock: { $gte: dec.quantity } },
          { $inc: { stock: -dec.quantity } },
          { new: true }
        );
        if (!updated) {
          // Roll back any already-decremented items in this batch
          for (const prev of completed) {
            await InventoryModel.findByIdAndUpdate(prev.id, {
              $inc: { stock: prev.quantity },
            }).catch(() => undefined);
          }
          return { ok: false, error: 'Concurrent stock conflict while placing order' };
        }
        completed.push(dec);
      }
      return { ok: true };
    }

    const store = readLocalStore();
    for (const dec of decrements) {
      const item = store.inventory.find((i) => i.id === dec.id);
      if (!item) return { ok: false, error: `Ingredient not found (${dec.id})` };
      if (item.stock < dec.quantity) {
        return { ok: false, error: `Insufficient stock for ${item.name} (available: ${item.stock})` };
      }
    }
    const now = new Date().toISOString();
    for (const dec of decrements) {
      const item = store.inventory.find((i) => i.id === dec.id)!;
      item.stock = Math.max(0, item.stock - dec.quantity);
      item.updatedAt = now;
    }
    writeLocalStore(store);
    return { ok: true };
  },

  // ---------- PIZZAS ----------
  async listPizzas(): Promise<PizzaRecord[]> {
    if (getDbMode() === 'mongodb') {
      const docs = await PizzaModel.find().sort({ isPopular: -1, name: 1 });
      return docs.map((d) => serializeDoc<PizzaRecord>(d));
    }
    return readLocalStore().pizzas.sort((a, b) => Number(b.isPopular) - Number(a.isPopular));
  },

  async findPizzaById(id: string): Promise<PizzaRecord | null> {
    if (getDbMode() === 'mongodb') {
      const doc = await PizzaModel.findById(id).catch(() => null);
      return doc ? serializeDoc<PizzaRecord>(doc) : null;
    }
    return readLocalStore().pizzas.find((p) => p.id === id) || null;
  },

  async createPizza(input: Omit<PizzaRecord, 'id' | 'createdAt' | 'updatedAt'>): Promise<PizzaRecord> {
    if (getDbMode() === 'mongodb') {
      const doc = await PizzaModel.create(input);
      return serializeDoc<PizzaRecord>(doc);
    }
    const store = readLocalStore();
    const now = new Date().toISOString();
    const record: PizzaRecord = {
      ...input,
      id: genId(),
      createdAt: now,
      updatedAt: now,
    };
    store.pizzas.push(record);
    writeLocalStore(store);
    return record;
  },

  async updatePizza(id: string, updates: Partial<PizzaRecord>): Promise<PizzaRecord | null> {
    if (getDbMode() === 'mongodb') {
      const doc = await PizzaModel.findByIdAndUpdate(id, { $set: updates }, { new: true }).catch(
        () => null
      );
      return doc ? serializeDoc<PizzaRecord>(doc) : null;
    }
    const store = readLocalStore();
    const idx = store.pizzas.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    store.pizzas[idx] = {
      ...store.pizzas[idx],
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    writeLocalStore(store);
    return store.pizzas[idx];
  },

  async deletePizza(id: string): Promise<boolean> {
    if (getDbMode() === 'mongodb') {
      const res = await PizzaModel.findByIdAndDelete(id).catch(() => null);
      return Boolean(res);
    }
    const store = readLocalStore();
    const prevLen = store.pizzas.length;
    store.pizzas = store.pizzas.filter((p) => p.id !== id);
    if (store.pizzas.length !== prevLen) {
      writeLocalStore(store);
      return true;
    }
    return false;
  },

  // ---------- ORDERS ----------
  async listOrders(userId?: string): Promise<OrderRecord[]> {
    if (getDbMode() === 'mongodb') {
      const query = userId ? { userId } : {};
      const docs = await OrderModel.find(query).sort({ createdAt: -1 });
      return docs.map((d) => serializeDoc<OrderRecord>(d));
    }
    const orders = readLocalStore().orders;
    const filtered = userId ? orders.filter((o) => o.userId === userId) : orders;
    return filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  async findOrderById(id: string): Promise<OrderRecord | null> {
    if (getDbMode() === 'mongodb') {
      const doc = await OrderModel.findById(id).catch(() => null);
      return doc ? serializeDoc<OrderRecord>(doc) : null;
    }
    return readLocalStore().orders.find((o) => o.id === id) || null;
  },

  async findOrderByRazorpayOrderId(razorpayOrderId: string): Promise<OrderRecord | null> {
    if (getDbMode() === 'mongodb') {
      const doc = await OrderModel.findOne({ 'payment.razorpayOrderId': razorpayOrderId });
      return doc ? serializeDoc<OrderRecord>(doc) : null;
    }
    return (
      readLocalStore().orders.find((o) => o.payment.razorpayOrderId === razorpayOrderId) || null
    );
  },

  async findOrderByRazorpayPaymentId(razorpayPaymentId: string): Promise<OrderRecord | null> {
    const clean = razorpayPaymentId.trim();
    if (!clean) return null;
    if (getDbMode() === 'mongodb') {
      const doc = await OrderModel.findOne({ 'payment.razorpayPaymentId': clean });
      return doc ? serializeDoc<OrderRecord>(doc) : null;
    }
    return readLocalStore().orders.find((o) => o.payment?.razorpayPaymentId === clean) || null;
  },

  async createOrder(
    input: Omit<OrderRecord, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<OrderRecord> {
    const existingByOrderId = await this.findOrderByRazorpayOrderId(
      input.payment.razorpayOrderId
    );
    if (existingByOrderId) {
      return existingByOrderId;
    }

    if (getDbMode() === 'mongodb') {
      try {
        const doc = await OrderModel.create(input);
        return serializeDoc<OrderRecord>(doc);
      } catch (err) {
        const code = (err as { code?: number })?.code;
        if (code === 11000) {
          const dup = await this.findOrderByRazorpayOrderId(input.payment.razorpayOrderId);
          if (dup) return dup;
        }
        throw err;
      }
    }
    const store = readLocalStore();
    const now = new Date().toISOString();
    const order: OrderRecord = {
      ...input,
      id: genId(),
      createdAt: now,
      updatedAt: now,
    };
    store.orders.unshift(order);
    writeLocalStore(store);
    return order;
  },

  async aggregatePizzaSales(options?: {
    startDate?: string | null;
    endDate?: string | null;
  }): Promise<PizzaSalesAnalyticsSummary> {
    const startRaw = typeof options?.startDate === 'string' && options.startDate.trim() ? options.startDate.trim() : null;
    const endRaw = typeof options?.endDate === 'string' && options.endDate.trim() ? options.endDate.trim() : null;

    const parseStartDate = (raw: string | null): Date | null => {
      if (!raw) return null;
      const iso = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T00:00:00.000Z` : raw;
      const dt = new Date(iso);
      return Number.isNaN(dt.getTime()) ? null : dt;
    };
    const parseEndDate = (raw: string | null): Date | null => {
      if (!raw) return null;
      const iso = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T23:59:59.999Z` : raw;
      const dt = new Date(iso);
      return Number.isNaN(dt.getTime()) ? null : dt;
    };

    const startObj = parseStartDate(startRaw);
    const endObj = parseEndDate(endRaw);
    const pizzas = await this.listPizzas();
    const pizzaById = new Map(pizzas.map((p) => [p.id, p]));

    const aggregatedMap = new Map<
      string,
      { pizzaId: string; pizzaName: string; totalSold: number; totalRevenue: number; orderCount: number }
    >();
    let paidOrdersCount = 0;

    if (getDbMode() === 'mongodb') {
      const createdAtFilter: { $gte?: Date; $lte?: Date } = {};
      if (startObj) createdAtFilter.$gte = startObj;
      if (endObj) createdAtFilter.$lte = endObj;

      const matchStage: Record<string, unknown> = {
        'payment.status': { $in: ['paid', 'completed', 'confirmed'] },
        status: { $nin: ['Cancelled', 'cancelled', 'Canceled', 'canceled', 'Failed', 'failed'] },
        ...(Object.keys(createdAtFilter).length > 0 ? { createdAt: createdAtFilter } : {}),
      };

      const [aggRows, count] = await Promise.all([
        OrderModel.aggregate<{
          _id: string;
          pizzaName: string;
          totalSold: number;
          totalRevenue: number;
          orderCount: number;
        }>([
          { $match: matchStage },
          { $unwind: '$items' },
          {
            $match: {
              'items.type': 'preset',
              'items.pizzaId': { $exists: true, $nin: [null, ''] },
            },
          },
          {
            $group: {
              _id: { pizzaId: '$items.pizzaId', orderId: '$_id' },
              pizzaName: { $first: '$items.name' },
              unitsInOrder: { $sum: '$items.quantity' },
              revenueInOrder: { $sum: '$items.lineTotal' },
            },
          },
          {
            $group: {
              _id: '$_id.pizzaId',
              pizzaName: { $first: '$pizzaName' },
              totalSold: { $sum: '$unitsInOrder' },
              totalRevenue: { $sum: '$revenueInOrder' },
              orderCount: { $sum: 1 },
            },
          },
          { $sort: { totalSold: -1, totalRevenue: -1, pizzaName: 1 } },
        ]),
        OrderModel.countDocuments(matchStage),
      ]);

      paidOrdersCount = count;
      for (const row of aggRows) {
        const pid = String(row._id || '').trim();
        if (!pid) continue;
        aggregatedMap.set(pid, {
          pizzaId: pid,
          pizzaName: row.pizzaName || pizzaById.get(pid)?.name || 'Signature Pizza',
          totalSold: Number(row.totalSold) || 0,
          totalRevenue: Number(row.totalRevenue) || 0,
          orderCount: Number(row.orderCount) || 0,
        });
      }
    } else {
      const store = readLocalStore();
      const validOrders = store.orders.filter((order) => {
        if (!isValidPaidOrderStatus(order.status, order.payment?.status)) return false;
        const createdMs = new Date(order.createdAt).getTime();
        if (startObj && createdMs < startObj.getTime()) return false;
        if (endObj && createdMs > endObj.getTime()) return false;
        return true;
      });

      paidOrdersCount = validOrders.length;
      const localTracking = new Map<
        string,
        {
          pizzaId: string;
          pizzaName: string;
          totalSold: number;
          totalRevenue: number;
          orderIds: Set<string>;
        }
      >();

      for (const order of validOrders) {
        for (const item of Array.isArray(order.items) ? order.items : []) {
          if (item.type !== 'preset' || !item.pizzaId) continue;
          const pid = String(item.pizzaId).trim();
          if (!pid) continue;
          const existing = localTracking.get(pid) || {
            pizzaId: pid,
            pizzaName: item.name || pizzaById.get(pid)?.name || 'Signature Pizza',
            totalSold: 0,
            totalRevenue: 0,
            orderIds: new Set<string>(),
          };
          existing.totalSold += Number(item.quantity) || 0;
          existing.totalRevenue += Number(item.lineTotal) || 0;
          existing.orderIds.add(order.id);
          localTracking.set(pid, existing);
        }
      }

      for (const [pid, stats] of localTracking.entries()) {
        aggregatedMap.set(pid, {
          pizzaId: pid,
          pizzaName: stats.pizzaName,
          totalSold: stats.totalSold,
          totalRevenue: stats.totalRevenue,
          orderCount: stats.orderIds.size,
        });
      }
    }

    const combined: Omit<PizzaSalesRankingItem, 'rank'>[] = [];
    const seenIds = new Set<string>();

    for (const pizza of pizzas) {
      seenIds.add(pizza.id);
      const stats = aggregatedMap.get(pizza.id);
      combined.push({
        pizzaId: pizza.id,
        pizzaName: pizza.name,
        category: pizza.category,
        unitPrice: pizza.price,
        totalSold: stats?.totalSold ?? 0,
        totalRevenue: stats?.totalRevenue ?? 0,
        orderCount: stats?.orderCount ?? 0,
        image: pizza.image,
      });
    }

    for (const [pid, stats] of aggregatedMap.entries()) {
      if (seenIds.has(pid)) continue;
      combined.push({
        pizzaId: pid,
        pizzaName: stats.pizzaName,
        category: 'Archived',
        unitPrice: stats.totalSold > 0 ? Math.round(stats.totalRevenue / stats.totalSold) : 0,
        totalSold: stats.totalSold,
        totalRevenue: stats.totalRevenue,
        orderCount: stats.orderCount,
      });
    }

    combined.sort(
      (a, b) =>
        b.totalSold - a.totalSold ||
        b.totalRevenue - a.totalRevenue ||
        a.pizzaName.localeCompare(b.pizzaName)
    );

    const rankings: PizzaSalesRankingItem[] = combined.map((item, idx) => ({
      ...item,
      rank: idx + 1,
    }));

    const bestSellingPizza =
      rankings.length > 0 && rankings[0].totalSold > 0 ? rankings[0] : null;
    const totalUnitsSold = rankings.reduce((sum, r) => sum + r.totalSold, 0);
    const totalPizzaRevenue = rankings.reduce((sum, r) => sum + r.totalRevenue, 0);

    return {
      dateRange: {
        startDate: startRaw,
        endDate: endRaw,
      },
      bestSellingPizza,
      totalUnitsSold,
      totalPizzaRevenue,
      paidOrdersCount,
      rankings,
    };
  },

  async updateOrderStatus(
    id: string,
    status: OrderStatus,
    note?: string
  ): Promise<OrderRecord | null> {
    const historyEntry = {
      status,
      timestamp: new Date().toISOString(),
      note: note || `Order marked as ${status}`,
    };
    if (getDbMode() === 'mongodb') {
      const doc = await OrderModel.findByIdAndUpdate(
        id,
        {
          $set: { status },
          $push: { statusHistory: historyEntry },
        },
        { new: true }
      ).catch(() => null);
      return doc ? serializeDoc<OrderRecord>(doc) : null;
    }
    const store = readLocalStore();
    const idx = store.orders.findIndex((o) => o.id === id);
    if (idx === -1) return null;
    store.orders[idx].status = status;
    store.orders[idx].statusHistory.push(historyEntry);
    store.orders[idx].updatedAt = new Date().toISOString();
    writeLocalStore(store);
    return store.orders[idx];
  },

  // ---------- NOTIFICATION SETTINGS & EMAIL LOGS ----------
  async getNotificationSettings(): Promise<NotificationSettingsRecord | null> {
    if (getDbMode() === 'mongodb') {
      const doc = await NotificationSettingsModel.findOne();
      return doc ? serializeDoc<NotificationSettingsRecord>(doc) : null;
    }
    return readLocalStore().notificationSettings[0] || null;
  },

  async upsertNotificationSettings(
    updates: Partial<NotificationSettingsRecord>
  ): Promise<NotificationSettingsRecord> {
    if (getDbMode() === 'mongodb') {
      const existing = await NotificationSettingsModel.findOne();
      if (existing) {
        const updated = await NotificationSettingsModel.findByIdAndUpdate(
          existing._id,
          { $set: updates },
          { new: true }
        );
        return serializeDoc<NotificationSettingsRecord>(updated);
      }
      const created = await NotificationSettingsModel.create(updates);
      return serializeDoc<NotificationSettingsRecord>(created);
    }
    const store = readLocalStore();
    if (store.notificationSettings.length > 0) {
      store.notificationSettings[0] = {
        ...store.notificationSettings[0],
        ...updates,
      };
      writeLocalStore(store);
      return store.notificationSettings[0];
    }
    const created: NotificationSettingsRecord = {
      id: genId(),
      adminEmail: updates.adminEmail || '',
      lowStockAlertsEnabled: updates.lowStockAlertsEnabled ?? true,
      defaultThreshold: updates.defaultThreshold ?? 20,
      cronSchedule: updates.cronSchedule || '0 * * * *',
      lastCheckedAt: updates.lastCheckedAt || null,
      lastAlertSentAt: updates.lastAlertSentAt || null,
    };
    store.notificationSettings.push(created);
    writeLocalStore(store);
    return created;
  },

  async addEmailLog(log: Omit<EmailLogRecord, 'id' | 'createdAt'>): Promise<EmailLogRecord> {
    if (getDbMode() === 'mongodb') {
      const doc = await EmailLogModel.create(log);
      return serializeDoc<EmailLogRecord>(doc);
    }
    const store = readLocalStore();
    const record: EmailLogRecord = {
      ...log,
      id: genId(),
      createdAt: new Date().toISOString(),
    };
    store.emailLogs.unshift(record);
    store.emailLogs = store.emailLogs.slice(0, 50);
    writeLocalStore(store);
    return record;
  },

  async listAdminEmailLogs(includeAuthLogs = false): Promise<EmailLogRecord[]> {
    const allowedTypes = includeAuthLogs
      ? ['low-stock', 'order', 'verification', 'reset']
      : ['low-stock', 'order'];
    if (getDbMode() === 'mongodb') {
      const docs = await EmailLogModel.find({
        type: { $in: allowedTypes },
      })
        .sort({ createdAt: -1 })
        .limit(50);
      return docs.map((d) => serializeDoc<EmailLogRecord>(d));
    }
    return readLocalStore().emailLogs.filter((l) => allowedTypes.includes(l.type));
  },
};
