import {
  AlertTriangle,
  Award,
  Calendar,
  CheckCircle2,
  Download,
  Mail,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AdminAnalyticsData,
  EmailLogEntry,
  InventoryItem,
  NotificationSettings,
  OrderRecord,
} from '../../types';

/* -------------------------------------------------------------------------- */
/* 6. STOCK ALERTS                                                            */
/* -------------------------------------------------------------------------- */
interface StockAlertsPanelProps {
  inventory: InventoryItem[];
  checkingStock: boolean;
  onRunLowStockCheck: () => void;
  onQuickRestock: (item: InventoryItem, delta: number) => void;
}

export function StockAlertsPanel({
  inventory,
  checkingStock,
  onRunLowStockCheck,
  onQuickRestock,
}: StockAlertsPanelProps) {
  const lowItems = inventory.filter((i) => i.stock < i.threshold);
  const nearItems = inventory.filter(
    (i) => i.stock >= i.threshold && i.stock <= Math.ceil(i.threshold * 1.25)
  );

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#EDE3D8] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-[#202020]">
            Kitchen Stock Threshold Monitor
          </h3>
          <p className="text-xs text-[#777777] mt-0.5">
            {lowItems.length} ingredient(s) below threshold · {nearItems.length} nearing reorder
            buffer
          </p>
        </div>
        <button
          type="button"
          disabled={checkingStock}
          onClick={onRunLowStockCheck}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#F15A24] text-white text-xs font-semibold hover:bg-[#D84915] transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
        >
          <Send className="w-3.5 h-3.5" />
          <span>{checkingStock ? 'Scanning & Dispatching...' : 'Run Low-Stock Alert Check'}</span>
        </button>
      </div>

      <div className="bg-white border border-[#EDE3D8] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#F4EDE3]">
          <h4 className="text-sm font-semibold text-[#202020]">Critical Low-Stock Items</h4>
        </div>
        {lowItems.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#777777]">
            <CheckCircle2 className="w-6 h-6 text-[#238B57] mx-auto mb-2" />
            All kitchen ingredients are stocked above their alert thresholds.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#FFF8F0] text-xs text-[#777777] border-b border-[#F4EDE3]">
                <tr>
                  <th className="py-3 px-4 font-medium">Ingredient</th>
                  <th className="py-3 px-4 font-medium">Category</th>
                  <th className="py-3 px-4 font-medium text-right">Current Stock</th>
                  <th className="py-3 px-4 font-medium text-right">Threshold</th>
                  <th className="py-3 px-4 font-medium">Severity</th>
                  <th className="py-3 px-4 font-medium text-right">Quick Restock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F4EDE3]">
                {lowItems.map((item) => {
                  const critical = item.stock === 0 || item.stock <= item.threshold * 0.4;
                  return (
                    <tr key={item.id} className="hover:bg-[#FFF8F0]">
                      <td className="py-3 px-4 font-medium text-[#202020]">{item.name}</td>
                      <td className="py-3 px-4 capitalize text-[#777777]">{item.category}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#D94B45]">
                        {item.stock} {item.unit}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#777777]">
                        {item.threshold}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold">
                        <span
                          className={`inline-flex items-center gap-1 ${
                            critical ? 'text-[#D94B45]' : 'text-[#E9A23B]'
                          }`}
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          {item.stock === 0 ? 'Out of Stock' : critical ? 'Critical' : 'Low'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onQuickRestock(item, 25)}
                            className="px-2.5 py-1 rounded bg-[#202020] text-white text-xs font-mono hover:bg-[#F15A24] transition-colors cursor-pointer"
                          >
                            +25
                          </button>
                          <button
                            type="button"
                            onClick={() => onQuickRestock(item, 50)}
                            className="px-2.5 py-1 rounded border border-[#EDE3D8] text-[#202020] text-xs font-mono hover:border-[#202020] cursor-pointer"
                          >
                            +50
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 8. REPORTS & ANALYTICS                                                     */
/* -------------------------------------------------------------------------- */
export function ReportsAnalyticsPanel({
  analytics,
  orders,
  dateStart,
  dateEnd,
  loadingAnalytics = false,
  onApplyDateRange,
}: {
  analytics: AdminAnalyticsData;
  orders: OrderRecord[];
  dateStart: string;
  dateEnd: string;
  loadingAnalytics?: boolean;
  onApplyDateRange: (startDate: string, endDate: string) => void;
}) {
  const [draftStart, setDraftStart] = useState(dateStart);
  const [draftEnd, setDraftEnd] = useState(dateEnd);

  useEffect(() => {
    setDraftStart(dateStart);
    setDraftEnd(dateEnd);
  }, [dateStart, dateEnd]);

  const applyPresetRange = (preset: 'all' | 'today' | '7d' | '30d') => {
    const today = new Date();
    const toYmd = (d: Date) => d.toISOString().slice(0, 10);
    if (preset === 'all') {
      setDraftStart('');
      setDraftEnd('');
      onApplyDateRange('', '');
      return;
    }
    const endStr = toYmd(today);
    if (preset === 'today') {
      setDraftStart(endStr);
      setDraftEnd(endStr);
      onApplyDateRange(endStr, endStr);
      return;
    }
    const daysBack = preset === '7d' ? 6 : 29;
    const startDt = new Date(today.getTime() - daysBack * 24 * 60 * 60 * 1000);
    const startStr = toYmd(startDt);
    setDraftStart(startStr);
    setDraftEnd(endStr);
    onApplyDateRange(startStr, endStr);
  };

  const handleExportCsv = () => {
    const header = [
      'Order Number',
      'Date',
      'Customer Name',
      'Customer Email',
      'Status',
      'Payment Status',
      'Subtotal',
      'Tax',
      'Delivery Fee',
      'Total Amount',
    ];
    const escapeCell = (val: string | number) =>
      `"${String(val).replace(/"/g, '""')}"`;

    const rows = orders.map((o) =>
      [
        o.orderNumber,
        o.createdAt,
        o.customerName,
        o.customerEmail,
        o.status,
        o.payment?.status || 'paid',
        o.subtotal,
        o.tax,
        o.deliveryFee,
        o.totalAmount,
      ]
        .map(escapeCell)
        .join(',')
    );

    const csv = [header.map(escapeCell).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pizzanova-orders-report-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const salesAnalytics = analytics.pizzaSalesAnalytics;
  const rankings = Array.isArray(salesAnalytics?.rankings) ? salesAnalytics.rankings : [];
  const bestSelling = salesAnalytics?.bestSellingPizza ?? null;
  const chartRankings = rankings.map((r) => ({
    name: r.pizzaName.length > 16 ? `${r.pizzaName.slice(0, 15)}…` : r.pizzaName,
    totalSold: r.totalSold,
    totalRevenue: r.totalRevenue,
  }));

  return (
    <div className="space-y-6">
      {/* Header + Export */}
      <div className="bg-white border border-[#EDE3D8] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-[#202020]">
            Pizza Sales Analytics & Revenue Reports
          </h3>
          <p className="text-xs text-[#777777] mt-0.5">
            Aggregated directly from verified paid orders (excluding cancelled, failed, and unpaid
            orders)
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          disabled={orders.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#202020] text-white text-xs font-semibold hover:bg-[#F15A24] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export Orders CSV</span>
        </button>
      </div>

      {/* Date-Range Filter Controls */}
      <div className="bg-white border border-[#EDE3D8] rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#202020]">
            <Calendar className="w-4 h-4 text-[#F15A24]" aria-hidden="true" />
            <span>Date-Range Filter</span>
            {(dateStart || dateEnd) && (
              <span className="text-xs font-mono font-normal text-[#777777]">
                ({dateStart || 'Start'} to {dateEnd || 'Today'})
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: 'All Time' },
                { id: 'today', label: 'Today' },
                { id: '7d', label: 'Last 7 Days' },
                { id: '30d', label: 'Last 30 Days' },
              ] as const
            ).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPresetRange(preset.id)}
                className="px-3 py-1.5 rounded-lg border border-[#EDE3D8] bg-[#FFF8F0] text-xs font-medium text-[#202020] hover:border-[#F15A24] hover:text-[#F15A24] transition-colors cursor-pointer whitespace-nowrap"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onApplyDateRange(draftStart, draftEnd);
          }}
          className="flex flex-col sm:flex-row sm:items-end gap-3 pt-2 border-t border-[#F4EDE3]"
        >
          <div className="flex-1 min-w-[150px]">
            <label htmlFor="sales-start-date" className="block text-xs text-[#777777] mb-1">
              From Date
            </label>
            <input
              id="sales-start-date"
              type="date"
              value={draftStart}
              onChange={(e) => setDraftStart(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[#FFF8F0] border border-[#EDE3D8] rounded-lg text-[#202020] focus:outline-none focus:border-[#F15A24]"
            />
          </div>
          <div className="flex-1 min-w-[150px]">
            <label htmlFor="sales-end-date" className="block text-xs text-[#777777] mb-1">
              To Date
            </label>
            <input
              id="sales-end-date"
              type="date"
              value={draftEnd}
              onChange={(e) => setDraftEnd(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[#FFF8F0] border border-[#EDE3D8] rounded-lg text-[#202020] focus:outline-none focus:border-[#F15A24]"
            />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="submit"
              disabled={loadingAnalytics}
              className="px-4 py-2 rounded-lg bg-[#F15A24] text-white text-xs font-semibold hover:bg-[#D84915] transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {loadingAnalytics ? 'Updating...' : 'Apply Filter'}
            </button>
            {(dateStart || dateEnd || draftStart || draftEnd) && (
              <button
                type="button"
                onClick={() => applyPresetRange('all')}
                className="px-3.5 py-2 rounded-lg border border-[#EDE3D8] text-xs font-medium text-[#777777] hover:text-[#202020] cursor-pointer whitespace-nowrap"
              >
                Reset
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Pizza Sales Analytics Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-[#EDE3D8] rounded-xl p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-[#777777] font-medium">Best-Selling Pizza</p>
            <Award className="w-4 h-4 text-[#E9A23B]" aria-hidden="true" />
          </div>
          <p className="text-base font-bold text-[#202020] truncate mt-1.5">
            {bestSelling ? bestSelling.pizzaName : 'No sales yet'}
          </p>
          <p className="text-xs text-[#777777] tabular-nums mt-1">
            {bestSelling
              ? `${bestSelling.totalSold} sold · ${bestSelling.orderCount} order(s)`
              : 'Awaiting paid orders'}
          </p>
        </div>

        <div className="bg-white border border-[#EDE3D8] rounded-xl p-5">
          <p className="text-xs text-[#777777] font-medium">Total Pizza Units Sold</p>
          <p className="font-mono text-2xl font-bold text-[#202020] tabular-nums mt-1.5">
            {salesAnalytics?.totalUnitsSold ?? 0}
          </p>
          <p className="text-xs text-[#777777] mt-1">Across catalog menu items</p>
        </div>

        <div className="bg-white border border-[#EDE3D8] rounded-xl p-5">
          <p className="text-xs text-[#777777] font-medium">Pizza Sales Revenue</p>
          <p className="font-mono text-2xl font-bold text-[#202020] tabular-nums mt-1.5">
            ₹{(salesAnalytics?.totalPizzaRevenue ?? 0).toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-[#777777] mt-1">Verified paid line totals</p>
        </div>

        <div className="bg-white border border-[#EDE3D8] rounded-xl p-5">
          <p className="text-xs text-[#777777] font-medium">Valid Paid Orders</p>
          <p className="font-mono text-2xl font-bold text-[#238B57] tabular-nums mt-1.5">
            {salesAnalytics?.paidOrdersCount ?? 0}
          </p>
          <p className="text-xs text-[#777777] mt-1">In selected date range</p>
        </div>
      </div>

      {/* Pizza Sales Ranking Table */}
      <div className="bg-white border border-[#EDE3D8] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#F4EDE3] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-[#202020]">Pizza Sales Analytics & Ranking</h4>
            <p className="text-xs text-[#777777] mt-0.5">
              Ranked by total units sold from highest to lowest
            </p>
          </div>
          {bestSelling && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E9A23B]">
              <Award className="w-3.5 h-3.5" aria-hidden="true" />
              Top Seller: {bestSelling.pizzaName}
            </span>
          )}
        </div>

        {rankings.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#777777]">
            No menu pizzas or completed pizza sales found for the selected range.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#FFF8F0] text-xs text-[#777777] border-b border-[#F4EDE3]">
                <tr>
                  <th className="py-3 px-5 font-medium w-20">Rank</th>
                  <th className="py-3 px-5 font-medium">Pizza Name</th>
                  <th className="py-3 px-5 font-medium">Category</th>
                  <th className="py-3 px-5 font-medium text-right">Units Sold</th>
                  <th className="py-3 px-5 font-medium text-right">Orders Containing Pizza</th>
                  <th className="py-3 px-5 font-medium text-right">Total Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F4EDE3]">
                {rankings.map((row) => {
                  const isLeader = bestSelling?.pizzaId === row.pizzaId && row.totalSold > 0;
                  return (
                    <tr key={row.pizzaId} className="hover:bg-[#FFF8F0]">
                      <td className="py-3 px-5 font-mono tabular-nums font-semibold text-[#202020]">
                        #{row.rank}
                      </td>
                      <td className="py-3 px-5">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-[#202020]">{row.pizzaName}</span>
                          {isLeader && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#E9A23B]">
                              <Award className="w-3.5 h-3.5" aria-hidden="true" />
                              Best Seller
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-5 text-xs text-[#777777]">{row.category}</td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums font-semibold text-[#202020]">
                        {row.totalSold}
                      </td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums text-[#777777]">
                        {row.orderCount}
                      </td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums font-semibold text-[#202020]">
                        ₹{row.totalRevenue.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Visual Breakdown Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#EDE3D8] rounded-xl p-5">
          <h4 className="text-sm font-semibold text-[#202020] mb-1">Units Sold by Pizza</h4>
          <p className="text-xs text-[#777777] mb-4">
            Paid order quantity comparison across signature pizzas
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartRankings}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F4EDE3" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#777777' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#777777' }} />
                <Tooltip />
                <Bar dataKey="totalSold" name="Units Sold" fill="#F15A24" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-[#EDE3D8] rounded-xl p-5">
          <h4 className="text-sm font-semibold text-[#202020] mb-1">Daily Order Count (7 Days)</h4>
          <p className="text-xs text-[#777777] mb-4">Verified paid orders placed per day</p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.revenueSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F4EDE3" />
                <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#777777' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#777777' }} />
                <Tooltip />
                <Bar dataKey="orders" fill="#202020" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="bg-white border border-[#EDE3D8] rounded-xl p-5">
        <h4 className="text-sm font-semibold text-[#202020] mb-1">Order Fulfillment Stages</h4>
        <p className="text-xs text-[#777777] mb-4">Live distribution across kitchen stages</p>
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={analytics.statusBreakdown}>
              <CartesianGrid strokeDasharray="3 3" stroke="#F4EDE3" />
              <XAxis dataKey="status" tick={{ fontSize: 11, fill: '#777777' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#777777' }} />
              <Tooltip />
              <Bar dataKey="count" fill="#E9A23B" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 9. EMAIL NOTIFICATIONS LOG                                                 */
/* -------------------------------------------------------------------------- */
export function EmailNotificationsPanel({ emailLogs }: { emailLogs: EmailLogEntry[] }) {
  const [typeFilter, setTypeFilter] = useState<'all' | EmailLogEntry['type']>('all');

  const filtered = useMemo(() => {
    return emailLogs.filter((l) => typeFilter === 'all' || l.type === typeFilter);
  }, [emailLogs, typeFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'all', label: 'All Emails' },
            { id: 'low-stock', label: 'Low-Stock Alerts' },
            { id: 'order', label: 'Order Receipts' },
            { id: 'verification', label: 'Email Verification' },
            { id: 'reset', label: 'Password Reset' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setTypeFilter(tab.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
              typeFilter === tab.id
                ? 'bg-[#202020] text-white'
                : 'bg-white border border-[#EDE3D8] text-[#777777] hover:text-[#202020]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="bg-white border border-[#EDE3D8] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#F4EDE3]">
          <h3 className="text-base font-semibold text-[#202020]">Dispatched Email Audit Log</h3>
          <p className="text-xs text-[#777777]">
            Nodemailer SMTP delivery records across kitchen alerts and customer auth/order flows
          </p>
        </div>

        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#777777]">
            <Mail className="w-7 h-7 mx-auto mb-2 text-[#777777]" />
            No email notification entries found for this filter.
          </div>
        ) : (
          <div className="divide-y divide-[#F4EDE3]">
            {filtered.map((log) => (
              <div key={log.id} className="p-4 sm:px-5 text-sm space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#202020]">{log.subject}</span>
                  <span
                    className={`font-mono text-xs uppercase ${
                      log.sentVia === 'failed' ? 'text-[#D94B45] font-semibold' : 'text-[#777777]'
                    }`}
                  >
                    {log.type} ·{' '}
                    {log.sentVia === 'smtp'
                      ? 'SMTP'
                      : log.sentVia === 'failed'
                      ? 'Failed'
                      : 'Outbox'}
                  </span>
                </div>
                <p className="text-xs text-[#777777]">
                  To: {log.to} · {new Date(log.createdAt).toLocaleString()}
                </p>
                <p className="text-xs text-[#777777]">{log.summary}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 10. SETTINGS                                                               */
/* -------------------------------------------------------------------------- */
export interface SystemHealthInfo {
  dbMode: string;
  dbNotice?: string | null;
  razorpayMode: string;
  razorpayNotice?: string | null;
  smtpConfigured: boolean;
  smtpNotice?: string | null;
}

interface SettingsPanelProps {
  settings: NotificationSettings | null;
  health: SystemHealthInfo | null;
  notifEmail: string;
  setNotifEmail: (val: string) => void;
  notifEnabled: boolean;
  setNotifEnabled: (val: boolean) => void;
  notifThreshold: number;
  setNotifThreshold: (val: number) => void;
  cronSchedule: string;
  setCronSchedule: (val: string) => void;
  onSaveSettings: (e: React.FormEvent) => void;
}

export function SettingsPanel({
  settings,
  health,
  notifEmail,
  setNotifEmail,
  notifEnabled,
  setNotifEnabled,
  notifThreshold,
  setNotifThreshold,
  cronSchedule,
  setCronSchedule,
  onSaveSettings,
}: SettingsPanelProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <form
        onSubmit={onSaveSettings}
        className="lg:col-span-7 bg-white border border-[#EDE3D8] rounded-xl p-6 space-y-4"
      >
        <div>
          <h3 className="font-display text-xl font-bold text-[#202020]">
            Kitchen Alert & Cron Settings
          </h3>
          <p className="text-xs text-[#777777] mt-0.5">
            Configure low-stock threshold alerts and scheduled inventory scans.
          </p>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#202020] mb-1">
            Admin Alert Email
          </label>
          <input
            type="email"
            required
            value={notifEmail}
            onChange={(e) => setNotifEmail(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm border border-[#EDE3D8] rounded-lg focus:outline-none focus:border-[#F15A24]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#202020] mb-1">
              Default Stock Threshold
            </label>
            <input
              type="number"
              min={1}
              required
              value={notifThreshold}
              onChange={(e) => setNotifThreshold(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#EDE3D8] rounded-lg focus:outline-none focus:border-[#F15A24]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#202020] mb-1">
              Cron Schedule Expression
            </label>
            <input
              type="text"
              required
              value={cronSchedule}
              onChange={(e) => setCronSchedule(e.target.value)}
              placeholder="0 * * * *"
              className="w-full px-3.5 py-2.5 text-sm font-mono border border-[#EDE3D8] rounded-lg focus:outline-none focus:border-[#F15A24]"
            />
          </div>
        </div>

        <label className="flex items-center gap-2.5 text-sm text-[#202020] cursor-pointer">
          <input
            type="checkbox"
            checked={notifEnabled}
            onChange={(e) => setNotifEnabled(e.target.checked)}
            className="w-4 h-4 accent-[#F15A24]"
          />
          <span>Enable automated low-stock email notifications</span>
        </label>

        {settings?.lastCheckedAt && (
          <p className="text-xs text-[#777777]">
            Last cron scan: {new Date(settings.lastCheckedAt).toLocaleString()}
          </p>
        )}

        <button
          type="submit"
          className="px-5 py-2.5 rounded-lg bg-[#202020] text-white text-xs font-semibold hover:bg-[#F15A24] transition-colors cursor-pointer"
        >
          Save Configuration
        </button>
      </form>

      <div className="lg:col-span-5 bg-white border border-[#EDE3D8] rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#F15A24]" />
          <h3 className="font-semibold text-[#202020]">Live Runtime Configuration</h3>
        </div>

        <div className="space-y-3 text-xs">
          <div className="flex items-center justify-between py-2 border-b border-[#F4EDE3]">
            <span className="text-[#777777]">Database Engine</span>
            <span className="font-mono font-semibold text-[#202020]">
              {health?.dbMode || 'checking...'}
            </span>
          </div>
          <div className="flex items-center justify-between py-2 border-b border-[#F4EDE3]">
            <span className="text-[#777777]">SMTP Transport</span>
            <span
              className={`font-mono font-semibold ${
                health?.smtpConfigured ? 'text-[#238B57]' : 'text-[#E9A23B]'
              }`}
            >
              {health?.smtpConfigured ? 'Verified' : 'Attention Required'}
            </span>
          </div>
          <div className="flex items-center justify-between py-2 border-b border-[#F4EDE3]">
            <span className="text-[#777777]">Payment Gateway</span>
            <span
              className={`font-mono font-semibold ${
                health?.razorpayMode === 'sdk_test' ? 'text-[#202020]' : 'text-[#D94B45]'
              }`}
            >
              {health?.razorpayMode === 'sdk_test' ? 'Razorpay Test SDK' : 'Unavailable'}
            </span>
          </div>
          <div className="flex items-center justify-between py-2">
            <span className="text-[#777777]">Authorization Model</span>
            <span className="font-mono font-semibold text-[#202020]">JWT RBAC (Admin)</span>
          </div>
        </div>

        {(health?.dbNotice || health?.smtpNotice || health?.razorpayNotice) && (
          <div className="bg-[#FFF8F0] border border-[#EDE3D8] rounded-lg p-3 text-xs text-[#777777] space-y-1">
            {health?.dbNotice && <p>DB: {health.dbNotice}</p>}
            {health?.smtpNotice && <p>SMTP: {health.smtpNotice}</p>}
            {health?.razorpayNotice && <p>Razorpay: {health.razorpayNotice}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
