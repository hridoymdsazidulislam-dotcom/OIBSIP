import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.ts';
import { dataService } from '../services/dataService.ts';

export interface AuthTokenPayload {
  id: string;
  email: string;
  name: string;
  role: 'customer' | 'user' | 'admin';
}

export interface AuthenticatedRequest extends Request {
  auth?: AuthTokenPayload;
}

export function signAuthToken(payload: AuthTokenPayload): string {
  return jwt.sign(payload, env.jwtSecret, { algorithm: 'HS256', expiresIn: '7d' });
}

export function authenticateBearer(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const token = header.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Invalid authentication token' });
    return;
  }

  try {
    const decoded = jwt.verify(token, env.jwtSecret, {
      algorithms: ['HS256'],
    }) as AuthTokenPayload;
    if (!decoded || typeof decoded.id !== 'string' || typeof decoded.email !== 'string') {
      res.status(401).json({ error: 'Invalid authentication payload.' });
      return;
    }
    req.auth = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
  }
}

export function requireUserRole(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.auth || (req.auth.role !== 'customer' && req.auth.role !== 'user')) {
    res.status(403).json({ error: 'Customer account access required' });
    return;
  }
  next();
}

export async function requireAdminRole(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!req.auth || req.auth.role !== 'admin') {
    res.status(403).json({ error: 'Administrator access required' });
    return;
  }

  const tokenEmail = req.auth.email.toLowerCase().trim();
  const matchesEnvAdmin = Boolean(env.adminEmail && tokenEmail === env.adminEmail);
  const existingAdmin = matchesEnvAdmin
    ? true
    : Boolean(await dataService.findAdminByEmail(tokenEmail));

  if (!existingAdmin) {
    res.status(403).json({ error: 'Administrator privileges revoked or invalid' });
    return;
  }

  next();
}
