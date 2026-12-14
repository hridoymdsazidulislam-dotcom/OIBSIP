import crypto from 'crypto';
import type { Response } from 'express';
import { env } from '../config/env.ts';
import type { AuthenticatedRequest } from '../middleware/authMiddleware.ts';
import { dataService } from '../services/dataService.ts';
import { sendEmail } from '../services/emailService.ts';
import {
  createRazorpayTestOrder,
  verifyRazorpaySignature,
} from '../services/razorpayService.ts';
import {
  emitCatalogSalesUpdated,
  emitInventoryUpdated,
  emitOrderCreated,
} from '../services/socketService.ts';
import { runLowStockCheck } from '../services/stockCronService.ts';
import { calculateServerOrderQuote } from './orderController.ts';

const inFlightRazorpayOrders = new Map<string, Promise<{ order: unknown; user: unknown }>>();

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function createPaymentOrder(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.auth) {
    res.status(401).json({ error: 'Please sign in to proceed to checkout.' });
    return;
  }

  const { items, customerPhone, deliveryAddress } = req.body ?? {};
  if (typeof customerPhone !== 'string' || customerPhone.trim().length < 7) {
    res.status(400).json({ error: 'Please enter a valid contact phone number.' });
    return;
  }
  if (typeof deliveryAddress !== 'string' || !deliveryAddress.trim()) {
    res.status(400).json({ error: 'Please enter your delivery address before payment.' });
    return;
  }
  if (deliveryAddress.trim().length < 8) {
    res.status(400).json({ error: 'Please provide a complete delivery address.' });
    return;
  }

  const { quote, error } = await calculateServerOrderQuote(items);
  if (error || !quote) {
    res.status(400).json({ error: error || 'Unable to validate cart items.' });
    return;
  }

  const receipt = `rcpt_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const razorpayOrder = await createRazorpayTestOrder(quote.totalAmount, receipt);

  res.json({
    razorpayOrder,
    quote: {
      subtotal: quote.subtotal,
      tax: quote.tax,
      deliveryFee: quote.deliveryFee,
      totalAmount: quote.totalAmount,
      items: quote.items,
    },
  });
}

export async function verifyPaymentAndCreateOrder(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.auth) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  if (!env.hasRealRazorpayKeys) {
    res.status(503).json({
      error: 'Razorpay Test Gateway is unavailable because gateway credentials are not configured.',
    });
    return;
  }

  const {
    items,
    customerName,
    customerPhone,
    deliveryAddress,
    saveAddressToProfile,
    notes,
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
  } = req.body ?? {};

  if (typeof razorpayOrderId !== 'string' || !razorpayOrderId.trim()) {
    res.status(400).json({ error: 'Missing Razorpay order identifier.' });
    return;
  }

  const normalizedOrderId = razorpayOrderId.trim();

  // Wait for any concurrent in-flight verification of the exact same Razorpay order ID
  const pendingPromise = inFlightRazorpayOrders.get(normalizedOrderId);
  if (pendingPromise) {
    const deduped = await pendingPromise.catch(() => null);
    if (deduped) {
      res.json(deduped);
      return;
    }
  }

  // Idempotency check if payment was already verified
  const existingOrder = await dataService.findOrderByRazorpayOrderId(normalizedOrderId);
  if (existingOrder) {
    if (existingOrder.payment?.status === 'failed' || existingOrder.status === 'Cancelled' || existingOrder.status === 'Failed') {
      res.status(409).json({
        error: 'This Razorpay order was previously marked as failed or cancelled. Please start a new payment.',
      });
      return;
    }
    const existingUser = await dataService.findUserById(req.auth.id);
    const resolvedAddr = (existingUser?.deliveryAddress || existingUser?.address || '').trim();
    res.json({
      order: existingOrder,
      user: existingUser
        ? {
            id: existingUser.id,
            name: existingUser.name,
            email: existingUser.email,
            phone: existingUser.phone || '',
            address: resolvedAddr,
            deliveryAddress: resolvedAddr,
            isVerified: existingUser.isVerified,
            role: 'customer',
          }
        : undefined,
    });
    return;
  }

  const finalPaymentId = typeof razorpayPaymentId === 'string' ? razorpayPaymentId.trim() : '';
  const finalSignature = typeof razorpaySignature === 'string' ? razorpaySignature.trim() : '';

  if (!finalPaymentId || !finalSignature) {
    res.status(400).json({ error: 'Missing Razorpay payment confirmation credentials.' });
    return;
  }

  const isSignatureValid = verifyRazorpaySignature(
    normalizedOrderId,
    finalPaymentId,
    finalSignature
  );

  if (!isSignatureValid) {
    res.status(400).json({ error: 'Razorpay payment signature verification failed.' });
    return;
  }

  // Also prevent duplicate processing if the same payment ID was already recorded
  const existingByPaymentId = await dataService.findOrderByRazorpayPaymentId(finalPaymentId);
  if (existingByPaymentId) {
    const existingUser = await dataService.findUserById(req.auth.id);
    const resolvedAddr = (existingUser?.deliveryAddress || existingUser?.address || '').trim();
    res.json({
      order: existingByPaymentId,
      user: existingUser
        ? {
            id: existingUser.id,
            name: existingUser.name,
            email: existingUser.email,
            phone: existingUser.phone || '',
            address: resolvedAddr,
            deliveryAddress: resolvedAddr,
            isVerified: existingUser.isVerified,
            role: 'customer',
          }
        : undefined,
    });
    return;
  }

  if (typeof customerPhone !== 'string' || customerPhone.trim().length < 7) {
    res.status(400).json({ error: 'Valid phone number is required.' });
    return;
  }
  if (typeof deliveryAddress !== 'string' || !deliveryAddress.trim()) {
    res.status(400).json({ error: 'Delivery address is required before payment.' });
    return;
  }
  const trimmedAddress = deliveryAddress.trim();
  if (trimmedAddress.length < 8) {
    res.status(400).json({ error: 'Complete delivery address is required.' });
    return;
  }

  const processOrderTask = async () => {
    const { quote, error } = await calculateServerOrderQuote(items);
    if (error || !quote) {
      throw Object.assign(new Error(error || 'Inventory validation failed.'), { statusCode: 400 });
    }

    const decrementResult = await dataService.decrementInventoryBatch(
      quote.stockDecrements.map((s) => ({ id: s.id, quantity: s.quantity }))
    );

    if (!decrementResult.ok) {
      throw Object.assign(new Error(decrementResult.error || 'Insufficient inventory stock.'), {
        statusCode: 409,
      });
    }

    let user = await dataService.findUserById(req.auth!.id);
    const orderNumber = `PN-${Math.floor(1000 + Math.random() * 9000)}-${crypto
      .randomBytes(2)
      .toString('hex')
      .toUpperCase()}`;

    const nowIso = new Date().toISOString();
    const resolvedName =
      typeof customerName === 'string' && customerName.trim().length >= 2
        ? customerName.trim()
        : user?.name || req.auth!.name;

    // Update user's saved delivery address in MongoDB only when explicitly requested
    if (user) {
      const profileUpdates: { phone?: string; address?: string; deliveryAddress?: string } = {};
      if (customerPhone.trim()) {
        profileUpdates.phone = customerPhone.trim();
      }
      if (saveAddressToProfile === true && trimmedAddress.length > 0) {
        profileUpdates.address = trimmedAddress;
        profileUpdates.deliveryAddress = trimmedAddress;
      }
      if (Object.keys(profileUpdates).length > 0) {
        const updatedUser = await dataService.updateUser(user.id, profileUpdates);
        if (updatedUser) {
          user = updatedUser;
        }
      }
    }

    const order = await dataService.createOrder({
      orderNumber,
      userId: req.auth!.id,
      customerName: resolvedName,
      customerEmail: req.auth!.email,
      customerPhone: customerPhone.trim(),
      deliveryAddress: trimmedAddress,
      notes: typeof notes === 'string' ? notes.trim() : '',
      items: quote.items,
      subtotal: quote.subtotal,
      tax: quote.tax,
      deliveryFee: quote.deliveryFee,
      totalAmount: quote.totalAmount,
      status: 'Order Received',
      statusHistory: [
        {
          status: 'Order Received',
          timestamp: nowIso,
          note: 'Payment verified via Razorpay Test Mode and order queued for the kitchen.',
        },
      ],
      payment: {
        method: 'razorpay_test',
        razorpayOrderId: normalizedOrderId,
        razorpayPaymentId: finalPaymentId,
        razorpaySignature: finalSignature,
        status: 'paid',
        verifiedAt: nowIso,
      },
    });

    emitOrderCreated(order);
    emitInventoryUpdated();
    emitCatalogSalesUpdated();

    // Send order receipt & check low-stock threshold asynchronously
    const safeCustomerName = escapeHtml(order.customerName);
    const safeOrderNumber = escapeHtml(order.orderNumber);
    sendEmail({
      to: order.customerEmail,
      subject: `PIZZA NOVA Order Confirmed — ${order.orderNumber}`,
      type: 'order',
      summary: `Receipt for ${order.orderNumber} (₹${order.totalAmount})`,
      text: `Thank you ${order.customerName}! Your order ${order.orderNumber} of ₹${order.totalAmount} has been received.`,
      html: `<p>Hi ${safeCustomerName},</p><p>Your PIZZA NOVA order <strong>${safeOrderNumber}</strong> (₹${order.totalAmount}) is confirmed and queued for the kitchen.</p>`,
    }).catch(() => undefined);

    runLowStockCheck(false).catch(() => undefined);

    const savedAddr = (user?.deliveryAddress || user?.address || '').trim();
    return {
      order,
      user: user
        ? {
            id: user.id,
            name: user.name,
            email: user.email,
            phone: user.phone || '',
            address: savedAddr,
            deliveryAddress: savedAddr,
            isVerified: user.isVerified,
            role: 'customer',
          }
        : undefined,
    };
  };

  const trackedPromise = processOrderTask();
  inFlightRazorpayOrders.set(normalizedOrderId, trackedPromise);

  try {
    const payload = await trackedPromise;
    res.status(201).json(payload);
  } catch (err) {
    const statusCode = (err as { statusCode?: number })?.statusCode || 500;
    const msg = err instanceof Error ? err.message : 'Unable to finalize order.';
    res.status(statusCode).json({ error: msg });
  } finally {
    inFlightRazorpayOrders.delete(normalizedOrderId);
  }
}

export async function recordPaymentFailure(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.auth) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const {
    items,
    customerName,
    customerPhone,
    deliveryAddress,
    notes,
    razorpayOrderId,
    razorpayPaymentId,
    outcome,
    reason,
  } = req.body ?? {};

  if (typeof razorpayOrderId !== 'string' || !razorpayOrderId.trim()) {
    res.status(400).json({ error: 'Missing Razorpay order identifier.' });
    return;
  }

  const normalizedOrderId = razorpayOrderId.trim();
  const existingOrder = await dataService.findOrderByRazorpayOrderId(normalizedOrderId);
  if (existingOrder) {
    res.json({ order: existingOrder });
    return;
  }

  const { quote, error } = await calculateServerOrderQuote(items);
  if (error || !quote) {
    res.status(400).json({ error: error || 'Invalid order items.' });
    return;
  }

  const user = await dataService.findUserById(req.auth.id);
  const resolvedStatus = outcome === 'cancelled' ? 'Cancelled' : 'Failed';
  const cleanReason =
    typeof reason === 'string' && reason.trim()
      ? reason.trim()
      : outcome === 'cancelled'
      ? 'Customer dismissed Razorpay checkout before completing payment.'
      : 'Razorpay payment authorization failed.';

  const orderNumber = `PN-${Math.floor(1000 + Math.random() * 9000)}-${crypto
    .randomBytes(2)
    .toString('hex')
    .toUpperCase()}`;

  const nowIso = new Date().toISOString();
  const order = await dataService.createOrder({
    orderNumber,
    userId: req.auth.id,
    customerName:
      typeof customerName === 'string' && customerName.trim().length >= 2
        ? customerName.trim()
        : user?.name || req.auth.name,
    customerEmail: req.auth.email,
    customerPhone: typeof customerPhone === 'string' ? customerPhone.trim() : user?.phone || '',
    deliveryAddress:
      typeof deliveryAddress === 'string' && deliveryAddress.trim()
        ? deliveryAddress.trim()
        : user?.deliveryAddress || user?.address || 'Not completed',
    notes: typeof notes === 'string' ? notes.trim() : '',
    items: quote.items,
    subtotal: quote.subtotal,
    tax: quote.tax,
    deliveryFee: quote.deliveryFee,
    totalAmount: quote.totalAmount,
    status: resolvedStatus,
    statusHistory: [
      {
        status: resolvedStatus,
        timestamp: nowIso,
        note: cleanReason,
      },
    ],
    payment: {
      method: 'razorpay_test',
      razorpayOrderId: normalizedOrderId,
      razorpayPaymentId: typeof razorpayPaymentId === 'string' ? razorpayPaymentId.trim() : '',
      razorpaySignature: '',
      status: 'failed',
      verifiedAt: null,
    },
  });

  emitOrderCreated(order);
  res.status(201).json({ order });
}
