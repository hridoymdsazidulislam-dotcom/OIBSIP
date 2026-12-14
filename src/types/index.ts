export type InventoryCategory = 'base' | 'sauce' | 'cheese' | 'vegetable';

export interface InventoryItem {
  id: string;
  name: string;
  category: InventoryCategory;
  description: string;
  price: number;
  stock: number;
  unit: string;
  threshold: number;
  isAvailable: boolean;
  updatedAt?: string;
}

export interface PizzaItem {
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
  inStock?: boolean;
  totalSold?: number;
  totalRevenue?: number;
  orderCount?: number;
  salesRank?: number | null;
  isBestSeller?: boolean;
  averageRating?: number | null;
  ratingCount?: number;
  defaultIngredients: {
    baseName: string;
    sauceName: string;
    cheeseName: string;
    vegetableNames: string[];
  };
}

export interface BuilderOptions {
  bases: InventoryItem[];
  sauces: InventoryItem[];
  cheeses: InventoryItem[];
  vegetables: InventoryItem[];
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  deliveryAddress?: string;
  isVerified: boolean;
  role: 'customer' | 'user';
}

export interface AdminProfile {
  id: string;
  name: string;
  email: string;
  role: 'admin';
}

export interface AdminCustomerRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  deliveryAddress: string;
  isVerified: boolean;
  role: 'customer';
  orderCount: number;
  totalSpent: number;
  lastOrderAt: string | null;
  createdAt: string;
}

export interface AdminPaymentRecord {
  orderId: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  amount: number;
  subtotal: number;
  tax: number;
  deliveryFee: number;
  method: 'razorpay_test';
  razorpayOrderId: string;
  razorpayPaymentId: string;
  status: 'paid' | 'pending' | 'failed';
  verifiedAt: string | null;
  orderStatus: OrderStatus;
  createdAt: string;
}

export interface AdminPaymentSummary {
  totalRevenue: number;
  totalTaxCollected: number;
  totalTransactions: number;
  paidCount: number;
  pendingCount: number;
  failedCount: number;
}

export interface CartCustomSelection {
  base: InventoryItem;
  sauce: InventoryItem;
  cheese: InventoryItem;
  vegetables: InventoryItem[];
}

export interface CartEntry {
  key: string;
  type: 'preset' | 'custom';
  pizzaId?: string;
  name: string;
  subtitle: string;
  unitPrice: number;
  quantity: number;
  image?: string;
  customization?: CartCustomSelection;
}

export type OrderStatus =
  | 'Order Received'
  | 'In Kitchen'
  | 'Sent to Delivery'
  | 'Delivered'
  | 'Cancelled'
  | 'Failed';

export interface OrderItemDetail {
  type: 'preset' | 'custom';
  pizzaId?: string;
  name: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  customization?: {
    baseId: string;
    baseName: string;
    sauceId: string;
    sauceName: string;
    cheeseId: string;
    cheeseName: string;
    vegetableIds: string[];
    vegetableNames: string[];
  };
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
  items: OrderItemDetail[];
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
    status: 'paid' | 'pending' | 'failed';
    verifiedAt: string | null;
  };
  createdAt: string;
  updatedAt: string;
}

export interface NotificationSettings {
  id: string;
  adminEmail: string;
  lowStockAlertsEnabled: boolean;
  defaultThreshold: number;
  cronSchedule: string;
  lastCheckedAt: string | null;
  lastAlertSentAt: string | null;
}

export interface EmailLogEntry {
  id: string;
  to: string;
  subject: string;
  type: 'verification' | 'reset' | 'low-stock' | 'order';
  summary: string;
  sentVia: 'smtp' | 'failed' | 'preview-outbox';
  createdAt: string;
}

export interface AdminAnalyticsData {
  metrics: {
    totalRevenue: number;
    totalOrders: number;
    activeOrders: number;
    deliveredOrders?: number;
    lowStockCount: number;
    customerCount: number;
    menuCount?: number;
    avgOrderValue: number;
  };
  lowStockItems: InventoryItem[];
  statusBreakdown: { status: string; count: number }[];
  categorySummary: {
    category: string;
    totalStock: number;
    itemCount: number;
    lowCount: number;
  }[];
  revenueSeries: { date: string; revenue: number; orders: number }[];
  topPizzas?: { name: string; quantity: number; revenue: number }[];
  pizzaSalesAnalytics?: {
    dateRange: {
      startDate: string | null;
      endDate: string | null;
    };
    bestSellingPizza: {
      rank: number;
      pizzaId: string;
      pizzaName: string;
      category: string;
      unitPrice: number;
      totalSold: number;
      totalRevenue: number;
      orderCount: number;
    } | null;
    totalUnitsSold: number;
    totalPizzaRevenue: number;
    paidOrdersCount: number;
    rankings: {
      rank: number;
      pizzaId: string;
      pizzaName: string;
      category: string;
      unitPrice: number;
      totalSold: number;
      totalRevenue: number;
      orderCount: number;
      image?: string;
    }[];
  };
  recentOrders?: OrderRecord[];
  settings: NotificationSettings | null;
}

export type AppRoute =
  | 'home'
  | 'builder'
  | 'login'
  | 'register'
  | 'verify-email'
  | 'forgot-password'
  | 'reset-password'
  | 'dashboard'
  | 'profile'
  | 'admin-login'
  | 'admin';
