import fs from 'fs';
import http from 'http';
import path from 'path';
import cors from 'cors';
import express from 'express';
import { connectDatabase, getDbMode, getDbNotice } from './server/config/db.ts';
import { env } from './server/config/env.ts';
import { errorMiddleware } from './server/middleware/errorMiddleware.ts';
import adminRoutes from './server/routes/adminRoutes.ts';
import authRoutes from './server/routes/authRoutes.ts';
import inventoryRoutes from './server/routes/inventoryRoutes.ts';
import orderRoutes from './server/routes/orderRoutes.ts';
import paymentRoutes from './server/routes/paymentRoutes.ts';
import pizzaRoutes from './server/routes/pizzaRoutes.ts';
import { seedDatabase } from './server/services/seedService.ts';
import { getSmtpNotice, verifySmtpTransport } from './server/services/emailService.ts';
import {
  getRazorpayNotice,
  isRazorpayReady,
  verifyRazorpayGateway,
} from './server/services/razorpayService.ts';
import { initSocketServer } from './server/services/socketService.ts';
import { startStockCronJob } from './server/services/stockCronService.ts';

export async function createServerApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    cors({
      origin: (origin, callback) => {
        if (
          !origin ||
          origin === env.appUrl ||
          origin.startsWith('http://localhost:') ||
          origin.startsWith('http://127.0.0.1:') ||
          origin.endsWith('.run.app')
        ) {
          callback(null, true);
        } else {
          callback(new Error('CORS origin not allowed'));
        }
      },
      credentials: true,
    })
  );

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  app.use(express.json({ limit: '1mb' }));

  await connectDatabase();
  await seedDatabase();
  await verifySmtpTransport();
  await verifyRazorpayGateway();
  await startStockCronJob();

  app.get('/api/health', (_req, res) => {
    const razorpayReady = isRazorpayReady();
    res.json({
      status: 'ok',
      dbMode: getDbMode(),
      dbNotice: getDbNotice(),
      razorpayMode: razorpayReady ? 'sdk_test' : 'unavailable',
      razorpayConfigured: razorpayReady,
      razorpayNotice: getRazorpayNotice(),
      smtpConfigured: env.hasSmtpConfig && !getSmtpNotice(),
      smtpNotice: getSmtpNotice(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/pizzas', pizzaRoutes);
  app.use('/api/orders', orderRoutes);
  app.use('/api/payment', paymentRoutes);
  app.use('/api/inventory', inventoryRoutes);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  app.use(errorMiddleware);

  return app;
}

async function start() {
  const app = await createServerApp();
  const httpServer = http.createServer(app);
  initSocketServer(httpServer);

  const distDir = path.resolve(process.cwd(), 'dist');
  const distIndexPath = path.join(distDir, 'index.html');
  const hasBuiltDist = fs.existsSync(distIndexPath);
  const isDevLifecycle = process.env.npm_lifecycle_event === 'dev';
  const isExplicitProduction = process.env.NODE_ENV === 'production';
  const isDeployedCloudRun =
    Boolean(process.env.K_SERVICE) && !process.env.K_SERVICE!.startsWith('ais-dev-');

  const serveProductionDist =
    hasBuiltDist && !isDevLifecycle && (isExplicitProduction || isDeployedCloudRun);

  if (!serveProductionDist) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(distIndexPath);
    });
  }

  httpServer.listen(env.port, '0.0.0.0', () => {
    console.log(`PIZZA NOVA server running on http://0.0.0.0:${env.port}`);
  });
}

// Start server only when executed directly (allows integration tests to import createServerApp)
const isMainModule =
  process.argv[1] &&
  (process.argv[1].endsWith('server.ts') || process.argv[1].endsWith('server.js'));

if (isMainModule) {
  start().catch((err) => {
    console.error('Failed to start PIZZA NOVA server:', err);
    process.exit(1);
  });
}
