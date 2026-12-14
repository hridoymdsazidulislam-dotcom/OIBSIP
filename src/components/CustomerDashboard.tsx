import {
  CheckCircle2,
  ChefHat,
  Clock,
  CreditCard,
  LogOut,
  MapPin,
  PackageCheck,
  RefreshCw,
  ShieldCheck,
  Truck,
  User,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';
import { AppRoute, OrderRecord, OrderStatus, UserProfile } from '../types';

interface CustomerDashboardProps {
  onNavigate: (route: AppRoute) => void;
  highlightedOrderId?: string | null;
  initialTab?: 'orders' | 'payments' | 'profile';
}

const TIMELINE_STEPS: { status: OrderStatus; label: string; icon: typeof Clock }[] = [
  { status: 'Order Received', label: 'Order Received', icon: Clock },
  { status: 'In Kitchen', label: 'In Kitchen', icon: ChefHat },
  { status: 'Sent to Delivery', label: 'Sent to Delivery', icon: Truck },
  { status: 'Delivered', label: 'Delivered', icon: PackageCheck },
];

export function CustomerDashboard({
  onNavigate,
  highlightedOrderId,
  initialTab = 'orders',
}: CustomerDashboardProps) {
  const { user, userToken, logoutCustomer, updateCustomerProfileState, subscribeOrderUpdates } =
    useAuth();
  const [activeTab, setActiveTab] = useState<'orders' | 'payments' | 'profile'>(initialTab);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Profile editor state
  const [profileName, setProfileName] = useState(user?.name || '');
  const [profilePhone, setProfilePhone] = useState(user?.phone || '');
  const [profileAddress, setProfileAddress] = useState(
    user?.deliveryAddress || user?.address || ''
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState('');
  const [profileError, setProfileError] = useState('');

  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState('');
  const [passwordError, setPasswordError] = useState('');

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (user) {
      setProfileName(user.name || '');
      setProfilePhone(user.phone || '');
      setProfileAddress(user.deliveryAddress || user.address || '');
    }
  }, [user]);

  const fetchOrders = useCallback(async () => {
    if (!userToken) return;
    try {
      const data = await apiRequest<{ orders?: OrderRecord[] }>('/api/orders/my', {
        token: userToken,
      });
      setOrders(Array.isArray(data?.orders) ? data.orders : []);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your orders.');
    } finally {
      setLoading(false);
    }
  }, [userToken]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  // Real-time Socket.IO subscription + polling fallback every 10s
  useEffect(() => {
    const unsubscribe = subscribeOrderUpdates((updatedOrder) => {
      if (!updatedOrder?.id) return;
      setOrders((prev) => {
        const list = Array.isArray(prev) ? prev.filter((o) => Boolean(o?.id)) : [];
        const exists = list.some((o) => o.id === updatedOrder.id);
        if (exists) {
          return list.map((o) => (o.id === updatedOrder.id ? updatedOrder : o));
        }
        return [updatedOrder, ...list];
      });
    });

    const timer = setInterval(fetchOrders, 10000);
    return () => {
      unsubscribe();
      clearInterval(timer);
    };
  }, [subscribeOrderUpdates, fetchOrders]);

  if (!user || !userToken) {
    return (
      <section className="py-16 px-4 text-center">
        <p className="text-[#777777] mb-4">Please sign in to view your customer portal.</p>
        <button
          type="button"
          onClick={() => onNavigate('login')}
          className="px-5 py-2.5 rounded-lg bg-[#F15A24] hover:bg-[#D84915] text-white font-semibold text-sm cursor-pointer transition-colors"
        >
          Go to Sign In
        </button>
      </section>
    );
  }

  const getStepIndex = (status: OrderStatus) =>
    TIMELINE_STEPS.findIndex((s) => s.status === status);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileNotice('');
    setProfileError('');

    if (profileName.trim().length < 2) {
      setProfileError('Name must be at least 2 characters.');
      return;
    }

    if ((user.deliveryAddress || user.address || '').trim() && !profileAddress.trim()) {
      setProfileError('Delivery address cannot be empty. Enter your updated delivery address.');
      return;
    }

    setSavingProfile(true);
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/auth/profile', {
        method: 'PATCH',
        token: userToken,
        body: {
          name: profileName.trim(),
          phone: profilePhone.trim(),
          deliveryAddress: profileAddress.trim(),
          address: profileAddress.trim(),
        },
      });
      if (res?.user) {
        updateCustomerProfileState(res.user);
      }
      setProfileNotice('Profile and default delivery address saved to your account.');
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Could not update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordNotice('');
    setPasswordError('');
    if (newPasswordInput.trim().length < 6) {
      setPasswordError('Password must be at least 6 characters long.');
      return;
    }
    setSavingPassword(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/set-password', {
        method: 'POST',
        token: userToken,
        body: { newPassword: newPasswordInput },
      });
      setNewPasswordInput('');
      setPasswordNotice(
        res?.message || 'Password updated! You can now sign in with email and password.'
      );
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : 'Could not update password.');
    } finally {
      setSavingPassword(false);
    }
  };

  const validOrders = (Array.isArray(orders) ? orders : []).filter((o) => Boolean(o?.id));

  return (
    <section className="py-10 sm:py-14">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 space-y-6">
        {/* Header Bar */}
        <div className="bg-white border border-[#EDE3D8] rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-[#F15A24]">
              Customer Portal · {user.isVerified ? 'Verified Account' : 'Verification Pending'}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#202020] mt-1">
              Welcome back, {user.name}
            </h1>
            <p className="text-sm text-[#777777] mt-1">
              {user.email}
              {user.phone ? ` · ${user.phone}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={fetchOrders}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#EDE3D8] text-sm font-medium text-[#202020] hover:border-[#202020] cursor-pointer whitespace-nowrap transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('builder')}
              className="px-4 py-2 rounded-lg bg-[#F15A24] text-white text-sm font-semibold hover:bg-[#D84915] cursor-pointer whitespace-nowrap transition-colors"
            >
              Build New Pizza
            </button>
            <button
              type="button"
              onClick={() => {
                logoutCustomer();
                onNavigate('home');
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#EDE3D8] text-sm font-medium text-[#777777] hover:text-[#D94B45] cursor-pointer whitespace-nowrap transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {/* Customer Portal Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[#EDE3D8] pb-3">
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium cursor-pointer whitespace-nowrap transition-colors ${
              activeTab === 'orders'
                ? 'bg-[#202020] text-white'
                : 'bg-white border border-[#EDE3D8] text-[#777777] hover:text-[#202020]'
            }`}
          >
            <Truck className="w-4 h-4" />
            <span>Live Order Tracking ({validOrders.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('payments')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium cursor-pointer whitespace-nowrap transition-colors ${
              activeTab === 'payments'
                ? 'bg-[#202020] text-white'
                : 'bg-white border border-[#EDE3D8] text-[#777777] hover:text-[#202020]'
            }`}
          >
            <CreditCard className="w-4 h-4" />
            <span>Payment History</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium cursor-pointer whitespace-nowrap transition-colors ${
              activeTab === 'profile'
                ? 'bg-[#202020] text-white'
                : 'bg-white border border-[#EDE3D8] text-[#777777] hover:text-[#202020]'
            }`}
          >
            <User className="w-4 h-4" />
            <span>My Profile & Saved Address</span>
          </button>
        </div>

        {error && (
          <div className="bg-[#FDF2F2] border border-[#F5C2C0] text-[#D94B45] text-sm rounded-xl p-4">
            {error}
          </div>
        )}

        {/* TAB 1: LIVE ORDER TRACKING & HISTORY */}
        {activeTab === 'orders' && (
          <div>
            <h2 className="font-display text-2xl font-bold text-[#202020] mb-4">
              Live Order Tracking & History
            </h2>

            {loading ? (
              <div className="bg-white border border-[#EDE3D8] rounded-2xl p-10 text-center text-[#777777]">
                Loading your orders...
              </div>
            ) : validOrders.length === 0 ? (
              <div className="bg-white border border-[#EDE3D8] rounded-2xl p-12 text-center">
                <p className="font-display text-xl font-semibold text-[#202020]">No orders yet</p>
                <p className="text-sm text-[#777777] mt-2 mb-6">
                  Explore our signature menu or design your own pizza to see live kitchen tracking
                  here.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('home')}
                  className="px-5 py-2.5 rounded-lg bg-[#202020] text-white text-sm font-semibold hover:bg-[#F15A24] transition-colors cursor-pointer"
                >
                  Browse Menu
                </button>
              </div>
            ) : (
              <div className="space-y-6">
                {validOrders.map((order) => {
                  const activeIndex = getStepIndex(order.status);
                  const isHighlighted = highlightedOrderId === order.id;
                  const orderItems = Array.isArray(order.items) ? order.items : [];

                  return (
                    <article
                      key={order.id}
                      className={`bg-white rounded-2xl border p-6 sm:p-7 ${
                        isHighlighted ? 'border-[#F15A24]' : 'border-[#EDE3D8]'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#F4EDE3]">
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[#777777]">
                            <span className="font-mono font-semibold text-[#202020]">
                              {order.orderNumber}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{new Date(order.createdAt).toLocaleString()}</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {order.status === 'Cancelled'
                                ? 'Order Cancelled'
                                : order.status === 'Failed' || order.payment?.status === 'failed'
                                ? 'Payment Failed'
                                : order.payment?.status === 'paid'
                                ? 'Razorpay Verified'
                                : 'Payment Pending'}
                            </span>
                          </div>
                          <p className="text-sm text-[#777777] mt-1">
                            Delivering to:{' '}
                            <span className="text-[#202020]">{order.deliveryAddress}</span>
                          </p>
                        </div>

                        <div className="text-left sm:text-right">
                          <p className="font-mono text-xl font-bold text-[#202020] tabular-nums">
                            ₹{order.totalAmount}
                          </p>
                          <p
                            className={`text-xs font-semibold mt-0.5 ${
                              order.status === 'Cancelled' || order.status === 'Failed'
                                ? 'text-[#D94B45]'
                                : 'text-[#F15A24]'
                            }`}
                          >
                            Current Stage: {order.status}
                          </p>
                        </div>
                      </div>

                      {/* 4-Stage Live Timeline or Cancellation / Payment Failure Notice */}
                      <div className="py-6 border-b border-[#F4EDE3]">
                        {order.status === 'Cancelled' || order.status === 'Failed' ? (
                          <div className="rounded-xl bg-[#FDF2F2] border border-[#F5C2C0] px-4 py-3.5 text-sm text-[#D94B45]">
                            <p className="font-semibold">
                              {order.status === 'Cancelled'
                                ? 'This order was cancelled and will not be prepared.'
                                : 'Payment was not completed for this order.'}
                            </p>
                            {Array.isArray(order.statusHistory) && order.statusHistory.length > 0 && (
                              <p className="text-xs text-[#777777] mt-1">
                                {order.statusHistory[order.statusHistory.length - 1]?.note}
                              </p>
                            )}
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                            {TIMELINE_STEPS.map((step, idx) => {
                              const Icon = step.icon;
                              const completed = idx <= activeIndex;
                              const isCurrent = idx === activeIndex;
                              return (
                                <div
                                  key={step.status}
                                  className={`rounded-xl p-3.5 border ${
                                    isCurrent
                                      ? 'bg-[#FFF3EC] border-[#F15A24]'
                                      : completed
                                      ? 'bg-[#FFF8F0] border-[#EDE3D8]'
                                      : 'bg-white border-[#F4EDE3] opacity-55'
                                  }`}
                                >
                                  <div className="flex items-center justify-between mb-2">
                                    <Icon
                                      className={`w-4 h-4 ${
                                        completed ? 'text-[#F15A24]' : 'text-[#777777]'
                                      }`}
                                    />
                                    {completed && (
                                      <CheckCircle2 className="w-4 h-4 text-[#238B57]" />
                                    )}
                                  </div>
                                  <p className="text-xs font-semibold text-[#202020]">{step.label}</p>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Items & Breakdown */}
                      <div className="pt-5 grid grid-cols-1 lg:grid-cols-12 gap-6 text-sm">
                        <div className="lg:col-span-8 space-y-2.5">
                          <p className="text-xs font-medium uppercase tracking-wider text-[#777777]">
                            Order Items
                          </p>
                          {orderItems.map((item, idx) => {
                            const vegetableNames = Array.isArray(item.customization?.vegetableNames)
                              ? item.customization.vegetableNames
                              : [];
                            return (
                              <div
                                key={idx}
                                className="flex items-start justify-between gap-4 py-1.5 border-b border-[#FFF8F0]"
                              >
                                <div>
                                  <p className="font-medium text-[#202020]">
                                    {item.quantity}x {item.name}
                                  </p>
                                  {item.customization && (
                                    <p className="text-xs text-[#777777] mt-0.5">
                                      {item.customization.baseName} ·{' '}
                                      {item.customization.sauceName} ·{' '}
                                      {item.customization.cheeseName}
                                      {vegetableNames.length > 0
                                        ? ` · ${vegetableNames.join(', ')}`
                                        : ''}
                                    </p>
                                  )}
                                </div>
                                <span className="font-mono tabular-nums text-[#202020]">
                                  ₹{item.lineTotal}
                                </span>
                              </div>
                            );
                          })}
                        </div>

                        <div className="lg:col-span-4 bg-[#FFF8F0] border border-[#EDE3D8] rounded-xl p-4 space-y-1.5 text-xs">
                          <div className="flex justify-between text-[#777777]">
                            <span>Subtotal</span>
                            <span className="font-mono tabular-nums">₹{order.subtotal}</span>
                          </div>
                          <div className="flex justify-between text-[#777777]">
                            <span>GST (5%)</span>
                            <span className="font-mono tabular-nums">₹{order.tax}</span>
                          </div>
                          <div className="flex justify-between text-[#777777]">
                            <span>Delivery</span>
                            <span className="font-mono tabular-nums">
                              {order.deliveryFee === 0 ? 'Free' : `₹${order.deliveryFee}`}
                            </span>
                          </div>
                          <div className="flex justify-between font-semibold text-[#202020] pt-2 border-t border-[#EDE3D8]">
                            <span>{order.payment?.status === 'paid' ? 'Paid Total' : 'Order Total'}</span>
                            <span className="font-mono tabular-nums">₹{order.totalAmount}</span>
                          </div>
                          <p className="text-[11px] text-[#777777] pt-1 font-mono truncate">
                            Ref:{' '}
                            {order.payment?.razorpayPaymentId ||
                              (order.payment?.status === 'paid'
                                ? 'Confirmed'
                                : order.payment?.razorpayOrderId || 'Unpaid')}
                          </p>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: PAYMENT HISTORY */}
        {activeTab === 'payments' && (
          <div className="bg-white border border-[#EDE3D8] rounded-2xl overflow-hidden">
            <div className="px-6 py-5 border-b border-[#F4EDE3]">
              <h2 className="font-display text-xl font-bold text-[#202020]">Payment History</h2>
              <p className="text-xs text-[#777777] mt-0.5">
                Verified Razorpay transactions across your pizza orders
              </p>
            </div>
            {validOrders.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#777777]">
                No completed payments recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#FFF8F0] text-xs text-[#777777] border-b border-[#F4EDE3]">
                    <tr>
                      <th className="py-3 px-5 font-medium">Order</th>
                      <th className="py-3 px-5 font-medium">Date</th>
                      <th className="py-3 px-5 font-medium">Payment Ref</th>
                      <th className="py-3 px-5 font-medium">Status</th>
                      <th className="py-3 px-5 font-medium text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F4EDE3]">
                    {validOrders.map((order) => (
                      <tr key={order.id} className="hover:bg-[#FFF8F0]">
                        <td className="py-3.5 px-5 font-mono font-semibold text-[#202020]">
                          {order.orderNumber}
                        </td>
                        <td className="py-3.5 px-5 text-xs text-[#777777]">
                          {new Date(order.createdAt).toLocaleString()}
                        </td>
                        <td className="py-3.5 px-5 font-mono text-xs text-[#777777]">
                          {order.payment?.razorpayPaymentId || '—'}
                        </td>
                        <td className="py-3.5 px-5 text-xs font-semibold uppercase">
                          <span
                            className={
                              order.payment?.status === 'failed' || order.status === 'Failed'
                                ? 'text-[#D94B45]'
                                : order.payment?.status === 'paid'
                                ? 'text-[#238B57]'
                                : 'text-[#E9A23B]'
                            }
                          >
                            {order.payment?.status || 'pending'}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono font-semibold tabular-nums text-[#202020]">
                          ₹{order.totalAmount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: PROFILE & SAVED DELIVERY ADDRESS */}
        {activeTab === 'profile' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleSaveProfile}
              className="lg:col-span-7 bg-white border border-[#EDE3D8] rounded-2xl p-6 sm:p-7 space-y-4"
            >
              <div>
                <h2 className="font-display text-xl font-bold text-[#202020]">
                  Account Details & Delivery Address
                </h2>
                <p className="text-xs text-[#777777] mt-0.5">
                  Saved details auto-populate during checkout for faster ordering.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#202020] mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#EDE3D8] rounded-lg focus:outline-none focus:border-[#F15A24]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#202020] mb-1">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={profilePhone}
                    onChange={(e) => setProfilePhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#EDE3D8] rounded-lg focus:outline-none focus:border-[#F15A24]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#202020] mb-1">
                  Default Delivery Address
                </label>
                <textarea
                  rows={3}
                  value={profileAddress}
                  onChange={(e) => setProfileAddress(e.target.value)}
                  placeholder="Apartment, street, landmark, city, pincode"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#EDE3D8] rounded-lg focus:outline-none focus:border-[#F15A24]"
                />
              </div>

              {profileNotice && (
                <div className="text-xs text-[#238B57] bg-[#F1FAF5] border border-[#BFE5D1] rounded-lg p-3">
                  {profileNotice}
                </div>
              )}
              {profileError && (
                <div className="text-xs text-[#D94B45] bg-[#FDF2F2] border border-[#F5C2C0] rounded-lg p-3">
                  {profileError}
                </div>
              )}

              <button
                type="submit"
                disabled={savingProfile}
                className="px-5 py-2.5 rounded-lg bg-[#F15A24] text-white text-sm font-semibold hover:bg-[#D84915] transition-colors cursor-pointer disabled:opacity-60"
              >
                {savingProfile ? 'Saving Changes...' : 'Save Profile'}
              </button>
            </form>

            <div className="lg:col-span-5 bg-white border border-[#EDE3D8] rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-[#238B57]" />
                <h3 className="font-semibold text-[#202020]">Verification & Security</h3>
              </div>
              <div className="text-sm space-y-2 text-[#777777]">
                <p>
                  <span className="text-xs uppercase tracking-wider text-[#777777] block">
                    Email Verification
                  </span>
                  <span className="font-medium text-[#202020]">
                    {user.isVerified ? 'Verified via SMTP / OAuth' : 'Verification Required'}
                  </span>
                </p>
                <p>
                  <span className="text-xs uppercase tracking-wider text-[#777777] block">
                    Account Role
                  </span>
                  <span className="font-mono text-xs text-[#202020]">customer</span>
                </p>
                <p>
                  <span className="text-xs uppercase tracking-wider text-[#777777] block">
                    Active Saved Address
                  </span>
                  <span className="inline-flex items-start gap-1.5 text-xs text-[#202020] mt-0.5">
                    <MapPin className="w-3.5 h-3.5 text-[#F15A24] shrink-0 mt-0.5" />
                    <span>{user.deliveryAddress || user.address || 'No saved address yet'}</span>
                  </span>
                </p>
              </div>

              <form
                onSubmit={handleSetPassword}
                className="pt-4 border-t border-[#F4EDE3] space-y-3"
              >
                <div>
                  <h4 className="text-sm font-semibold text-[#202020]">
                    Email &amp; Password Sign-In
                  </h4>
                  <p className="text-xs text-[#777777] mt-0.5">
                    Set or update a password for {user.email} so you can sign in directly with
                    email and password.
                  </p>
                </div>
                <input
                  type="password"
                  minLength={6}
                  required
                  autoComplete="new-password"
                  value={newPasswordInput}
                  onChange={(e) => setNewPasswordInput(e.target.value)}
                  placeholder="New password (min 6 characters)"
                  className="w-full px-3.5 py-2 text-sm border border-[#EDE3D8] rounded-lg focus:outline-none focus:border-[#F15A24]"
                />
                {passwordNotice && (
                  <p className="text-xs text-[#238B57] bg-[#F1FAF5] border border-[#BFE5D1] rounded-lg p-2.5">
                    {passwordNotice}
                  </p>
                )}
                {passwordError && (
                  <p className="text-xs text-[#D94B45] bg-[#FDF2F2] border border-[#F5C2C0] rounded-lg p-2.5">
                    {passwordError}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={savingPassword}
                  className="px-4 py-2 rounded-lg bg-[#202020] text-white text-xs font-semibold hover:bg-[#3A3A3A] transition-colors cursor-pointer disabled:opacity-60"
                >
                  {savingPassword ? 'Saving Password...' : 'Save Login Password'}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
