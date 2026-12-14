import { ArrowRight, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { apiRequest } from '../services/api';
import { AppRoute, OrderRecord, UserProfile } from '../types';

interface CartDrawerProps {
  onNavigate: (route: AppRoute) => void;
  onOrderCompleted: (order: OrderRecord) => void;
}

export function CartDrawer({ onNavigate, onOrderCompleted }: CartDrawerProps) {
  const { user, userToken, updateCustomerProfileState, refreshCustomer } = useAuth();
  const {
    items,
    isDrawerOpen,
    setDrawerOpen,
    updateQuantity,
    removeItem,
    clearCart,
    subtotal,
    tax,
    deliveryFee,
    totalAmount,
    toApiOrderPayload,
  } = useCart();

  const [step, setStep] = useState<'cart' | 'checkout'>('cart');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [saveAddressToProfile, setSaveAddressToProfile] = useState(false);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [loadingQuote, setLoadingQuote] = useState(false);

  const dirtyRef = useRef({ name: false, phone: false, address: false });
  const lastUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!user) {
      lastUserIdRef.current = null;
      dirtyRef.current = { name: false, phone: false, address: false };
      setCustomerName('');
      setCustomerPhone('');
      setDeliveryAddress('');
      setSaveAddressToProfile(false);
      setNotes('');
      return;
    }

    const savedAddress = (user.deliveryAddress || user.address || '').trim();
    if (lastUserIdRef.current !== user.id) {
      lastUserIdRef.current = user.id;
      dirtyRef.current = { name: false, phone: false, address: false };
      setCustomerName(user.name || '');
      setCustomerPhone(user.phone || '');
      setDeliveryAddress(savedAddress);
      setSaveAddressToProfile(!savedAddress);
    } else {
      if (!dirtyRef.current.name && user.name) {
        setCustomerName(user.name);
      }
      if (!dirtyRef.current.phone && user.phone) {
        setCustomerPhone(user.phone);
      }
      if (!dirtyRef.current.address && savedAddress) {
        setDeliveryAddress(savedAddress);
        setSaveAddressToProfile(false);
      }
    }
  }, [user]);

  useEffect(() => {
    if (!isDrawerOpen) {
      setStep('cart');
      setError('');
      dirtyRef.current = { name: false, phone: false, address: false };
      if (user) {
        const savedAddress = (user.deliveryAddress || user.address || '').trim();
        setCustomerName(user.name || '');
        setCustomerPhone(user.phone || '');
        setDeliveryAddress(savedAddress);
        setSaveAddressToProfile(!savedAddress);
      }
    }
  }, [isDrawerOpen, user]);

  if (!isDrawerOpen) return null;

  const handleProceedToCheckout = () => {
    setError('');
    if (!user || !userToken) {
      setDrawerOpen(false);
      onNavigate('login');
      return;
    }
    setStep('checkout');
    void refreshCustomer();
  };

  const openRealRazorpayCheckout = async (session: {
    razorpayOrderId: string;
    amountInPaise: number;
    keyId: string;
    totalRupees: number;
  }) => {
    const loadScript = () =>
      new Promise<boolean>((resolve) => {
        if ((window as any).Razorpay) {
          resolve(true);
          return;
        }
        const script = document.createElement('script');
        script.src = 'https://checkout.razorpay.com/v1/checkout.js';
        script.onload = () => resolve(true);
        script.onerror = () => resolve(false);
        document.body.appendChild(script);
      });

    const loaded = await loadScript();
    if (!loaded || !(window as any).Razorpay) {
      setLoadingQuote(false);
      setError('Failed to load Razorpay Checkout SDK. Check network connectivity and try again.');
      return;
    }

    let paymentHandled = false;

    const recordAttemptOutcome = async (
      outcome: 'failed' | 'cancelled',
      reason: string,
      paymentId = ''
    ) => {
      try {
        await apiRequest('/api/payment/record-failure', {
          method: 'POST',
          token: userToken,
          body: {
            items: toApiOrderPayload(),
            customerName: customerName.trim(),
            customerPhone: customerPhone.trim(),
            deliveryAddress: deliveryAddress.trim(),
            notes,
            razorpayOrderId: session.razorpayOrderId,
            razorpayPaymentId: paymentId,
            outcome,
            reason,
          },
        });
      } catch {
        // Non-blocking audit log attempt
      }
    };

    const rzp = new (window as any).Razorpay({
      key: session.keyId,
      amount: session.amountInPaise,
      currency: 'INR',
      name: 'PIZZA NOVA',
      description: 'Artisan Pizza Order (Test Mode)',
      order_id: session.razorpayOrderId,
      prefill: {
        name: customerName,
        email: user?.email || '',
        contact: customerPhone,
      },
      theme: { color: '#F15A24' },
      modal: {
        ondismiss: () => {
          if (!paymentHandled) {
            paymentHandled = true;
            void recordAttemptOutcome(
              'cancelled',
              'Customer closed Razorpay checkout before payment completion.'
            );
            setError('Payment was cancelled before completion. No order was confirmed.');
            setLoadingQuote(false);
          }
        },
      },
      handler: async (response: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        paymentHandled = true;
        try {
          const verified = await apiRequest<{ order?: OrderRecord; user?: UserProfile }>(
            '/api/payment/verify',
            {
              method: 'POST',
              token: userToken,
              body: {
                items: toApiOrderPayload(),
                customerName: customerName.trim(),
                customerPhone: customerPhone.trim(),
                deliveryAddress: deliveryAddress.trim(),
                saveAddressToProfile,
                notes,
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
              },
            }
          );
          if (!verified?.order?.id) {
            throw new Error('Order confirmation response was incomplete. Please refresh your dashboard.');
          }
          if (verified.user?.id) {
            updateCustomerProfileState(verified.user);
          } else {
            await refreshCustomer();
          }
          dirtyRef.current = { name: false, phone: false, address: false };
          clearCart();
          setDrawerOpen(false);
          onOrderCompleted(verified.order);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Payment signature verification failed.');
        } finally {
          setLoadingQuote(false);
        }
      },
    });
    rzp.on('payment.failed', (resp: any) => {
      paymentHandled = true;
      const failDesc = resp?.error?.description || 'Razorpay test payment failed.';
      const failedPayId = resp?.error?.metadata?.payment_id || '';
      void recordAttemptOutcome('failed', failDesc, failedPayId);
      setError(failDesc);
      setLoadingQuote(false);
    });
    rzp.open();
  };

  const handleStartPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanName = customerName.trim();
    const cleanPhone = customerPhone.trim();
    const cleanAddress = deliveryAddress.trim();

    if (cleanName.length < 2) {
      setError('Please enter a valid recipient name.');
      return;
    }
    if (cleanPhone.length < 7) {
      setError('Please enter a valid contact phone number.');
      return;
    }
    if (!cleanAddress) {
      setError('Please enter your delivery address before proceeding to payment.');
      return;
    }
    if (cleanAddress.length < 8) {
      setError('Please provide a complete delivery address (at least 8 characters).');
      return;
    }

    setLoadingQuote(true);

    try {
      if (saveAddressToProfile && userToken) {
        try {
          const profileRes = await apiRequest<{ user?: UserProfile }>('/api/auth/profile', {
            method: 'PATCH',
            token: userToken,
            body: {
              name: cleanName,
              phone: cleanPhone,
              deliveryAddress: cleanAddress,
              address: cleanAddress,
            },
          });
          if (profileRes?.user?.id) {
            updateCustomerProfileState(profileRes.user);
          }
        } catch {
          // Do not block checkout if background profile save fails; /api/payment/verify will retry
        }
      }

      const data = await apiRequest<{
        razorpayOrder?: {
          id: string;
          amount: number;
          keyId: string;
          mode: string;
        };
        quote?: {
          totalAmount: number;
        };
      }>('/api/payment/create-order', {
        method: 'POST',
        token: userToken,
        body: {
          items: toApiOrderPayload(),
          customerPhone: cleanPhone,
          deliveryAddress: cleanAddress,
        },
      });

      if (!data?.razorpayOrder?.id || data.razorpayOrder.mode !== 'razorpay_sdk_test') {
        throw new Error('Razorpay payment gateway is currently unavailable.');
      }

      const session = {
        razorpayOrderId: data.razorpayOrder.id,
        amountInPaise: data.razorpayOrder.amount,
        keyId: data.razorpayOrder.keyId,
        mode: data.razorpayOrder.mode,
        totalRupees: data.quote?.totalAmount ?? totalAmount,
      };

      await openRealRazorpayCheckout(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to initialize checkout.');
      setLoadingQuote(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex justify-end"
        role="dialog"
        aria-modal="true"
        aria-label="Order bag and checkout"
      >
        <div className="w-full max-w-md bg-[#FFF8F0] h-full flex flex-col border-l border-[#EDE3D8]">
          {/* Header */}
          <div className="px-6 py-4 border-b border-[#EDE3D8] bg-white flex items-center justify-between">
            <div>
              <h2 className="font-display text-xl font-bold text-[#202020]">
                {step === 'cart' ? 'Your Pizza Bag' : 'Order Summary & Delivery'}
              </h2>
              <p className="text-xs text-[#777777] mt-0.5">
                {items.length} item line(s) · Server-verified pricing
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close bag"
              className="p-2 rounded-lg text-[#777777] hover:bg-[#F4EDE3] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-6">
            {items.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-12">
                <ShoppingBag className="w-10 h-10 text-[#A8A29E] mb-3" />
                <p className="font-display text-lg font-semibold text-[#202020]">
                  Your bag is empty
                </p>
                <p className="text-sm text-[#777777] mt-1 max-w-xs">
                  Add a signature wood-fired pizza or customize your own in the builder.
                </p>
              </div>
            ) : step === 'cart' ? (
              <div className="space-y-4">
                {items.map((item) => (
                  <div
                    key={item.key}
                    className="bg-white border border-[#EDE3D8] rounded-xl p-4 flex flex-col gap-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-sm text-[#202020]">{item.name}</p>
                        <p className="text-xs text-[#777777] mt-0.5 leading-relaxed">
                          {item.subtitle}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeItem(item.key)}
                        aria-label={`Remove ${item.name}`}
                        className="text-[#A8A29E] hover:text-[#D94B45] p-1 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-[#F4EDE3]">
                      <div className="inline-flex items-center border border-[#EDE3D8] rounded-lg">
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.key, -1)}
                          aria-label="Decrease quantity"
                          className="p-1.5 text-[#202020] hover:bg-[#F4EDE3] cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-3 text-xs font-mono font-semibold tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.key, 1)}
                          aria-label="Increase quantity"
                          className="p-1.5 text-[#202020] hover:bg-[#F4EDE3] cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <span className="font-mono text-sm font-semibold text-[#202020] tabular-nums">
                        ₹{item.unitPrice * item.quantity}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <form id="checkout-form" onSubmit={handleStartPayment} className="space-y-4">
                <div className="bg-white border border-[#EDE3D8] rounded-xl p-4 space-y-2">
                  <p className="text-xs font-medium uppercase tracking-wider text-[#777777]">
                    Order Items
                  </p>
                  {items.map((item) => (
                    <div
                      key={item.key}
                      className="flex justify-between text-sm text-[#202020] gap-2"
                    >
                      <span className="truncate">
                        {item.quantity}x {item.name}
                      </span>
                      <span className="font-mono tabular-nums shrink-0">
                        ₹{item.unitPrice * item.quantity}
                      </span>
                    </div>
                  ))}
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#202020] mb-1">
                    Recipient Name
                  </label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => {
                      dirtyRef.current.name = true;
                      setCustomerName(e.target.value);
                    }}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#F15A24]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#202020] mb-1">
                    Contact Phone
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="+91 98765 43210"
                    value={customerPhone}
                    onChange={(e) => {
                      dirtyRef.current.phone = true;
                      setCustomerPhone(e.target.value);
                    }}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#F15A24]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#202020] mb-1">
                    Delivery Address
                  </label>
                  <textarea
                    required
                    rows={3}
                    placeholder="Flat / House No., Street, Landmark, City, PIN"
                    value={deliveryAddress}
                    onChange={(e) => {
                      dirtyRef.current.address = true;
                      setDeliveryAddress(e.target.value);
                    }}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#F15A24]"
                  />
                  <label className="mt-2 flex items-center gap-2 text-xs text-[#777777] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={saveAddressToProfile}
                      onChange={(e) => setSaveAddressToProfile(e.target.checked)}
                      className="w-4 h-4 rounded border-[#D6CFC5] accent-[#F15A24] cursor-pointer"
                    />
                    <span>Save this address to my profile</span>
                  </label>
                  {user && (user.deliveryAddress || user.address) ? (
                    <p className="mt-1 text-[11px] text-[#238B57]">
                      Auto-filled from your saved profile address.
                    </p>
                  ) : null}
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#202020] mb-1">
                    Kitchen Notes (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="Extra crispy, leave at door, etc."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D6CFC5] rounded-lg focus:outline-none focus:border-[#F15A24]"
                  />
                </div>

                {error && (
                  <p className="text-xs text-[#D94B45] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                    {error}
                  </p>
                )}
              </form>
            )}
          </div>

          {/* Footer Summary */}
          {items.length > 0 && (
            <div className="p-6 bg-white border-t border-[#EDE3D8] space-y-4">
              <div className="space-y-1.5 text-sm">
                <div className="flex justify-between text-[#777777]">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">₹{subtotal}</span>
                </div>
                <div className="flex justify-between text-[#777777]">
                  <span>GST (5%)</span>
                  <span className="font-mono tabular-nums">₹{tax}</span>
                </div>
                <div className="flex justify-between text-[#777777]">
                  <span>Delivery {subtotal >= 599 ? '(Free over ₹599)' : ''}</span>
                  <span className="font-mono tabular-nums">
                    {deliveryFee === 0 ? 'Free' : `₹${deliveryFee}`}
                  </span>
                </div>
                <div className="flex justify-between text-base font-bold text-[#202020] pt-2 border-t border-[#F4EDE3]">
                  <span>Total</span>
                  <span className="font-mono tabular-nums text-[#F15A24]">₹{totalAmount}</span>
                </div>
              </div>

              {step === 'cart' ? (
                <button
                  type="button"
                  onClick={handleProceedToCheckout}
                  className="w-full py-3 px-5 rounded-lg bg-[#F15A24] text-white font-semibold text-sm hover:bg-[#D84915] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>{user ? 'Review Order & Checkout' : 'Sign In to Checkout'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setStep('cart')}
                    className="px-4 py-3 rounded-lg border border-[#D6CFC5] text-sm font-medium text-[#202020] cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    form="checkout-form"
                    disabled={loadingQuote}
                    className="flex-1 py-3 px-5 rounded-lg bg-[#F15A24] text-white font-semibold text-sm hover:bg-[#D84915] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {loadingQuote ? 'Preparing Razorpay...' : `Pay ₹${totalAmount} (Test Mode)`}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
