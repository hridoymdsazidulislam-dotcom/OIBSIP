import {
  AlertTriangle,
  BarChart3,
  Bell,
  Boxes,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Pencil,
  Pizza,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  Store,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';
import {
  AdminAnalyticsData,
  AdminCustomerRecord,
  AdminPaymentRecord,
  AdminPaymentSummary,
  AppRoute,
  EmailLogEntry,
  InventoryCategory,
  InventoryItem,
  NotificationSettings,
  OrderRecord,
  OrderStatus,
  PizzaItem,
} from '../types';
import {
  CustomersPanel,
  PaymentsPanel,
  PizzaMenuPanel,
} from './admin/AdminCatalogAndCustomers';
import {
  EmailNotificationsPanel,
  ReportsAnalyticsPanel,
  SettingsPanel,
  StockAlertsPanel,
  SystemHealthInfo,
} from './admin/AdminReportsAndSystem';

interface AdminDashboardProps {
  onNavigate: (route: AppRoute) => void;
  onCatalogMutated: () => void;
}

type AdminTab =
  | 'overview'
  | 'orders'
  | 'customers'
  | 'menu'
  | 'inventory'
  | 'alerts'
  | 'payments'
  | 'reports'
  | 'emails'
  | 'settings';

const FILTER_ORDER_STATUSES: OrderStatus[] = [
  'Order Received',
  'In Kitchen',
  'Sent to Delivery',
  'Delivered',
  'Cancelled',
  'Failed',
];

const ORDER_STATUSES: OrderStatus[] = [
  'Order Received',
  'In Kitchen',
  'Sent to Delivery',
  'Delivered',
  'Cancelled',
];

export function AdminDashboard({ onNavigate, onCatalogMutated }: AdminDashboardProps) {
  const { admin, adminToken, logoutAdmin, refreshAdmin, subscribeAdminUpdates } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [analytics, setAnalytics] = useState<AdminAnalyticsData | null>(null);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [customers, setCustomers] = useState<AdminCustomerRecord[]>([]);
  const [pizzas, setPizzas] = useState<PizzaItem[]>([]);
  const [payments, setPayments] = useState<AdminPaymentRecord[]>([]);
  const [paymentSummary, setPaymentSummary] = useState<AdminPaymentSummary>({
    totalRevenue: 0,
    totalTaxCollected: 0,
    totalTransactions: 0,
    paidCount: 0,
    pendingCount: 0,
    failedCount: 0,
  });
  const [settings, setSettings] = useState<NotificationSettings | null>(null);
  const [emailLogs, setEmailLogs] = useState<EmailLogEntry[]>([]);
  const [health, setHealth] = useState<SystemHealthInfo | null>(null);

  const [loading, setLoading] = useState(true);
  const [bannerMessage, setBannerMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // Inventory filters & editor state
  const [invCategory, setInvCategory] = useState<'all' | InventoryCategory>('all');
  const [invSearch, setInvSearch] = useState('');
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [formState, setFormState] = useState({
    name: '',
    category: 'base' as InventoryCategory,
    description: '',
    price: 100,
    stock: 30,
    unit: 'units',
    threshold: 20,
    isAvailable: true,
  });

  // Order filters
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | OrderStatus>('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);

  // Notification settings form
  const [notifEmail, setNotifEmail] = useState('');
  const [notifEnabled, setNotifEnabled] = useState(true);
  const [notifThreshold, setNotifThreshold] = useState(20);
  const [cronSchedule, setCronSchedule] = useState('0 * * * *');
  const [checkingStock, setCheckingStock] = useState(false);

  // Pizza Sales Analytics date-range filters
  const [analyticsStartDate, setAnalyticsStartDate] = useState('');
  const [analyticsEndDate, setAnalyticsEndDate] = useState('');
  const [loadingSalesAnalytics, setLoadingSalesAnalytics] = useState(false);

  const buildAnalyticsUrl = useCallback((start: string, end: string) => {
    const params = new URLSearchParams();
    if (start) params.set('startDate', start);
    if (end) params.set('endDate', end);
    const qs = params.toString();
    return qs ? `/api/admin/analytics?${qs}` : '/api/admin/analytics';
  }, []);

  const loadAllAdminData = useCallback(async () => {
    if (!adminToken) return;
    setErrorMessage('');
    try {
      const [
        analyticsRes,
        invRes,
        ordersRes,
        customersRes,
        pizzasRes,
        paymentsRes,
        notifRes,
        emailsRes,
        healthRes,
      ] = await Promise.all([
        apiRequest<AdminAnalyticsData>(buildAnalyticsUrl(analyticsStartDate, analyticsEndDate), {
          token: adminToken,
        }),
        apiRequest<{ items: InventoryItem[] }>('/api/inventory', { token: adminToken }),
        apiRequest<{ orders: OrderRecord[] }>('/api/orders', { token: adminToken }),
        apiRequest<{ customers: AdminCustomerRecord[] }>('/api/admin/customers', {
          token: adminToken,
        }),
        apiRequest<{ pizzas: PizzaItem[] }>('/api/admin/pizzas', { token: adminToken }),
        apiRequest<{ payments: AdminPaymentRecord[]; summary: AdminPaymentSummary }>(
          '/api/admin/payments',
          { token: adminToken }
        ),
        apiRequest<{ settings: NotificationSettings | null; emailLogs: EmailLogEntry[] }>(
          '/api/admin/notifications',
          { token: adminToken }
        ),
        apiRequest<{ emailLogs: EmailLogEntry[] }>('/api/admin/email-logs', {
          token: adminToken,
        }),
        apiRequest<SystemHealthInfo>('/api/health'),
      ]);

      setAnalytics(analyticsRes ?? null);
      setInventory(
        Array.isArray(invRes?.items) ? invRes.items.filter((item) => Boolean(item?.id)) : []
      );
      setOrders(
        Array.isArray(ordersRes?.orders)
          ? ordersRes.orders.filter((order) => Boolean(order?.id))
          : []
      );
      setCustomers(Array.isArray(customersRes?.customers) ? customersRes.customers : []);
      setPizzas(Array.isArray(pizzasRes?.pizzas) ? pizzasRes.pizzas : []);
      setPayments(Array.isArray(paymentsRes?.payments) ? paymentsRes.payments : []);
      if (paymentsRes?.summary) setPaymentSummary(paymentsRes.summary);
      setSettings(notifRes?.settings ?? null);
      setEmailLogs(
        Array.isArray(emailsRes?.emailLogs)
          ? emailsRes.emailLogs.filter((log) => Boolean(log?.id))
          : []
      );
      setHealth(healthRes ?? null);

      if (notifRes?.settings) {
        setNotifEmail(notifRes.settings.adminEmail || '');
        setNotifEnabled(notifRes.settings.lowStockAlertsEnabled);
        setNotifThreshold(notifRes.settings.defaultThreshold);
        setCronSchedule(notifRes.settings.cronSchedule || '0 * * * *');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load admin telemetry.';
      setErrorMessage(msg);
      if (msg.toLowerCase().includes('forbidden') || msg.toLowerCase().includes('unauthorized')) {
        await refreshAdmin();
      }
    } finally {
      setLoading(false);
    }
  }, [adminToken, refreshAdmin, buildAnalyticsUrl, analyticsStartDate, analyticsEndDate]);

  const handleApplySalesDateRange = useCallback(
    async (startDate: string, endDate: string) => {
      if (!adminToken) return;
      setAnalyticsStartDate(startDate);
      setAnalyticsEndDate(endDate);
      setLoadingSalesAnalytics(true);
      setErrorMessage('');
      try {
        const res = await apiRequest<AdminAnalyticsData>(buildAnalyticsUrl(startDate, endDate), {
          token: adminToken,
        });
        setAnalytics(res ?? null);
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Failed to load filtered pizza sales analytics.'
        );
      } finally {
        setLoadingSalesAnalytics(false);
      }
    },
    [adminToken, buildAnalyticsUrl]
  );

  useEffect(() => {
    refreshAdmin().then((ok) => {
      if (ok) loadAllAdminData();
    });
  }, [refreshAdmin, loadAllAdminData]);

  useEffect(() => {
    const unsub = subscribeAdminUpdates({
      onOrderCreated: (newOrder) => {
        if (!newOrder?.id) return;
        setOrders((prev) => [
          newOrder,
          ...(Array.isArray(prev) ? prev : []).filter((o) => o?.id && o.id !== newOrder.id),
        ]);
        loadAllAdminData();
      },
      onOrderUpdated: (updated) => {
        if (!updated?.id) return;
        setOrders((prev) =>
          (Array.isArray(prev) ? prev : []).map((o) => (o?.id === updated.id ? updated : o))
        );
      },
      onInventoryUpdated: () => {
        loadAllAdminData();
      },
    });
    return unsub;
  }, [subscribeAdminUpdates, loadAllAdminData]);

  const filteredInventory = useMemo(() => {
    return (Array.isArray(inventory) ? inventory : []).filter((item) => {
      if (!item?.id) return false;
      const catOk = invCategory === 'all' || item.category === invCategory;
      const q = invSearch.trim().toLowerCase();
      const searchOk = !q || (item.name || '').toLowerCase().includes(q);
      return catOk && searchOk;
    });
  }, [inventory, invCategory, invSearch]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return (Array.isArray(orders) ? orders : []).filter((o) => {
      if (!o?.id) return false;
      const stOk = orderStatusFilter === 'all' || o.status === orderStatusFilter;
      const textOk =
        !q ||
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerEmail.toLowerCase().includes(q);
      return stOk && textOk;
    });
  }, [orders, orderStatusFilter, orderSearch]);

  if (!admin || !adminToken || admin.role !== 'admin') {
    return (
      <section className="py-16 px-4 text-center">
        <p className="text-[#777777] mb-4">Administrator session required.</p>
        <button
          type="button"
          onClick={() => onNavigate('admin-login')}
          className="px-5 py-2.5 rounded-lg bg-[#202020] hover:bg-[#F15A24] text-white text-sm font-semibold cursor-pointer transition-colors"
        >
          Go to Admin Login
        </button>
      </section>
    );
  }

  const handleQuickStockDelta = async (item: InventoryItem, delta: number) => {
    const nextStock = Math.max(0, item.stock + delta);
    try {
      await apiRequest(`/api/inventory/${item.id}`, {
        method: 'PATCH',
        token: adminToken,
        body: { stock: nextStock },
      });
      setBannerMessage(`Updated "${item.name}" stock to ${nextStock} ${item.unit}.`);
      onCatalogMutated();
      loadAllAdminData();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Stock update failed.');
    }
  };

  const openEditModal = (item: InventoryItem) => {
    setShowCreateForm(false);
    setEditingItem(item);
    setFormState({
      name: item.name,
      category: item.category,
      description: item.description,
      price: item.price,
      stock: item.stock,
      unit: item.unit,
      threshold: item.threshold,
      isAvailable: item.isAvailable,
    });
  };

  const openCreateModal = () => {
    setEditingItem(null);
    setShowCreateForm(true);
    setFormState({
      name: '',
      category: 'vegetable',
      description: '',
      price: 45,
      stock: 40,
      unit: 'portions',
      threshold: 20,
      isAvailable: true,
    });
  };

  const handleSaveInventory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingItem) {
        await apiRequest(`/api/inventory/${editingItem.id}`, {
          method: 'PATCH',
          token: adminToken,
          body: formState,
        });
        setBannerMessage(`Updated "${formState.name}" inventory.`);
      } else {
        await apiRequest('/api/inventory', {
          method: 'POST',
          token: adminToken,
          body: formState,
        });
        setBannerMessage(`Added "${formState.name}" to inventory.`);
      }
      setEditingItem(null);
      setShowCreateForm(false);
      onCatalogMutated();
      loadAllAdminData();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to save inventory.');
    }
  };

  const handleDeleteInventory = async (item: InventoryItem) => {
    try {
      await apiRequest(`/api/inventory/${item.id}`, {
        method: 'DELETE',
        token: adminToken,
      });
      setBannerMessage(`Removed "${item.name}" from inventory.`);
      onCatalogMutated();
      loadAllAdminData();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to remove ingredient.');
    }
  };

  const handleUpdateOrderStatus = async (orderId: string, status: OrderStatus) => {
    if (!orderId) return;
    try {
      const res = await apiRequest<{ order?: OrderRecord }>(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        token: adminToken,
        body: { status },
      });
      if (!res?.order?.id) {
        loadAllAdminData();
        return;
      }
      const updatedOrder = res.order;
      setOrders((prev) =>
        (Array.isArray(prev) ? prev : [])
          .filter((o) => Boolean(o?.id))
          .map((o) => (o.id === orderId ? updatedOrder : o))
      );
      if (selectedOrder?.id === orderId) {
        setSelectedOrder(updatedOrder);
      }
      setBannerMessage(`Order ${updatedOrder.orderNumber} updated to "${status}".`);
      loadAllAdminData();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to update order status.');
    }
  };

  const handleSaveNotificationSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ settings: NotificationSettings }>('/api/admin/notifications', {
        method: 'PATCH',
        token: adminToken,
        body: {
          adminEmail: notifEmail,
          lowStockAlertsEnabled: notifEnabled,
          defaultThreshold: Number(notifThreshold),
          cronSchedule: cronSchedule.trim(),
        },
      });
      setSettings(res.settings);
      setBannerMessage('Notification and cron schedule settings saved.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to save settings.');
    }
  };

  const handleRunLowStockCheck = async () => {
    setCheckingStock(true);
    setErrorMessage('');
    try {
      const res = await apiRequest<{
        lowStockItems: InventoryItem[];
        alertDispatched: boolean;
        emailError?: string;
        emailLogs: EmailLogEntry[];
      }>('/api/admin/notifications/check-now', {
        method: 'POST',
        token: adminToken,
      });
      const lowItems = Array.isArray(res?.lowStockItems) ? res.lowStockItems : [];
      if (lowItems.length > 0 && !res.alertDispatched && res.emailError) {
        setErrorMessage(`Found ${lowItems.length} low-stock item(s), but SMTP alert failed: ${res.emailError}`);
        setBannerMessage('');
      } else {
        setBannerMessage(
          lowItems.length > 0
            ? `Found ${lowItems.length} low-stock item(s). ${
                res.alertDispatched
                  ? 'Alert email dispatched via SMTP.'
                  : 'Alerts paused or within cooldown.'
              }`
            : 'All ingredients are above their configured stock thresholds.'
        );
      }
      loadAllAdminData();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Low-stock scan failed.');
    } finally {
      setCheckingStock(false);
    }
  };

  const navItems: { id: AdminTab; label: string; icon: typeof LayoutDashboard; badge?: number }[] =
    [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
      { id: 'orders', label: 'Orders Management', icon: ClipboardList },
      { id: 'customers', label: 'Customer Management', icon: Users },
      { id: 'menu', label: 'Pizza Menu Management', icon: Pizza },
      { id: 'inventory', label: 'Inventory Management', icon: Boxes },
      {
        id: 'alerts',
        label: 'Stock Alerts',
        icon: Bell,
        badge: analytics?.metrics?.lowStockCount || undefined,
      },
      { id: 'payments', label: 'Payment Management', icon: CreditCard },
      { id: 'reports', label: 'Pizza Sales & Reports', icon: BarChart3 },
      { id: 'emails', label: 'Email Notifications', icon: Mail },
      { id: 'settings', label: 'Settings', icon: Settings },
    ];

  const sectionLabel = navItems.find((n) => n.id === activeTab)?.label || 'Overview';

  const selectTab = (tab: AdminTab) => {
    setActiveTab(tab);
    setMobileSidebarOpen(false);
  };

  const handleSecureLogout = () => {
    logoutAdmin();
    onNavigate('admin-login');
  };

  return (
    <div className="min-h-screen bg-[#FFF8F0] flex flex-col lg:flex-row">
      {/* Desktop Sidebar (260px) + Mobile Slide-over Drawer */}
      <aside
        className={`${
          mobileSidebarOpen ? 'fixed inset-0 z-50 flex' : 'hidden'
        } lg:static lg:flex lg:w-[260px] shrink-0`}
      >
        {mobileSidebarOpen && (
          <div
            className="fixed inset-0 bg-black/50 lg:hidden"
            onClick={() => setMobileSidebarOpen(false)}
          />
        )}

        <div className="relative z-10 w-[260px] bg-[#202020] text-[#FFF8F0] flex flex-col h-full border-r border-[#323232]">
          <div className="px-6 py-5 border-b border-[#323232] flex items-center justify-between">
            <div>
              <p className="font-display text-lg font-bold text-white">PIZZA NOVA</p>
              <p className="text-xs text-[#B8B0A8] mt-0.5 truncate max-w-[180px]">{admin.email}</p>
            </div>
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(false)}
              aria-label="Close sidebar"
              className="lg:hidden p-1 text-[#B8B0A8] hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="p-3 flex-1 overflow-y-auto space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectTab(item.id)}
                  className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#F15A24] text-white'
                      : 'text-[#E5DDD5] hover:bg-[#2C2C2C] hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`font-mono text-xs px-1.5 py-0.5 rounded ${
                        active ? 'bg-white/20 text-white' : 'bg-[#D94B45] text-white'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* 11. Secure Logout & Storefront Link */}
          <div className="p-3 border-t border-[#323232] space-y-1.5">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-lg text-xs text-[#E5DDD5] hover:bg-[#2C2C2C] cursor-pointer whitespace-nowrap"
            >
              <Store className="w-4 h-4 shrink-0" />
              <span>View Storefront</span>
            </button>
            <button
              type="button"
              onClick={handleSecureLogout}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-lg text-xs font-medium text-[#FCA5A5] hover:bg-[#2C2C2C] cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>Secure Logout</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract */}
        <header className="bg-white border-b border-[#EDE3D8] px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open admin menu"
              className="lg:hidden p-2 rounded-lg border border-[#EDE3D8] text-[#202020] cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-sm text-[#777777] truncate">
              <span>Admin Console</span>
              <span className="mx-2" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-[#202020]">{sectionLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={loadAllAdminData}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#EDE3D8] text-xs font-medium text-[#202020] hover:border-[#202020] cursor-pointer whitespace-nowrap transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Sync Data</span>
            </button>
            <button
              type="button"
              onClick={handleSecureLogout}
              className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#EDE3D8] text-xs font-medium text-[#D94B45] cursor-pointer whitespace-nowrap"
            >
              Logout
            </button>
          </div>
        </header>

        <main className="p-4 sm:p-6 space-y-6 max-w-[1320px] w-full">
          {bannerMessage && (
            <div className="bg-white border border-[#EDE3D8] rounded-xl px-4 py-3 text-sm text-[#202020] flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#238B57] shrink-0" />
                <span>{bannerMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => setBannerMessage('')}
                className="text-xs text-[#777777] hover:text-[#202020] cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {errorMessage && (
            <div className="bg-[#FDF2F2] border border-[#F5C2C0] rounded-xl px-4 py-3 text-sm text-[#D94B45] flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorMessage('')}
                className="text-xs underline cursor-pointer"
              >
                Close
              </button>
            </div>
          )}

          {loading ? (
            <div className="bg-white border border-[#EDE3D8] rounded-xl p-10 text-center text-sm text-[#777777]">
              Loading kitchen operations telemetry...
            </div>
          ) : (
            <>
              {/* 1. OVERVIEW */}
              {activeTab === 'overview' && analytics && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    <div className="bg-white border border-[#EDE3D8] rounded-xl p-5">
                      <p className="text-xs text-[#777777] font-medium">Total Revenue</p>
                      <p className="font-mono text-2xl font-bold text-[#202020] tabular-nums mt-1.5">
                        ₹{analytics.metrics.totalRevenue.toLocaleString('en-IN')}
                      </p>
                      <p className="text-xs text-[#777777] mt-1">
                        Avg order ₹{analytics.metrics.avgOrderValue}
                      </p>
                    </div>
                    <div className="bg-white border border-[#EDE3D8] rounded-xl p-5">
                      <p className="text-xs text-[#777777] font-medium">Total Orders</p>
                      <p className="font-mono text-2xl font-bold text-[#202020] tabular-nums mt-1.5">
                        {analytics.metrics.totalOrders}
                      </p>
                      <p className="text-xs text-[#777777] mt-1">
                        {analytics.metrics.activeOrders} active in queue
                      </p>
                    </div>
                    <div className="bg-white border border-[#EDE3D8] rounded-xl p-5">
                      <p className="text-xs text-[#777777] font-medium">Registered Customers</p>
                      <p className="font-mono text-2xl font-bold text-[#202020] tabular-nums mt-1.5">
                        {analytics.metrics.customerCount}
                      </p>
                      <p className="text-xs text-[#777777] mt-1">
                        {analytics.metrics.menuCount ?? pizzas.length} menu pizzas active
                      </p>
                    </div>
                    <div className="bg-white border border-[#EDE3D8] rounded-xl p-5">
                      <p className="text-xs text-[#777777] font-medium">Low-Stock Warnings</p>
                      <p
                        className={`font-mono text-2xl font-bold tabular-nums mt-1.5 ${
                          analytics.metrics.lowStockCount > 0
                            ? 'text-[#D94B45]'
                            : 'text-[#238B57]'
                        }`}
                      >
                        {analytics.metrics.lowStockCount}
                      </p>
                      <p className="text-xs text-[#777777] mt-1">
                        {analytics.metrics.lowStockCount > 0
                          ? 'Below configured threshold'
                          : 'All ingredients nominal'}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="bg-white border border-[#EDE3D8] rounded-xl p-5">
                      <h3 className="text-base font-semibold text-[#202020] mb-1">
                        7-Day Revenue Trend
                      </h3>
                      <p className="text-xs text-[#777777] mb-4">Daily confirmed Razorpay volume</p>
                      <div className="h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={analytics.revenueSeries}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#F4EDE3" />
                            <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#777777' }} />
                            <YAxis tick={{ fontSize: 12, fill: '#777777' }} />
                            <Tooltip />
                            <Bar dataKey="revenue" fill="#F15A24" radius={[6, 6, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <div className="bg-white border border-[#EDE3D8] rounded-xl p-5">
                      <h3 className="text-base font-semibold text-[#202020] mb-1">
                        Inventory Stock by Category
                      </h3>
                      <p className="text-xs text-[#777777] mb-4">
                        Total available units across kitchen categories
                      </p>
                      <div className="h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={analytics.categorySummary}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#F4EDE3" />
                            <XAxis dataKey="category" tick={{ fontSize: 12, fill: '#777777' }} />
                            <YAxis tick={{ fontSize: 12, fill: '#777777' }} />
                            <Tooltip />
                            <Bar dataKey="totalStock" fill="#202020" radius={[6, 6, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </div>

                  {/* Recent Orders & Watchlist */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="bg-white border border-[#EDE3D8] rounded-xl overflow-hidden">
                      <div className="px-5 py-4 border-b border-[#F4EDE3] flex items-center justify-between">
                        <h3 className="text-base font-semibold text-[#202020]">Recent Orders</h3>
                        <button
                          type="button"
                          onClick={() => selectTab('orders')}
                          className="text-xs font-semibold text-[#F15A24] hover:underline cursor-pointer"
                        >
                          Manage Orders
                        </button>
                      </div>
                      {orders.length === 0 ? (
                        <div className="p-8 text-center text-sm text-[#777777]">
                          No orders placed yet.
                        </div>
                      ) : (
                        <div className="divide-y divide-[#F4EDE3]">
                          {orders.slice(0, 5).map((order) => (
                            <div
                              key={order.id}
                              className="px-5 py-3 flex items-center justify-between gap-4 text-sm"
                            >
                              <div>
                                <p className="font-mono font-semibold text-[#202020]">
                                  {order.orderNumber}
                                </p>
                                <p className="text-xs text-[#777777]">
                                  {order.customerName} · {order.status}
                                </p>
                              </div>
                              <span className="font-mono tabular-nums font-semibold text-[#202020]">
                                ₹{order.totalAmount}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="bg-white border border-[#EDE3D8] rounded-xl overflow-hidden">
                      <div className="px-5 py-4 border-b border-[#F4EDE3] flex items-center justify-between">
                        <h3 className="text-base font-semibold text-[#202020]">
                          Low-Stock Watchlist
                        </h3>
                        <button
                          type="button"
                          onClick={() => selectTab('alerts')}
                          className="text-xs font-semibold text-[#F15A24] hover:underline cursor-pointer"
                        >
                          View Alerts
                        </button>
                      </div>
                      {analytics.lowStockItems.length === 0 ? (
                        <div className="p-8 text-center text-sm text-[#777777]">
                          All 4 ingredient categories are stocked above threshold.
                        </div>
                      ) : (
                        <div className="divide-y divide-[#F4EDE3]">
                          {analytics.lowStockItems.slice(0, 5).map((item) => (
                            <div
                              key={item.id}
                              className="px-5 py-3 flex items-center justify-between gap-4 text-sm"
                            >
                              <div>
                                <p className="font-medium text-[#202020]">{item.name}</p>
                                <p className="text-xs text-[#D94B45] font-mono tabular-nums">
                                  {item.stock} {item.unit} left (min {item.threshold})
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleQuickStockDelta(item, 25)}
                                className="px-3 py-1 rounded bg-[#202020] text-white text-xs font-medium hover:bg-[#F15A24] transition-colors cursor-pointer"
                              >
                                +25 {item.unit}
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Overview Pizza Sales Leaderboard */}
                  <div className="bg-white border border-[#EDE3D8] rounded-xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-[#F4EDE3] flex items-center justify-between gap-4">
                      <div>
                        <h3 className="text-base font-semibold text-[#202020]">
                          Pizza Sales Analytics
                        </h3>
                        <p className="text-xs text-[#777777]">
                          {analytics.pizzaSalesAnalytics?.bestSellingPizza
                            ? `Best Seller: ${analytics.pizzaSalesAnalytics.bestSellingPizza.pizzaName} (${analytics.pizzaSalesAnalytics.bestSellingPizza.totalSold} sold)`
                            : 'Aggregated from verified paid orders'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => selectTab('reports')}
                        className="text-xs font-semibold text-[#F15A24] hover:underline cursor-pointer whitespace-nowrap"
                      >
                        Full Sales Analytics
                      </button>
                    </div>

                    {!analytics.pizzaSalesAnalytics?.rankings?.some((r) => r.totalSold > 0) ? (
                      <div className="p-8 text-center text-sm text-[#777777]">
                        No completed pizza sales recorded yet.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left">
                          <thead className="bg-[#FFF8F0] text-xs text-[#777777] border-b border-[#F4EDE3]">
                            <tr>
                              <th className="py-2.5 px-5 font-medium w-16">Rank</th>
                              <th className="py-2.5 px-5 font-medium">Pizza</th>
                              <th className="py-2.5 px-5 font-medium text-right">Units Sold</th>
                              <th className="py-2.5 px-5 font-medium text-right">Orders</th>
                              <th className="py-2.5 px-5 font-medium text-right">Revenue</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#F4EDE3]">
                            {analytics.pizzaSalesAnalytics.rankings.slice(0, 5).map((row) => (
                              <tr key={row.pizzaId} className="hover:bg-[#FFF8F0]">
                                <td className="py-2.5 px-5 font-mono tabular-nums font-semibold">
                                  #{row.rank}
                                </td>
                                <td className="py-2.5 px-5 font-medium text-[#202020]">
                                  {row.pizzaName}
                                </td>
                                <td className="py-2.5 px-5 text-right font-mono tabular-nums">
                                  {row.totalSold}
                                </td>
                                <td className="py-2.5 px-5 text-right font-mono tabular-nums text-[#777777]">
                                  {row.orderCount}
                                </td>
                                <td className="py-2.5 px-5 text-right font-mono tabular-nums font-semibold">
                                  ₹{row.totalRevenue.toLocaleString('en-IN')}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 2. ORDERS MANAGEMENT */}
              {activeTab === 'orders' && (
                <div className="space-y-5">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {(['all', ...FILTER_ORDER_STATUSES] as const).map((status) => (
                        <button
                          key={status}
                          type="button"
                          onClick={() => setOrderStatusFilter(status)}
                          className={`px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
                            orderStatusFilter === status
                              ? 'bg-[#202020] text-white'
                              : 'bg-white border border-[#EDE3D8] text-[#777777] hover:text-[#202020]'
                          }`}
                        >
                          {status === 'all' ? 'All Orders' : status}
                        </button>
                      ))}
                    </div>

                    <div className="relative">
                      <Search className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="search"
                        value={orderSearch}
                        onChange={(e) => setOrderSearch(e.target.value)}
                        placeholder="Search order # or customer..."
                        className="pl-9 pr-3 py-2 text-xs bg-white border border-[#EDE3D8] rounded-lg focus:outline-none focus:border-[#F15A24] w-full sm:w-64"
                      />
                    </div>
                  </div>

                  {filteredOrders.length === 0 ? (
                    <div className="bg-white border border-[#EDE3D8] rounded-xl p-10 text-center text-sm text-[#777777]">
                      No orders match this filter yet.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                      <div className="xl:col-span-7 bg-white border border-[#EDE3D8] rounded-xl overflow-hidden">
                        <div className="overflow-x-auto">
                          <table className="w-full text-sm text-left">
                            <thead className="bg-[#FFF8F0] text-xs text-[#777777] border-b border-[#F4EDE3]">
                              <tr>
                                <th className="py-3 px-4 font-medium">Order</th>
                                <th className="py-3 px-4 font-medium">Customer</th>
                                <th className="py-3 px-4 font-medium text-right">Total</th>
                                <th className="py-3 px-4 font-medium">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F4EDE3]">
                              {filteredOrders.map((order) => (
                                <tr
                                  key={order.id}
                                  onClick={() => setSelectedOrder(order)}
                                  className={`cursor-pointer hover:bg-[#FFF8F0] ${
                                    selectedOrder?.id === order.id ? 'bg-[#FFF3EC]' : ''
                                  }`}
                                >
                                  <td className="py-3 px-4">
                                    <p className="font-mono font-semibold text-[#202020]">
                                      {order.orderNumber}
                                    </p>
                                    <p className="text-xs text-[#777777]">
                                      {new Date(order.createdAt).toLocaleString()}
                                    </p>
                                  </td>
                                  <td className="py-3 px-4">
                                    <p className="font-medium text-[#202020]">
                                      {order.customerName}
                                    </p>
                                    <p className="text-xs text-[#777777]">{order.customerPhone}</p>
                                  </td>
                                  <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                                    ₹{order.totalAmount}
                                  </td>
                                  <td
                                    className="py-3 px-4"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    {order.status === 'Failed' ? (
                                      <span className="inline-block px-2.5 py-1 text-xs font-semibold text-[#D94B45] bg-[#FDF2F2] border border-[#F5C2C0] rounded-lg">
                                        Failed
                                      </span>
                                    ) : (
                                      <select
                                        value={order.status}
                                        onChange={(e) =>
                                          handleUpdateOrderStatus(
                                            order.id,
                                            e.target.value as OrderStatus
                                          )
                                        }
                                        aria-label={`Update status for ${order.orderNumber}`}
                                        className="px-2.5 py-1.5 text-xs font-medium border border-[#EDE3D8] rounded-lg bg-white text-[#202020]"
                                      >
                                        {ORDER_STATUSES.map((st) => (
                                          <option key={st} value={st}>
                                            {st}
                                          </option>
                                        ))}
                                      </select>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      <div className="xl:col-span-5 bg-white border border-[#EDE3D8] rounded-xl p-6">
                        {selectedOrder ? (
                          <div className="space-y-4">
                            <div className="pb-4 border-b border-[#F4EDE3] flex items-start justify-between">
                              <div>
                                <p className="font-mono text-lg font-bold text-[#202020]">
                                  {selectedOrder.orderNumber}
                                </p>
                                <p className="text-xs text-[#777777]">
                                  {selectedOrder.customerName} · {selectedOrder.customerEmail}
                                </p>
                              </div>
                              <span className="font-mono text-lg font-bold text-[#F15A24] tabular-nums">
                                ₹{selectedOrder.totalAmount}
                              </span>
                            </div>

                            <div className="text-xs text-[#777777] space-y-1">
                              <p>
                                <strong className="text-[#202020]">Phone:</strong>{' '}
                                {selectedOrder.customerPhone}
                              </p>
                              <p className="break-words">
                                <strong className="text-[#202020]">Address:</strong>{' '}
                                {selectedOrder.deliveryAddress}
                              </p>
                              {selectedOrder.notes && (
                                <p>
                                  <strong className="text-[#202020]">Kitchen Notes:</strong>{' '}
                                  {selectedOrder.notes}
                                </p>
                              )}
                              <p className="font-mono">
                                <strong className="font-sans text-[#202020]">Razorpay ID:</strong>{' '}
                                {selectedOrder.payment?.razorpayPaymentId || '—'} (
                                {selectedOrder.payment?.status || 'paid'})
                              </p>
                            </div>

                            <div className="pt-3 border-t border-[#F4EDE3] space-y-2">
                              <p className="text-xs font-semibold uppercase tracking-wider text-[#777777]">
                                Pizzas Ordered
                              </p>
                              {(Array.isArray(selectedOrder.items) ? selectedOrder.items : []).map(
                                (item, idx) => (
                                  <div key={idx} className="text-sm border-b border-[#FFF8F0] pb-2">
                                    <div className="flex justify-between font-medium text-[#202020]">
                                      <span>
                                        {item.quantity}x {item.name}
                                      </span>
                                      <span className="font-mono tabular-nums">
                                        ₹{item.lineTotal}
                                      </span>
                                    </div>
                                    {item.customization && (
                                      <p className="text-xs text-[#777777] mt-0.5">
                                        {item.customization.baseName} ·{' '}
                                        {item.customization.sauceName} ·{' '}
                                        {item.customization.cheeseName}
                                        {Array.isArray(item.customization.vegetableNames) &&
                                        item.customization.vegetableNames.length > 0
                                          ? ` · ${item.customization.vegetableNames.join(', ')}`
                                          : ''}
                                      </p>
                                    )}
                                  </div>
                                )
                              )}
                            </div>

                            <div className="pt-3 border-t border-[#F4EDE3]">
                              <p className="text-xs font-semibold uppercase tracking-wider text-[#777777] mb-2">
                                Advance Kitchen Status
                              </p>
                              {selectedOrder.status === 'Failed' ? (
                                <p className="text-xs text-[#D94B45] bg-[#FDF2F2] border border-[#F5C2C0] rounded-lg px-3 py-2">
                                  Payment failed for this attempt. Unpaid orders cannot enter kitchen fulfillment.
                                </p>
                              ) : (
                                <div className="grid grid-cols-2 gap-2">
                                  {ORDER_STATUSES.map((st) => (
                                    <button
                                      key={st}
                                      type="button"
                                      onClick={() => handleUpdateOrderStatus(selectedOrder.id, st)}
                                      className={`py-2 px-3 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                                        selectedOrder.status === st
                                          ? 'bg-[#F15A24] border-[#F15A24] text-white'
                                          : 'bg-white border-[#EDE3D8] text-[#202020] hover:border-[#202020]'
                                      }`}
                                    >
                                      {st}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        ) : (
                          <p className="text-sm text-[#777777] py-8 text-center">
                            Select an order row to inspect full pizza specifications and update
                            delivery status.
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* 3. CUSTOMER MANAGEMENT */}
              {activeTab === 'customers' && <CustomersPanel customers={customers} />}

              {/* 4. PIZZA MENU MANAGEMENT */}
              {activeTab === 'menu' && (
                <PizzaMenuPanel
                  adminToken={adminToken}
                  pizzas={pizzas}
                  inventory={inventory}
                  onRefresh={loadAllAdminData}
                  onCatalogMutated={onCatalogMutated}
                  onNotify={(msg) => setBannerMessage(msg)}
                />
              )}

              {/* 5. INVENTORY MANAGEMENT */}
              {activeTab === 'inventory' && (
                <div className="space-y-5">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-2">
                      {(['all', 'base', 'sauce', 'cheese', 'vegetable'] as const).map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setInvCategory(cat)}
                          className={`px-3.5 py-2 rounded-lg text-xs font-medium capitalize cursor-pointer whitespace-nowrap transition-colors ${
                            invCategory === cat
                              ? 'bg-[#202020] text-white'
                              : 'bg-white border border-[#EDE3D8] text-[#777777] hover:text-[#202020]'
                          }`}
                        >
                          {cat === 'all' ? 'All Categories' : `${cat}s`}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="relative">
                        <Search className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="search"
                          value={invSearch}
                          onChange={(e) => setInvSearch(e.target.value)}
                          placeholder="Filter ingredients..."
                          className="pl-9 pr-3 py-2 text-xs bg-white border border-[#EDE3D8] rounded-lg focus:outline-none focus:border-[#F15A24]"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={openCreateModal}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F15A24] text-white text-xs font-semibold hover:bg-[#D84915] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Add Ingredient</span>
                      </button>
                    </div>
                  </div>

                  {(showCreateForm || editingItem) && (
                    <form
                      onSubmit={handleSaveInventory}
                      className="bg-white border border-[#F15A24] rounded-xl p-6 space-y-4"
                    >
                      <h3 className="font-display text-lg font-bold text-[#202020]">
                        {editingItem ? `Edit ${editingItem.name}` : 'Add New Ingredient'}
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-[#202020] mb-1">
                            Name
                          </label>
                          <input
                            type="text"
                            required
                            value={formState.name}
                            onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                            className="w-full px-3 py-2 text-sm border border-[#EDE3D8] rounded-lg focus:outline-none focus:border-[#F15A24]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#202020] mb-1">
                            Category
                          </label>
                          <select
                            value={formState.category}
                            onChange={(e) =>
                              setFormState({
                                ...formState,
                                category: e.target.value as InventoryCategory,
                              })
                            }
                            className="w-full px-3 py-2 text-sm border border-[#EDE3D8] rounded-lg bg-white focus:outline-none focus:border-[#F15A24]"
                          >
                            <option value="base">Base</option>
                            <option value="sauce">Sauce</option>
                            <option value="cheese">Cheese</option>
                            <option value="vegetable">Vegetable</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#202020] mb-1">
                            Price (₹)
                          </label>
                          <input
                            type="number"
                            min={0}
                            required
                            value={formState.price}
                            onChange={(e) =>
                              setFormState({ ...formState, price: Number(e.target.value) })
                            }
                            className="w-full px-3 py-2 text-sm font-mono border border-[#EDE3D8] rounded-lg focus:outline-none focus:border-[#F15A24]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#202020] mb-1">
                            Stock Quantity
                          </label>
                          <input
                            type="number"
                            min={0}
                            required
                            value={formState.stock}
                            onChange={(e) =>
                              setFormState({ ...formState, stock: Number(e.target.value) })
                            }
                            className="w-full px-3 py-2 text-sm font-mono border border-[#EDE3D8] rounded-lg focus:outline-none focus:border-[#F15A24]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#202020] mb-1">
                            Alert Threshold
                          </label>
                          <input
                            type="number"
                            min={0}
                            required
                            value={formState.threshold}
                            onChange={(e) =>
                              setFormState({ ...formState, threshold: Number(e.target.value) })
                            }
                            className="w-full px-3 py-2 text-sm font-mono border border-[#EDE3D8] rounded-lg focus:outline-none focus:border-[#F15A24]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#202020] mb-1">
                            Unit
                          </label>
                          <input
                            type="text"
                            required
                            value={formState.unit}
                            onChange={(e) => setFormState({ ...formState, unit: e.target.value })}
                            className="w-full px-3 py-2 text-sm border border-[#EDE3D8] rounded-lg focus:outline-none focus:border-[#F15A24]"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-medium text-[#202020] mb-1">
                            Description
                          </label>
                          <input
                            type="text"
                            value={formState.description}
                            onChange={(e) =>
                              setFormState({ ...formState, description: e.target.value })
                            }
                            className="w-full px-3 py-2 text-sm border border-[#EDE3D8] rounded-lg focus:outline-none focus:border-[#F15A24]"
                          />
                        </div>
                      </div>
                      <div className="flex items-center justify-end gap-3 pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingItem(null);
                            setShowCreateForm(false);
                          }}
                          className="px-4 py-2 rounded-lg border border-[#EDE3D8] text-xs font-medium cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="px-5 py-2 rounded-lg bg-[#F15A24] hover:bg-[#D84915] text-white text-xs font-semibold cursor-pointer transition-colors"
                        >
                          Save Ingredient
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="bg-white border border-[#EDE3D8] rounded-xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-left">
                        <thead className="bg-[#FFF8F0] text-xs text-[#777777] border-b border-[#F4EDE3]">
                          <tr>
                            <th className="py-3 px-4 font-medium">Ingredient</th>
                            <th className="py-3 px-4 font-medium">Category</th>
                            <th className="py-3 px-4 font-medium text-right">Price</th>
                            <th className="py-3 px-4 font-medium text-right">Stock</th>
                            <th className="py-3 px-4 font-medium text-right">Threshold</th>
                            <th className="py-3 px-4 font-medium">Status</th>
                            <th className="py-3 px-4 font-medium text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F4EDE3]">
                          {filteredInventory.map((item) => {
                            const isLow = item.stock < item.threshold;
                            return (
                              <tr key={item.id} className="hover:bg-[#FFF8F0]">
                                <td className="py-3 px-4">
                                  <p className="font-medium text-[#202020]">{item.name}</p>
                                  <p className="text-xs text-[#777777] truncate max-w-xs">
                                    {item.description}
                                  </p>
                                </td>
                                <td className="py-3 px-4 capitalize text-[#777777]">
                                  {item.category}
                                </td>
                                <td className="py-3 px-4 text-right font-mono tabular-nums">
                                  ₹{item.price}
                                </td>
                                <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                                  {item.stock} {item.unit}
                                </td>
                                <td className="py-3 px-4 text-right font-mono tabular-nums text-[#777777]">
                                  {item.threshold}
                                </td>
                                <td className="py-3 px-4">
                                  {isLow ? (
                                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#D94B45]">
                                      <AlertTriangle className="w-3.5 h-3.5" />
                                      Low Stock
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#238B57]">
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      Nominal
                                    </span>
                                  )}
                                </td>
                                <td className="py-3 px-4 text-right">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => handleQuickStockDelta(item, 10)}
                                      className="px-2 py-1 text-xs font-mono border border-[#EDE3D8] rounded hover:border-[#202020] cursor-pointer"
                                    >
                                      +10
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleQuickStockDelta(item, -5)}
                                      className="px-2 py-1 text-xs font-mono border border-[#EDE3D8] rounded hover:border-[#202020] cursor-pointer"
                                    >
                                      -5
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openEditModal(item)}
                                      aria-label={`Edit ${item.name}`}
                                      className="p-1.5 text-[#777777] hover:text-[#202020] cursor-pointer"
                                    >
                                      <Pencil className="w-4 h-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteInventory(item)}
                                      aria-label={`Delete ${item.name}`}
                                      className="p-1.5 text-[#777777] hover:text-[#D94B45] cursor-pointer"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* 6. STOCK ALERTS */}
              {activeTab === 'alerts' && (
                <StockAlertsPanel
                  inventory={inventory}
                  checkingStock={checkingStock}
                  onRunLowStockCheck={handleRunLowStockCheck}
                  onQuickRestock={handleQuickStockDelta}
                />
              )}

              {/* 7. PAYMENT MANAGEMENT */}
              {activeTab === 'payments' && (
                <PaymentsPanel payments={payments} summary={paymentSummary} />
              )}

              {/* 8. REPORTS & ANALYTICS */}
              {activeTab === 'reports' && analytics && (
                <ReportsAnalyticsPanel
                  analytics={analytics}
                  orders={orders}
                  dateStart={analyticsStartDate}
                  dateEnd={analyticsEndDate}
                  loadingAnalytics={loadingSalesAnalytics}
                  onApplyDateRange={handleApplySalesDateRange}
                />
              )}

              {/* 9. EMAIL NOTIFICATIONS */}
              {activeTab === 'emails' && <EmailNotificationsPanel emailLogs={emailLogs} />}

              {/* 10. SETTINGS */}
              {activeTab === 'settings' && (
                <SettingsPanel
                  settings={settings}
                  health={health}
                  notifEmail={notifEmail}
                  setNotifEmail={setNotifEmail}
                  notifEnabled={notifEnabled}
                  setNotifEnabled={setNotifEnabled}
                  notifThreshold={notifThreshold}
                  setNotifThreshold={setNotifThreshold}
                  cronSchedule={cronSchedule}
                  setCronSchedule={setCronSchedule}
                  onSaveSettings={handleSaveNotificationSettings}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
