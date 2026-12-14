import type { Server as HttpServer } from 'http';
import jwt from 'jsonwebtoken';
import { Server as SocketIOServer } from 'socket.io';
import { env } from '../config/env.ts';
import { type AuthTokenPayload } from '../middleware/authMiddleware.ts';
import { type OrderRecord } from './dataService.ts';

let io: SocketIOServer | null = null;

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: {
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
          callback(new Error('Origin not allowed'));
        }
      },
      methods: ['GET', 'POST'],
    },
  });

  io.on('connection', (socket) => {
    const token =
      typeof socket.handshake.auth?.token === 'string' ? socket.handshake.auth.token : '';

    if (token) {
      try {
        const decoded = jwt.verify(token, env.jwtSecret, {
          algorithms: ['HS256'],
        }) as AuthTokenPayload;
        if (decoded.role === 'admin') {
          socket.join('admins');
        } else if (decoded.role === 'customer' || decoded.role === 'user') {
          socket.join(`user:${decoded.id}`);
        }
      } catch {
        // Unauthenticated socket remains outside protected rooms
      }
    }
  });

  return io;
}

export function emitOrderCreated(order: OrderRecord): void {
  if (!io) return;
  io.to('admins').emit('order:created', order);
  io.to(`user:${order.userId}`).emit('order:created', order);
}

export function emitOrderStatusUpdated(order: OrderRecord): void {
  if (!io) return;
  io.to('admins').emit('order:statusUpdated', order);
  io.to(`user:${order.userId}`).emit('order:statusUpdated', order);
}

export function emitInventoryUpdated(): void {
  if (!io) return;
  io.to('admins').emit('inventory:updated', { timestamp: new Date().toISOString() });
}

export function emitCatalogSalesUpdated(): void {
  if (!io) return;
  io.emit('catalog:salesUpdated', { timestamp: new Date().toISOString() });
}
