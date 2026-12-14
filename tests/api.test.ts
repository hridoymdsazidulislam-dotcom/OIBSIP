import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { io as ioClient } from 'socket.io-client';
import { createServerApp } from '../server.ts';
import { env } from '../server/config/env.ts';
import { dataService } from '../server/services/dataService.ts';
import {
  generateTestPaymentSignature,
  setRazorpayTestOrderFactory,
} from '../server/services/razorpayService.ts';
import { initSocketServer } from '../server/services/socketService.ts';
import { stopStockCronJob } from '../server/services/stockCronService.ts';

let server: http.Server;
let smtpServer: net.Server;
let smtpPort = 0;
let smtpRejectAuth = false;
const capturedEmails: Array<{ to: string; raw: string }> = [];
let baseUrl = '';
const storePath = path.resolve(process.cwd(), 'server', 'data', 'store.json');
let previousStoreBackup: string | null = null;

function createTestSmtpServer(): net.Server {
  return net.createServer((socket) => {
    let buffer = '';
    let inData = false;
    let authLoginStep = 0;
    let currentTo = '';
    let dataLines: string[] = [];

    socket.write('220 localhost ESMTP PizzaNovaTest\r\n');

    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      let idx: number;
      while ((idx = buffer.indexOf('\n')) !== -1) {
        const line = buffer.slice(0, idx).replace(/\r$/, '');
        buffer = buffer.slice(idx + 1);

        if (inData) {
          if (line === '.') {
            inData = false;
            capturedEmails.push({ to: currentTo, raw: dataLines.join('\n') });
            dataLines = [];
            socket.write('250 2.0.0 OK queued\r\n');
          } else {
            dataLines.push(line.startsWith('..') ? line.slice(1) : line);
          }
          continue;
        }

        if (authLoginStep === 1) {
          authLoginStep = 2;
          socket.write('334 UGFzc3dvcmQ6\r\n');
          continue;
        }
        if (authLoginStep === 2) {
          authLoginStep = 0;
          if (smtpRejectAuth) {
            socket.write('535 5.7.8 Username and Password not accepted\r\n');
          } else {
            socket.write('235 2.7.0 Authentication successful\r\n');
          }
          continue;
        }

        const upper = line.toUpperCase();
        if (upper.startsWith('EHLO') || upper.startsWith('HELO')) {
          socket.write('250-localhost\r\n250 AUTH PLAIN LOGIN\r\n');
        } else if (upper.startsWith('AUTH PLAIN')) {
          if (smtpRejectAuth) {
            socket.write('535 5.7.8 Username and Password not accepted\r\n');
          } else {
            socket.write('235 2.7.0 Authentication successful\r\n');
          }
        } else if (upper.startsWith('AUTH LOGIN')) {
          authLoginStep = 1;
          socket.write('334 VXNlcm5hbWU6\r\n');
        } else if (upper.startsWith('MAIL FROM')) {
          socket.write('250 2.1.0 OK\r\n');
        } else if (upper.startsWith('RCPT TO')) {
          const match = line.match(/<([^>]+)>/);
          currentTo = match ? match[1] : line;
          socket.write('250 2.1.5 OK\r\n');
        } else if (upper === 'DATA') {
          inData = true;
          dataLines = [];
          socket.write('354 End data with <CR><LF>.<CR><LF>\r\n');
        } else if (upper === 'QUIT') {
          socket.write('221 2.0.0 Bye\r\n');
          socket.end();
        } else {
          socket.write('250 OK\r\n');
        }
      }
    });
  });
}

function extractVerifyTokenFromMime(rawMime: string): string {
  const decoded = rawMime.replace(/=\r?\n/g, '').replace(/=3D/gi, '=');
  const match = decoded.match(/\/verify-email\?token=([a-f0-9]+)/i);
  return match ? match[1] : '';
}

function extractResetTokenFromMime(rawMime: string): string {
  const decoded = rawMime.replace(/=\r?\n/g, '').replace(/=3D/gi, '=');
  const match = decoded.match(/\/reset-password\?token=([a-f0-9]+)/i);
  return match ? match[1] : '';
}

let previousAdminEmail = '';
let previousAdminPassword = '';
let previousRazorpayKeyId = '';
let previousRazorpayKeySecret = '';
let previousHasRealRazorpayKeys = false;

