import crypto from 'crypto';
import Razorpay from 'razorpay';
import { env } from '../config/env.ts';

let razorpayClient: Razorpay | null = null;
let cachedRazorpayKey = '';
let razorpayVerified = false;
let lastRazorpayNotice: string | null = null;

function getMissingRazorpayVars(): string[] {
  const missing: string[] = [];
  if (!env.razorpayKeyId) missing.push('RAZORPAY_KEY_ID');
  if (!env.razorpayKeySecret) missing.push('RAZORPAY_KEY_SECRET');
  return missing;
}

function formatRazorpayError(err: unknown): string {
  const rzpErr = err as {
    statusCode?: number;
    error?: { description?: string; code?: string; reason?: string };
    message?: string;
  };
  const description = rzpErr?.error?.description || rzpErr?.message || '';
  const code = rzpErr?.error?.code || '';
  const status = rzpErr?.statusCode;

  if (status === 401 || code === 'BAD_REQUEST_ERROR' && /auth/i.test(description)) {
    return 'Razorpay rejected the API credentials (HTTP 401 Authentication failed). Verify RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Secrets.';
  }
  if (description) {
    return status ? `${description} (HTTP ${status})` : description;
  }
  return 'Razorpay API request failed. Check RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and network connectivity.';
}

function getRazorpayClient(): Razorpay | null {
  if (!env.hasRealRazorpayKeys) {
    return null;
  }
  const keyPair = `${env.razorpayKeyId}:${env.razorpayKeySecret.length}`;
  if (!razorpayClient || cachedRazorpayKey !== keyPair) {
    cachedRazorpayKey = keyPair;
    razorpayClient = new Razorpay({
      key_id: env.razorpayKeyId,
      key_secret: env.razorpayKeySecret,
    });
  }
  return razorpayClient;
}

function getInvalidKeyIdReason(): string | null {
  if (env.razorpayKeyId.startsWith('rzp_test_')) {
    return null;
  }
  if (env.razorpayKeySecret.startsWith('rzp_test_')) {
    return 'RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET appear to be swapped in Secrets (RAZORPAY_KEY_ID must start with "rzp_test_").';
  }
  if (env.razorpayKeyId.startsWith('rzp_live_')) {
    return 'RAZORPAY_KEY_ID is a Live Mode key (rzp_live_...). Switch Razorpay Dashboard to Test Mode and use a "rzp_test_..." Key ID.';
  }
  return 'RAZORPAY_KEY_ID is invalid (must start with "rzp_test_"). Copy your Test Mode Key ID and Key Secret from Razorpay Dashboard -> Account & Settings -> API Keys.';
}

export async function verifyRazorpayGateway(): Promise<boolean> {
  if (!env.hasRealRazorpayKeys) {
    const missing = getMissingRazorpayVars();
    razorpayVerified = false;
    lastRazorpayNotice =
      missing.length > 0
        ? `Missing ${missing.join(', ')} in Secrets.`
        : 'Razorpay credentials are not configured in Secrets.';
    return false;
  }

  const invalidKeyReason = getInvalidKeyIdReason();
  if (invalidKeyReason) {
    razorpayVerified = false;
    lastRazorpayNotice = invalidKeyReason;
    console.warn('[Razorpay]', lastRazorpayNotice);
    return false;
  }

  const client = getRazorpayClient();
  if (!client) {
    razorpayVerified = false;
    lastRazorpayNotice = 'Razorpay SDK client could not be initialized.';
    return false;
  }

  try {
    await client.orders.all({ count: 1 });
    razorpayVerified = true;
    lastRazorpayNotice = null;
    console.log('Razorpay Test Mode gateway verified');
    return true;
  } catch (err) {
    razorpayVerified = false;
    lastRazorpayNotice = formatRazorpayError(err);
    console.warn('[Razorpay] startup check failed:', lastRazorpayNotice);
    return false;
  }
}

export function getRazorpayNotice(): string | null {
  return lastRazorpayNotice;
}

export function isRazorpayReady(): boolean {
  return env.hasRealRazorpayKeys && razorpayVerified && !lastRazorpayNotice;
}

export interface CreatedRazorpayOrder {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
  mode: 'razorpay_sdk_test';
  keyId: string;
}

type TestOrderFactory = (amountInPaise: number, receipt: string) => Promise<CreatedRazorpayOrder>;
let testOrderFactory: TestOrderFactory | null = null;

export function setRazorpayTestOrderFactory(factory: TestOrderFactory | null): void {
  testOrderFactory = factory;
}

export async function createRazorpayTestOrder(
  amountInRupees: number,
  receipt: string
): Promise<CreatedRazorpayOrder> {
  const amountInPaise = Math.round(amountInRupees * 100);

  if (testOrderFactory) {
    return testOrderFactory(amountInPaise, receipt);
  }

  const client = getRazorpayClient();
  if (!client) {
    const missing = getMissingRazorpayVars();
    const detail =
      missing.length > 0
        ? `missing ${missing.join(', ')} in Secrets`
        : 'gateway credentials are not configured';
    const err = new Error(`Razorpay Test Gateway is unavailable (${detail}).`) as Error & {
      statusCode?: number;
    };
    err.statusCode = 503;
    throw err;
  }

  const invalidKeyReason = getInvalidKeyIdReason();
  if (invalidKeyReason) {
    const err = new Error(`Razorpay Test Gateway is unavailable: ${invalidKeyReason}`) as Error & {
      statusCode?: number;
    };
    err.statusCode = 503;
    throw err;
  }

  try {
    const order = await client.orders.create({
      amount: amountInPaise,
      currency: 'INR',
      receipt,
      notes: {
        environment: 'test_mode',
        brand: 'PIZZA NOVA',
      },
    });
    razorpayVerified = true;
    lastRazorpayNotice = null;
    return {
      id: order.id,
      amount: Number(order.amount),
      currency: order.currency,
      receipt: order.receipt || receipt,
      mode: 'razorpay_sdk_test',
      keyId: env.razorpayKeyId,
    };
  } catch (err) {
    const reason = formatRazorpayError(err);
    razorpayVerified = false;
    lastRazorpayNotice = reason;
    console.error('[Razorpay] orders.create failed:', reason);
    const wrapped = new Error(`Razorpay Test Gateway error: ${reason}`) as Error & {
      statusCode?: number;
    };
    wrapped.statusCode = 502;
    throw wrapped;
  }
}

export function generateTestPaymentSignature(
  razorpayOrderId: string,
  razorpayPaymentId: string
): string {
  return crypto
    .createHmac('sha256', env.razorpayKeySecret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex');
}

export function verifyRazorpaySignature(
  razorpayOrderId: string,
  razorpayPaymentId: string,
  razorpaySignature: string
): boolean {
  const expectedSignature = generateTestPaymentSignature(razorpayOrderId, razorpayPaymentId);
  const expectedBuf = Buffer.from(expectedSignature, 'utf8');
  const providedBuf = Buffer.from(razorpaySignature, 'utf8');
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}