before(async () => {
  if (fs.existsSync(storePath)) {
    previousStoreBackup = fs.readFileSync(storePath, 'utf8');
  }

  previousAdminEmail = env.adminEmail;
  previousAdminPassword = env.adminPassword;
  previousRazorpayKeyId = env.razorpayKeyId;
  previousRazorpayKeySecret = env.razorpayKeySecret;
  previousHasRealRazorpayKeys = env.hasRealRazorpayKeys;

  env.adminEmail = 'test_admin@pizzanova.local';
  env.adminPassword = 'TestAdminPassword123';
  env.razorpayKeyId = 'rzp_test_local_key';
  env.razorpayKeySecret = 'test_rzp_secret_key_123456';
  env.hasRealRazorpayKeys = true;

  setRazorpayTestOrderFactory(async (amountInPaise, receipt) => ({
    id: `order_test_${crypto.randomBytes(4).toString('hex')}`,
    amount: amountInPaise,
    currency: 'INR',
    receipt,
    mode: 'razorpay_sdk_test',
    keyId: env.razorpayKeyId,
  }));

  smtpServer = createTestSmtpServer();
  await new Promise<void>((resolve) => {
    smtpServer.listen(0, '127.0.0.1', () => {
      const addr = smtpServer.address();
      if (addr && typeof addr === 'object') {
        smtpPort = addr.port;
      }
      resolve();
    });
  });

  env.smtpHost = '127.0.0.1';
  env.smtpPort = smtpPort;
  env.smtpUser = 'mailer@pizzanova.local';
  env.smtpPass = 'test_smtp_secret_123';
  env.smtpFrom = 'PIZZA NOVA <mailer@pizzanova.local>';
  env.hasSmtpConfig = true;

  const app = await createServerApp();
  server = http.createServer(app);
  initSocketServer(server);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

after(async () => {
  setRazorpayTestOrderFactory(null);
  env.adminEmail = previousAdminEmail;
  env.adminPassword = previousAdminPassword;
  env.razorpayKeyId = previousRazorpayKeyId;
  env.razorpayKeySecret = previousRazorpayKeySecret;
  env.hasRealRazorpayKeys = previousHasRealRazorpayKeys;
  stopStockCronJob();
  if (server) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  if (smtpServer) {
    await new Promise<void>((resolve) => smtpServer.close(() => resolve()));
  }
  if (previousStoreBackup !== null) {
    fs.writeFileSync(storePath, previousStoreBackup, 'utf8');
  } else if (fs.existsSync(storePath)) {
    fs.unlinkSync(storePath);
  }
});

async function jsonReq(reqPath: string, method = 'GET', body?: unknown, token?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${reqPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

describe('PIZZA NOVA Level 3 Full-Stack Verification Suite', () => {
  let customerToken = '';
  let customerEmail = '';
  let adminToken = '';
  let firstBaseId = '';
  let firstSauceId = '';
  let firstCheeseId = '';
  let firstVegId = '';
  let initialBaseStock = 0;
  let createdOrderId = '';

  it('verifies /api/health and catalog (signature pizzas + 5 bases, 5 sauces, 4 cheeses, 7 veggies)', async () => {
    const health = await jsonReq('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.status, 'ok');
    assert.ok('smtpNotice' in health.data);

    const res = await jsonReq('/api/pizzas/catalog');
    assert.equal(res.status, 200);
    assert.ok(res.data.pizzas.length >= 6);
    assert.equal(res.data.pizzas[0].inStock, true);
    assert.ok(res.data.builderOptions.bases.length >= 5);
    assert.ok(res.data.builderOptions.sauces.length >= 5);
    assert.ok(res.data.builderOptions.cheeses.length >= 4);
    assert.ok(res.data.builderOptions.vegetables.length >= 5);

    firstBaseId = res.data.builderOptions.bases[0].id;
    initialBaseStock = res.data.builderOptions.bases[0].stock;
    firstSauceId = res.data.builderOptions.sauces[0].id;
    firstCheeseId = res.data.builderOptions.cheeses[0].id;
    firstVegId = res.data.builderOptions.vegetables[0].id;
  });

  it('rejects registration cleanly without fake success when SMTP is missing or rejects login', async () => {
    const failedEmail = `smtp_fail_${Date.now()}@test.local`;

    // 1. Missing SMTP configuration
    env.hasSmtpConfig = false;
    const prevHost = env.smtpHost;
    env.smtpHost = '';
    const unconfiguredRes = await jsonReq('/api/auth/register', 'POST', {
      name: 'Unconfigured User',
      email: failedEmail,
      password: 'Password123',
    });
    assert.equal(unconfiguredRes.status, 503);
    assert.equal(await dataService.findUserByEmail(failedEmail), null);

    // 2. Failing SMTP authentication (535)
    env.smtpHost = prevHost;
    env.hasSmtpConfig = true;
    smtpRejectAuth = true;
    const authFailRes = await jsonReq('/api/auth/register', 'POST', {
      name: 'Auth Fail User',
      email: failedEmail,
      password: 'Password123',
    });
    smtpRejectAuth = false;
    assert.equal(authFailRes.status, 502);
    assert.ok(authFailRes.data.error.includes('535'));
    assert.ok(!authFailRes.data.error.includes(env.smtpPass));
    assert.equal(await dataService.findUserByEmail(failedEmail), null);
  });

  it('tests real SMTP verification email, SHA-256 token hashing, invalid/expired tokens, rate-limited resend, and JWT login', async () => {
    customerEmail = `customer_${Date.now()}@test.local`;
    capturedEmails.length = 0;

    const reg = await jsonReq('/api/auth/register', 'POST', {
      name: 'Test Customer',
      email: customerEmail,
      password: 'Password123',
      phone: '+91 9876543210',
      address: '221B Baker Street, Mumbai',
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.data.previewVerificationToken, undefined);
    assert.equal(reg.data.requiresVerification, true);
    assert.equal(capturedEmails.length, 1);
    assert.equal(capturedEmails[0].to, customerEmail);

    const firstToken = extractVerifyTokenFromMime(capturedEmails[0].raw);
    assert.ok(firstToken.length >= 32);

    // Confirm database stores ONLY a SHA-256 hash, never the raw token
    const storedBeforeVerify = await dataService.findUserByEmail(customerEmail);
    assert.ok(storedBeforeVerify);
    assert.equal(storedBeforeVerify.isVerified, false);
    assert.notEqual(storedBeforeVerify.verificationToken, firstToken);
    assert.equal(
      storedBeforeVerify.verificationToken,
      crypto.createHash('sha256').update(firstToken).digest('hex')
    );

    const blockedLogin = await jsonReq('/api/auth/login', 'POST', {
      email: customerEmail,
      password: 'Password123',
    });
    assert.equal(blockedLogin.status, 403);

    // Invalid token must fail
    const invalidVerify = await jsonReq('/api/auth/verify-email', 'POST', {
      token: 'nonexistent_token_123456',
    });
    assert.equal(invalidVerify.status, 400);

    // Expired token must fail and clear itself
    await dataService.updateUser(storedBeforeVerify.id, {
      verificationExpires: new Date(Date.now() - 60_000).toISOString(),
    });
    const expiredVerify = await jsonReq('/api/auth/verify-email', 'POST', {
      token: firstToken,
    });
    assert.equal(expiredVerify.status, 400);
    assert.equal(expiredVerify.data.expired, true);

    // Resend fresh verification email via real SMTP
    const resend = await jsonReq('/api/auth/resend-verification', 'POST', {
      email: customerEmail,
    });
    assert.equal(resend.status, 200);
    assert.equal(resend.data.previewVerificationToken, undefined);
    assert.equal(capturedEmails.length, 2);

    const secondToken = extractVerifyTokenFromMime(capturedEmails[1].raw);
    assert.ok(secondToken.length >= 32);
    assert.notEqual(secondToken, firstToken);

    // Old token remains invalid; fresh token from email verifies the user
    const oldTokenCheck = await jsonReq('/api/auth/verify-email', 'POST', { token: firstToken });
    assert.equal(oldTokenCheck.status, 400);

    const verify = await jsonReq(`/api/auth/verify-email?token=${encodeURIComponent(secondToken)}`);
    assert.equal(verify.status, 200);
    assert.ok(verify.data.token);

    const storedAfterVerify = await dataService.findUserByEmail(customerEmail);
    assert.equal(storedAfterVerify?.isVerified, true);
    assert.equal(storedAfterVerify?.verificationToken, null);

    // Reusing already-consumed verification token fails
    const reuseVerify = await jsonReq('/api/auth/verify-email', 'POST', { token: secondToken });
    assert.equal(reuseVerify.status, 400);

    const login = await jsonReq('/api/auth/login', 'POST', {
      email: customerEmail,
      password: 'Password123',
    });
    assert.equal(login.status, 200);
    assert.equal(login.data.user.deliveryAddress, '221B Baker Street, Mumbai');
    customerToken = login.data.token;

    const me = await jsonReq('/api/auth/me', 'GET', undefined, customerToken);
    assert.equal(me.status, 200);
    assert.equal(me.data.user.email, customerEmail);
    assert.equal(me.data.user.deliveryAddress, '221B Baker Street, Mumbai');
    assert.equal(me.data.user.isVerified, true);

    // Rate limit enforcement on resend-verification (max 5 requests per window)
    for (let i = 0; i < 4; i++) {
      await jsonReq('/api/auth/resend-verification', 'POST', { email: 'nonexistent@test.local' });
    }
    const rateLimitedResend = await jsonReq('/api/auth/resend-verification', 'POST', {
      email: 'nonexistent@test.local',
    });
    assert.equal(rateLimitedResend.status, 429);
  });

  it('tests forgot-password hashed token storage, password reset, and login with new password', async () => {
    const prevEmailCount = capturedEmails.length;
    const forgot = await jsonReq('/api/auth/forgot-password', 'POST', { email: customerEmail });
    assert.equal(forgot.status, 200);
    assert.equal(capturedEmails.length, prevEmailCount + 1);

    const rawResetToken = extractResetTokenFromMime(capturedEmails[capturedEmails.length - 1].raw);
    assert.ok(rawResetToken.length >= 32);

    const userRecord = await dataService.findUserByEmail(customerEmail);
    assert.ok(userRecord?.resetPasswordToken);
    assert.notEqual(userRecord.resetPasswordToken, rawResetToken);
    assert.equal(
      userRecord.resetPasswordToken,
      crypto.createHash('sha256').update(rawResetToken).digest('hex')
    );

    const reset = await jsonReq('/api/auth/reset-password', 'POST', {
      token: rawResetToken,
      newPassword: 'UpdatedPassword456',
    });
    assert.equal(reset.status, 200);

    const loginNew = await jsonReq('/api/auth/login', 'POST', {
      email: customerEmail,
      password: 'UpdatedPassword456',
    });
    assert.equal(loginNew.status, 200);
    assert.equal(loginNew.data.user.role, 'customer');
    customerToken = loginNew.data.token;

    // Forgot-password must return HTTP 502 and roll back token when SMTP rejects (535)
    smtpRejectAuth = true;
    const forgotFail = await jsonReq('/api/auth/forgot-password', 'POST', { email: customerEmail });
    smtpRejectAuth = false;
    assert.equal(forgotFail.status, 502);
    assert.ok(forgotFail.data.error.includes('535'));
    const userAfterFailedForgot = await dataService.findUserByEmail(customerEmail);
    assert.equal(userAfterFailedForgot?.resetPasswordToken, null);
  });

  it('validates Google Sign-In endpoint rejects missing or invalid ID tokens', async () => {
    const missingToken = await jsonReq('/api/auth/google', 'POST', {});
    assert.equal(missingToken.status, 400);

    const invalidToken = await jsonReq('/api/auth/google', 'POST', {
      idToken: 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.invalid_payload.invalid_sig',
    });
    assert.equal(invalidToken.status, 401);
  });

  it('enforces RBAC, rejects invalid Razorpay signature, calculates price on server, and deducts stock on verified payment', async () => {
    const forbiddenInv = await jsonReq('/api/inventory', 'GET', undefined, customerToken);
    assert.equal(forbiddenInv.status, 403);

    const items = [
      {
        type: 'custom',
        quantity: 2,
        customization: {
          baseId: firstBaseId,
          sauceId: firstSauceId,
          cheeseId: firstCheeseId,
          vegetableIds: [firstVegId],
        },
      },
      {
        type: 'custom',
        quantity: 1,
        customization: {
          baseId: firstBaseId,
          sauceId: firstSauceId,
          cheeseId: firstCheeseId,
          vegetableIds: [],
        },
      },
    ];

    const quoteRes = await jsonReq('/api/orders/quote', 'POST', { items });
    assert.equal(quoteRes.status, 200);
    assert.ok(quoteRes.data.totalAmount > 0);

    // Empty delivery address must be rejected before Razorpay order creation
    const emptyAddressOrder = await jsonReq(
      '/api/payment/create-order',
      'POST',
      {
        items,
        customerPhone: '+91 9876543210',
        deliveryAddress: '   ',
      },
      customerToken
    );
    assert.equal(emptyAddressOrder.status, 400);

    const createOrderRes = await jsonReq(
      '/api/payment/create-order',
      'POST',
      {
        items,
        customerPhone: '+91 9876543210',
        deliveryAddress: '42 Marine Drive, Temporary Office, Mumbai',
      },
      customerToken
    );
    assert.equal(createOrderRes.status, 200);

    // Invalid signature must be rejected
    const badVerify = await jsonReq(
      '/api/payment/verify',
      'POST',
      {
        items,
        customerName: 'Test Customer',
        customerPhone: '+91 9876543210',
        deliveryAddress: '42 Marine Drive, Temporary Office, Mumbai',
        razorpayOrderId: createOrderRes.data.razorpayOrder.id,
        razorpayPaymentId: 'pay_fake_123',
        razorpaySignature: 'invalid_signature',
      },
      customerToken
    );
    assert.equal(badVerify.status, 400);

    // Missing Razorpay credentials must return 503 instead of simulating payment success
    env.hasRealRazorpayKeys = false;
    setRazorpayTestOrderFactory(null);
    const unavailableCreate = await jsonReq(
      '/api/payment/create-order',
      'POST',
      {
        items,
        customerPhone: '+91 9876543210',
        deliveryAddress: '42 Marine Drive, Temporary Office, Mumbai',
      },
      customerToken
    );
    assert.equal(unavailableCreate.status, 503);
    const unavailableVerify = await jsonReq(
      '/api/payment/verify',
      'POST',
      {
        items,
        customerName: 'Test Customer',
        customerPhone: '+91 9876543210',
        deliveryAddress: '42 Marine Drive, Temporary Office, Mumbai',
        razorpayOrderId: createOrderRes.data.razorpayOrder.id,
        razorpayPaymentId: 'pay_test_unavail',
        razorpaySignature: generateTestPaymentSignature(
          createOrderRes.data.razorpayOrder.id,
          'pay_test_unavail'
        ),
      },
      customerToken
    );
    assert.equal(unavailableVerify.status, 503);
    env.hasRealRazorpayKeys = true;
    setRazorpayTestOrderFactory(async (amountInPaise, receipt) => ({
      id: `order_test_${crypto.randomBytes(4).toString('hex')}`,
      amount: amountInPaise,
      currency: 'INR',
      receipt,
      mode: 'razorpay_sdk_test',
      keyId: env.razorpayKeyId,
    }));

    // Order with edited address and saveAddressToProfile=false preserves existing saved address
    const firstPayId = `pay_test_${crypto.randomBytes(4).toString('hex')}`;
    const verifyRes = await jsonReq(
      '/api/payment/verify',
      'POST',
      {
        items,
        customerName: 'Test Customer',
        customerPhone: '+91 9876543210',
        deliveryAddress: '42 Marine Drive, Temporary Office, Mumbai',
        saveAddressToProfile: false,
        razorpayOrderId: createOrderRes.data.razorpayOrder.id,
        razorpayPaymentId: firstPayId,
        razorpaySignature: generateTestPaymentSignature(
          createOrderRes.data.razorpayOrder.id,
          firstPayId
        ),
      },
      customerToken
    );
    assert.equal(verifyRes.status, 201);
    assert.equal(verifyRes.data.order.status, 'Order Received');
    assert.equal(
      verifyRes.data.order.deliveryAddress,
      '42 Marine Drive, Temporary Office, Mumbai'
    );
    assert.equal(verifyRes.data.user.deliveryAddress, '221B Baker Street, Mumbai');
    assert.deepEqual(verifyRes.data.order.items[1].customization.vegetableNames, []);
    createdOrderId = verifyRes.data.order.id;

    // Second order with saveAddressToProfile=true updates saved address in profile
    const oneItem = [
      {
        type: 'custom',
        quantity: 1,
        customization: {
          baseId: firstBaseId,
          sauceId: firstSauceId,
          cheeseId: firstCheeseId,
          vegetableIds: [],
        },
      },
    ];
    const secondOrderCreate = await jsonReq(
      '/api/payment/create-order',
      'POST',
      {
        items: oneItem,
        customerPhone: '+91 9876543210',
        deliveryAddress: '99 Linking Road, Bandra West, Mumbai 400050',
      },
      customerToken
    );
    assert.equal(secondOrderCreate.status, 200);

    const secondPayId = `pay_test_${crypto.randomBytes(4).toString('hex')}`;
    const secondVerify = await jsonReq(
      '/api/payment/verify',
      'POST',
      {
        items: oneItem,
        customerName: 'Test Customer',
        customerPhone: '+91 9876543210',
        deliveryAddress: '99 Linking Road, Bandra West, Mumbai 400050',
        saveAddressToProfile: true,
        razorpayOrderId: secondOrderCreate.data.razorpayOrder.id,
        razorpayPaymentId: secondPayId,
        razorpaySignature: generateTestPaymentSignature(
          secondOrderCreate.data.razorpayOrder.id,
          secondPayId
        ),
      },
      customerToken
    );
    assert.equal(secondVerify.status, 201);
    assert.equal(
      secondVerify.data.order.deliveryAddress,
      '99 Linking Road, Bandra West, Mumbai 400050'
    );
    assert.equal(
      secondVerify.data.user.deliveryAddress,
      '99 Linking Road, Bandra West, Mumbai 400050'
    );

    // Attempting to overwrite profile address with an empty value must not clear saved address
    const emptyPatch = await jsonReq(
      '/api/auth/profile',
      'PATCH',
      { deliveryAddress: '', address: '   ' },
      customerToken
    );
    assert.equal(emptyPatch.status, 200);
    assert.equal(
      emptyPatch.data.user.deliveryAddress,
      '99 Linking Road, Bandra West, Mumbai 400050'
    );

    // Updating profile via address field when deliveryAddress is empty string saves cleanly to both fields
    const addressFieldPatch = await jsonReq(
      '/api/auth/profile',
      'PATCH',
      { deliveryAddress: '', address: '12 Park Street, Kolkata 700016' },
      customerToken
    );
    assert.equal(addressFieldPatch.status, 200);
    assert.equal(addressFieldPatch.data.user.deliveryAddress, '12 Park Street, Kolkata 700016');
    assert.equal(addressFieldPatch.data.user.address, '12 Park Street, Kolkata 700016');

    // Restore Bandra West address for downstream assertions
    await jsonReq(
      '/api/auth/profile',
      'PATCH',
      { deliveryAddress: '99 Linking Road, Bandra West, Mumbai 400050' },
      customerToken
    );

    // Re-fetching profile returns latest saved address
    const meAfterOrder = await jsonReq('/api/auth/me', 'GET', undefined, customerToken);
    assert.equal(meAfterOrder.status, 200);
    assert.equal(
      meAfterOrder.data.user.deliveryAddress,
      '99 Linking Road, Bandra West, Mumbai 400050'
    );

    // Non-test RAZORPAY_KEY_ID must be rejected cleanly with HTTP 503
    env.razorpayKeyId = 'invalid_key_format';
    setRazorpayTestOrderFactory(null);
    const invalidKeyOrder = await jsonReq(
      '/api/payment/create-order',
      'POST',
      {
        items: oneItem,
        customerPhone: '+91 9876543210',
        deliveryAddress: '99 Linking Road, Bandra West, Mumbai 400050',
      },
      customerToken
    );
    assert.equal(invalidKeyOrder.status, 503);
    assert.ok(invalidKeyOrder.data.error.includes('rzp_test_'));
    env.razorpayKeyId = 'rzp_test_local_key';
    setRazorpayTestOrderFactory(async (amountInPaise, receipt) => ({
      id: `order_test_${crypto.randomBytes(4).toString('hex')}`,
      amount: amountInPaise,
      currency: 'INR',
      receipt,
      mode: 'razorpay_sdk_test',
      keyId: env.razorpayKeyId,
    }));

    const catalogAfter = await jsonReq('/api/pizzas/catalog');
    const updatedBase = catalogAfter.data.builderOptions.bases.find(
      (b: any) => b.id === firstBaseId
    );
    assert.equal(updatedBase.stock, initialBaseStock - 4);
  });

  it('tests Admin login, inventory CRUD, cron low-stock alert check, and real-time Socket.IO order tracking updates', async () => {
    const statusRes = await jsonReq('/api/admin/status');
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.data.needsSetup, false);

    // Invalid admin credentials must be rejected
    const badAdminLogin = await jsonReq('/api/admin/login', 'POST', {
      email: 'test_admin@pizzanova.local',
      password: 'WrongPassword999',
    });
    assert.equal(badAdminLogin.status, 401);

    // Valid admin credentials issue role='admin' JWT
    const adminLoginRes = await jsonReq('/api/admin/login', 'POST', {
      email: 'test_admin@pizzanova.local',
      password: 'TestAdminPassword123',
    });
    assert.equal(adminLoginRes.status, 200);
    assert.equal(adminLoginRes.data.admin.role, 'admin');
    adminToken = adminLoginRes.data.token;
    assert.ok(adminToken);

    // Admin inventory create -> update -> delete
    const createdItem = await jsonReq(
      '/api/inventory',
      'POST',
      {
        name: 'Audit Test Truffle',
        category: 'vegetable',
        description: 'Temporary test ingredient',
        price: 75,
        stock: 5,
        unit: 'portions',
        threshold: 20,
      },
      adminToken
    );
    assert.equal(createdItem.status, 201);

    const patchedItem = await jsonReq(
      `/api/inventory/${createdItem.data.item.id}`,
      'PATCH',
      { stock: 12 },
      adminToken
    );
    assert.equal(patchedItem.status, 200);
    assert.equal(patchedItem.data.item.stock, 12);

    // Low-stock check reports alertDispatched=false + emailError when SMTP fails (535)
    smtpRejectAuth = true;
    const failedCheckNow = await jsonReq('/api/admin/notifications/check-now', 'POST', {}, adminToken);
    smtpRejectAuth = false;
    assert.equal(failedCheckNow.status, 200);
    assert.ok(failedCheckNow.data.lowStockItems.length >= 1);
    assert.equal(failedCheckNow.data.alertDispatched, false);
    assert.ok(failedCheckNow.data.emailError.includes('535'));

    // Low-stock check dispatches alert log when SMTP succeeds
    const checkNow = await jsonReq('/api/admin/notifications/check-now', 'POST', {}, adminToken);
    assert.equal(checkNow.status, 200);
    assert.ok(checkNow.data.lowStockItems.length >= 1);
    assert.equal(checkNow.data.alertDispatched, true);
    assert.ok(checkNow.data.emailLogs.length >= 1);

    // Clean up temporary inventory item
    const deletedItem = await jsonReq(
      `/api/inventory/${createdItem.data.item.id}`,
      'DELETE',
      undefined,
      adminToken
    );
    assert.equal(deletedItem.status, 200);

    // Real-time Socket.IO order status update verification
    const socket = ioClient(baseUrl, {
      auth: { token: customerToken },
      transports: ['websocket'],
    });

    const receivedUpdate = new Promise<any>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Socket.IO timeout')), 4000);
      socket.on('order:statusUpdated', (order) => {
        clearTimeout(timeout);
        resolve(order);
      });
      socket.on('connect', async () => {
        await jsonReq(
          `/api/orders/${createdOrderId}/status`,
          'PATCH',
          { status: 'In Kitchen' },
          adminToken
        );
      });
    });

    // Admin orders listing includes customer deliveryAddress
    const adminOrders = await jsonReq('/api/orders', 'GET', undefined, adminToken);
    assert.equal(adminOrders.status, 200);
    const inspected = adminOrders.data.orders.find((o: any) => o.id === createdOrderId);
    assert.equal(inspected?.deliveryAddress, '42 Marine Drive, Temporary Office, Mumbai');

    const liveOrder = await receivedUpdate;
    socket.disconnect();
    assert.equal(liveOrder.id, createdOrderId);
    assert.equal(liveOrder.status, 'In Kitchen');
  });

  it('enforces strict role isolation (HTTP 403) and tests enterprise admin endpoints (customers, pizzas CRUD, payments, analytics, email logs)', async () => {
    // 1. Customer token MUST receive HTTP 403 across ALL admin endpoints
    const adminEndpoints: Array<{ method: string; path: string; body?: unknown }> = [
      { method: 'GET', path: '/api/admin/me' },
      { method: 'GET', path: '/api/admin/analytics' },
      { method: 'GET', path: '/api/admin/customers' },
      { method: 'GET', path: '/api/admin/pizzas' },
      { method: 'POST', path: '/api/admin/pizzas', body: { name: 'Hack Pizza', category: 'Classic', description: 'Blocked', price: 100 } },
      { method: 'GET', path: '/api/admin/payments' },
      { method: 'GET', path: '/api/admin/email-logs' },
      { method: 'GET', path: '/api/admin/notifications' },
      { method: 'GET', path: '/api/inventory' },
      { method: 'GET', path: '/api/orders' },
      { method: 'PATCH', path: `/api/orders/${createdOrderId}/status`, body: { status: 'Delivered' } },
    ];

    for (const ep of adminEndpoints) {
      const res = await jsonReq(ep.path, ep.method, ep.body, customerToken);
      assert.equal(res.status, 403, `Expected 403 for customer on ${ep.method} ${ep.path}, got ${res.status}`);
    }

    // 2. Forged/untrusted JWT or none-alg token must fail
    const forgedHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const forgedPayload = Buffer.from(
      JSON.stringify({ id: 'fake', email: 'fake@pizzanova.local', role: 'admin' })
    ).toString('base64url');
    const forgedRes = await jsonReq('/api/admin/me', 'GET', undefined, `${forgedHeader}.${forgedPayload}.`);
    assert.equal(forgedRes.status, 401);
    assert.ok(adminToken);

    // 3. Admin token must be verified by /api/admin/me and blocked from customer-only routes
    const adminMe = await jsonReq('/api/admin/me', 'GET', undefined, adminToken);
    assert.equal(adminMe.status, 200);
    assert.equal(adminMe.data.admin.role, 'admin');

    const adminOnCustomerMe = await jsonReq('/api/auth/me', 'GET', undefined, adminToken);
    assert.equal(adminOnCustomerMe.status, 403);
    const adminOnMyOrders = await jsonReq('/api/orders/my', 'GET', undefined, adminToken);
    assert.equal(adminOnMyOrders.status, 403);

    // 4. Customer Management endpoint strips secrets and aggregates real order counts
    const customersRes = await jsonReq('/api/admin/customers', 'GET', undefined, adminToken);
    assert.equal(customersRes.status, 200);
    const foundCust = customersRes.data.customers.find((c: any) => c.email === customerEmail);
    assert.ok(foundCust);
    assert.equal(foundCust.role, 'customer');
    assert.equal(foundCust.orderCount, 2);
    assert.equal(foundCust.deliveryAddress, '99 Linking Road, Bandra West, Mumbai 400050');
    assert.equal(foundCust.passwordHash, undefined);
    assert.equal(foundCust.verificationToken, undefined);
    assert.equal(foundCust.resetPasswordToken, undefined);

    // 5. Pizza Menu Management CRUD reflects in public catalog
    const createPizzaRes = await jsonReq(
      '/api/admin/pizzas',
      'POST',
      {
        name: 'Enterprise Truffle Burrata',
        category: 'Gourmet',
        description: 'Black truffle cream, fresh burrata, wild mushrooms',
        price: 649,
        prepTimeMinutes: 22,
        isPopular: true,
        isAvailable: true,
        defaultIngredients: {
          baseName: 'Sourdough Artisan Crust',
          sauceName: 'Truffle White Cream',
          cheeseName: 'Fresh Buffalo Mozzarella',
          vegetableNames: ['Wild Mushrooms'],
        },
      },
      adminToken
    );
    assert.equal(createPizzaRes.status, 201);
    const createdPizzaId = createPizzaRes.data.pizza.id;

    const publicCatalog = await jsonReq('/api/pizzas/catalog');
    assert.ok(publicCatalog.data.pizzas.some((p: any) => p.id === createdPizzaId));

    const patchPizzaRes = await jsonReq(
      `/api/admin/pizzas/${createdPizzaId}`,
      'PATCH',
      { price: 699 },
      adminToken
    );
    assert.equal(patchPizzaRes.status, 200);
    assert.equal(patchPizzaRes.data.pizza.price, 699);

    const deletePizzaRes = await jsonReq(
      `/api/admin/pizzas/${createdPizzaId}`,
      'DELETE',
      undefined,
      adminToken
    );
    assert.equal(deletePizzaRes.status, 200);

    // 6. Payment ledger & analytics & email logs
    const paymentsRes = await jsonReq('/api/admin/payments', 'GET', undefined, adminToken);
    assert.equal(paymentsRes.status, 200);
    assert.ok(paymentsRes.data.summary.paidCount >= 2);
    assert.ok(paymentsRes.data.summary.totalRevenue > 0);

    const analyticsRes = await jsonReq('/api/admin/analytics', 'GET', undefined, adminToken);
    assert.equal(analyticsRes.status, 200);
    assert.ok(Array.isArray(analyticsRes.data.topPizzas));
    assert.ok(analyticsRes.data.topPizzas.length >= 1);

    const emailLogsRes = await jsonReq('/api/admin/email-logs', 'GET', undefined, adminToken);
    assert.equal(emailLogsRes.status, 200);
    assert.ok(emailLogsRes.data.emailLogs.length >= 1);

    // 7. Confirm customer Navbar and Footer do not expose public "Admin Portal" link
    const navbarSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/Navbar.tsx'), 'utf8');
    const footerSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/Footer.tsx'), 'utf8');
    assert.equal(navbarSrc.includes('Admin Portal'), false);
    assert.equal(footerSrc.includes('Admin Portal'), false);
  });

  it('aggregates real paid preset pizza sales by pizzaId, prevents duplicate payment inflation, excludes cancelled/unpaid/failed orders, sorts top sellers, and supports admin date-range filters', async () => {
    // 1. Before any preset pizza sales, catalog must show totalSold=0 and isBestSeller=false (no fake sales)
    const initialCatalog = await jsonReq('/api/pizzas/catalog');
    assert.equal(initialCatalog.status, 200);
    const catalogPizzas = initialCatalog.data.pizzas as Array<{
      id: string;
      name: string;
      price: number;
      totalSold: number;
      isBestSeller: boolean;
    }>;
    assert.ok(catalogPizzas.length >= 2);
    for (const p of catalogPizzas) {
      assert.equal(p.totalSold, 0);
      assert.equal(p.isBestSeller, false);
    }

    const pizzaA = catalogPizzas[0];
    const pizzaB = catalogPizzas[1];

    // 2. Place first paid preset order: 2x pizzaB, 1x pizzaA
    const createRes1 = await jsonReq(
      '/api/payment/create-order',
      'POST',
      {
        items: [
          { type: 'preset', pizzaId: pizzaB.id, quantity: 2 },
          { type: 'preset', pizzaId: pizzaA.id, quantity: 1 },
        ],
        customerPhone: '+91 9876543210',
        deliveryAddress: '99 Linking Road, Bandra West, Mumbai 400050',
      },
      customerToken
    );
    assert.equal(createRes1.status, 200);
    const rzpOrderId1 = createRes1.data.razorpayOrder.id;

    const verifyPay1 = `pay_test_${crypto.randomBytes(4).toString('hex')}`;
    const verifyPayload1 = {
      items: [
        { type: 'preset', pizzaId: pizzaB.id, quantity: 2 },
        { type: 'preset', pizzaId: pizzaA.id, quantity: 1 },
      ],
      customerName: 'Test Customer',
      customerPhone: '+91 9876543210',
      deliveryAddress: '99 Linking Road, Bandra West, Mumbai 400050',
      razorpayOrderId: rzpOrderId1,
      razorpayPaymentId: verifyPay1,
      razorpaySignature: generateTestPaymentSignature(rzpOrderId1, verifyPay1),
    };

    const verify1 = await jsonReq('/api/payment/verify', 'POST', verifyPayload1, customerToken);
    assert.equal(verify1.status, 201);

    // Duplicate replay of exact same razorpayOrderId must return idempotently WITHOUT incrementing sales twice
    const duplicateReplay = await jsonReq('/api/payment/verify', 'POST', verifyPayload1, customerToken);
    assert.equal(duplicateReplay.status, 200);
    assert.equal(duplicateReplay.data.order.id, verify1.data.order.id);

    // 3. Place second paid preset order: 3x pizzaB (so pizzaB = 5 sold across 2 orders, pizzaA = 1 sold across 1 order)
    const createRes2 = await jsonReq(
      '/api/payment/create-order',
      'POST',
      {
        items: [{ type: 'preset', pizzaId: pizzaB.id, quantity: 3 }],
        customerPhone: '+91 9876543210',
        deliveryAddress: '99 Linking Road, Bandra West, Mumbai 400050',
      },
      customerToken
    );
    assert.equal(createRes2.status, 200);

    const verifyPay2 = `pay_test_${crypto.randomBytes(4).toString('hex')}`;
    const verify2 = await jsonReq(
      '/api/payment/verify',
      'POST',
      {
        items: [{ type: 'preset', pizzaId: pizzaB.id, quantity: 3 }],
        customerName: 'Test Customer',
        customerPhone: '+91 9876543210',
        deliveryAddress: '99 Linking Road, Bandra West, Mumbai 400050',
        razorpayOrderId: createRes2.data.razorpayOrder.id,
        razorpayPaymentId: verifyPay2,
        razorpaySignature: generateTestPaymentSignature(createRes2.data.razorpayOrder.id, verifyPay2),
      },
      customerToken
    );
    assert.equal(verify2.status, 201);

    // 3b. Verify failed/cancelled payment attempts via POST /api/payment/record-failure persist safely without deducting stock or blocking/inflating sales
    const failedCreate = await jsonReq(
      '/api/payment/create-order',
      'POST',
      {
        items: [{ type: 'preset', pizzaId: pizzaA.id, quantity: 5 }],
        customerPhone: '+91 9876543210',
        deliveryAddress: '99 Linking Road, Bandra West, Mumbai 400050',
      },
      customerToken
    );
    assert.equal(failedCreate.status, 200);
    const stockBeforeFail = (await jsonReq('/api/pizzas/catalog')).data.builderOptions.bases.find(
      (b: any) => b.id === firstBaseId
    ).stock;
    const recordFailRes = await jsonReq(
      '/api/payment/record-failure',
      'POST',
      {
        items: [{ type: 'preset', pizzaId: pizzaA.id, quantity: 5 }],
        customerName: 'Test Customer',
        customerPhone: '+91 9876543210',
        deliveryAddress: '99 Linking Road, Bandra West, Mumbai 400050',
        razorpayOrderId: failedCreate.data.razorpayOrder.id,
        outcome: 'failed',
        reason: 'Card authorization declined in test mode.',
      },
      customerToken
    );
    assert.equal(recordFailRes.status, 201);
    assert.equal(recordFailRes.data.order.status, 'Failed');
    assert.equal(recordFailRes.data.order.payment.status, 'failed');

    const stockAfterFail = (await jsonReq('/api/pizzas/catalog')).data.builderOptions.bases.find(
      (b: any) => b.id === firstBaseId
    ).stock;
    assert.equal(stockAfterFail, stockBeforeFail);

    // Attempting to verify a previously failed Razorpay order must return 409
    const verifyFailedOrder = await jsonReq(
      '/api/payment/verify',
      'POST',
      {
        items: [{ type: 'preset', pizzaId: pizzaA.id, quantity: 5 }],
        customerName: 'Test Customer',
        customerPhone: '+91 9876543210',
        deliveryAddress: '99 Linking Road, Bandra West, Mumbai 400050',
        razorpayOrderId: failedCreate.data.razorpayOrder.id,
        razorpayPaymentId: 'pay_replay_fail',
        razorpaySignature: generateTestPaymentSignature(
          failedCreate.data.razorpayOrder.id,
          'pay_replay_fail'
        ),
      },
      customerToken
    );
    assert.equal(verifyFailedOrder.status, 409);

    // 4. Insert cancelled, failed, and pending orders directly into store to verify strict exclusion
    const storeRaw = JSON.parse(fs.readFileSync(storePath, 'utf8'));
    const nowIso = new Date().toISOString();
    storeRaw.orders.push(
      {
        id: 'fake_cancelled_order_1',
        orderNumber: 'PN-CANCEL-1',
        userId: verify1.data.order.userId,
        customerName: 'Cancelled Buyer',
        customerEmail: 'cancel@example.com',
        customerPhone: '+91 9000000001',
        deliveryAddress: '10 Cancelled Lane',
        items: [
          {
            type: 'preset',
            pizzaId: pizzaA.id,
            name: pizzaA.name,
            quantity: 50,
            unitPrice: pizzaA.price,
            lineTotal: pizzaA.price * 50,
          },
        ],
        subtotal: pizzaA.price * 50,
        tax: 0,
        deliveryFee: 0,
        totalAmount: pizzaA.price * 50,
        status: 'Cancelled',
        statusHistory: [],
        payment: {
          method: 'razorpay_test',
          razorpayOrderId: 'order_cancelled_1',
          razorpayPaymentId: 'pay_cancelled_1',
          razorpaySignature: 'sig_1',
          status: 'paid',
          verifiedAt: nowIso,
        },
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'fake_failed_order_2',
        orderNumber: 'PN-FAIL-2',
        userId: verify1.data.order.userId,
        customerName: 'Failed Buyer',
        customerEmail: 'fail@example.com',
        customerPhone: '+91 9000000002',
        deliveryAddress: '10 Failed Lane',
        items: [
          {
            type: 'preset',
            pizzaId: pizzaA.id,
            name: pizzaA.name,
            quantity: 40,
            unitPrice: pizzaA.price,
            lineTotal: pizzaA.price * 40,
          },
        ],
        subtotal: pizzaA.price * 40,
        tax: 0,
        deliveryFee: 0,
        totalAmount: pizzaA.price * 40,
        status: 'Order Received',
        statusHistory: [],
        payment: {
          method: 'razorpay_test',
          razorpayOrderId: 'order_failed_2',
          razorpayPaymentId: 'pay_failed_2',
          razorpaySignature: 'sig_2',
          status: 'failed',
          verifiedAt: null,
        },
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: 'fake_pending_order_3',
        orderNumber: 'PN-PEND-3',
        userId: verify1.data.order.userId,
        customerName: 'Pending Buyer',
        customerEmail: 'pend@example.com',
        customerPhone: '+91 9000000003',
        deliveryAddress: '10 Pending Lane',
        items: [
          {
            type: 'preset',
            pizzaId: pizzaA.id,
            name: pizzaA.name,
            quantity: 30,
            unitPrice: pizzaA.price,
            lineTotal: pizzaA.price * 30,
          },
        ],
        subtotal: pizzaA.price * 30,
        tax: 0,
        deliveryFee: 0,
        totalAmount: pizzaA.price * 30,
        status: 'Order Received',
        statusHistory: [],
        payment: {
          method: 'razorpay_test',
          razorpayOrderId: 'order_pending_3',
          razorpayPaymentId: 'pay_pending_3',
          razorpaySignature: 'sig_3',
          status: 'pending',
          verifiedAt: null,
        },
        createdAt: nowIso,
        updatedAt: nowIso,
      }
    );
    fs.writeFileSync(storePath, JSON.stringify(storeRaw, null, 2));

    // 5. Verify /api/pizzas/top-selling sorts highest sold first and excludes cancelled/failed/pending
    const topSellingRes = await jsonReq('/api/pizzas/top-selling');
    assert.equal(topSellingRes.status, 200);
    const rankedTop = topSellingRes.data.pizzas as Array<{
      id: string;
      totalSold: number;
      orderCount: number;
      isBestSeller: boolean;
    }>;
    assert.equal(rankedTop[0].id, pizzaB.id);
    assert.equal(rankedTop[0].totalSold, 5);
    assert.equal(rankedTop[0].orderCount, 2);
    assert.equal(rankedTop[0].isBestSeller, true);

    assert.equal(rankedTop[1].id, pizzaA.id);
    assert.equal(rankedTop[1].totalSold, 1);
    assert.equal(rankedTop[1].orderCount, 1);
    assert.equal(rankedTop[1].isBestSeller, true);

    // Any pizza with 0 sales must NOT have isBestSeller=true
    const unsoldPizza = rankedTop.find((p) => p.totalSold === 0);
    if (unsoldPizza) {
      assert.equal(unsoldPizza.isBestSeller, false);
    }

    // 6. Verify Admin Pizza Sales Analytics + Date-Range Filters
    const todayYmd = new Date().toISOString().slice(0, 10);
    const adminSalesToday = await jsonReq(
      `/api/admin/analytics?startDate=${todayYmd}&endDate=${todayYmd}`,
      'GET',
      undefined,
      adminToken
    );
    assert.equal(adminSalesToday.status, 200);
    const psa = adminSalesToday.data.pizzaSalesAnalytics;
    assert.ok(psa);
    assert.equal(psa.bestSellingPizza.pizzaId, pizzaB.id);
    assert.equal(psa.bestSellingPizza.totalSold, 5);
    assert.equal(psa.bestSellingPizza.orderCount, 2);
    assert.equal(psa.bestSellingPizza.totalRevenue, pizzaB.price * 5);
    assert.equal(psa.totalUnitsSold, 6);
    assert.equal(psa.rankings[0].rank, 1);
    assert.equal(psa.rankings[1].rank, 2);
    assert.equal(psa.rankings[1].pizzaId, pizzaA.id);
    assert.equal(psa.rankings[1].totalSold, 1);

    // Out-of-range future date window must yield 0 sales & null bestSellingPizza
    const futureSales = await jsonReq(
      '/api/admin/analytics?startDate=2099-01-01&endDate=2099-01-31',
      'GET',
      undefined,
      adminToken
    );
    assert.equal(futureSales.status, 200);
    assert.equal(futureSales.data.pizzaSalesAnalytics.totalUnitsSold, 0);
    assert.equal(futureSales.data.pizzaSalesAnalytics.bestSellingPizza, null);
    assert.equal(futureSales.data.pizzaSalesAnalytics.paidOrdersCount, 0);

    // 7. Admin cancelling a previously paid order via PATCH /api/orders/:id/status excludes it from sales & activeOrders
    const cancelOrderRes = await jsonReq(
      `/api/orders/${verify2.data.order.id}/status`,
      'PATCH',
      { status: 'Cancelled' },
      adminToken
    );
    assert.equal(cancelOrderRes.status, 200);
    assert.equal(cancelOrderRes.data.order.status, 'Cancelled');

    const topAfterCancel = await jsonReq('/api/pizzas/top-selling');
    assert.equal(topAfterCancel.status, 200);
    const pizzaBAfterCancel = topAfterCancel.data.pizzas.find((p: any) => p.id === pizzaB.id);
    assert.equal(pizzaBAfterCancel.totalSold, 2);
  });

  it('allows verified logged-in customer to set/update a password and sign in with email and password', async () => {
    const unauthSet = await jsonReq('/api/auth/set-password', 'POST', { newPassword: 'DirectLogin99' });
    assert.equal(unauthSet.status, 401);

    const shortSet = await jsonReq(
      '/api/auth/set-password',
      'POST',
      { newPassword: '123' },
      customerToken
    );
    assert.equal(shortSet.status, 400);

    const okSet = await jsonReq(
      '/api/auth/set-password',
      'POST',
      { newPassword: 'DirectLogin99' },
      customerToken
    );
    assert.equal(okSet.status, 200);

    const directLogin = await jsonReq('/api/auth/login', 'POST', {
      email: customerEmail,
      password: 'DirectLogin99',
    });
    assert.equal(directLogin.status, 200);
    assert.ok(directLogin.data.token);
    assert.equal(directLogin.data.user.email, customerEmail);
  });
});
