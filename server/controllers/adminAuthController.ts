import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { type Request, type Response } from 'express';
import { env } from '../config/env.ts';
import { type AuthenticatedRequest, signAuthToken } from '../middleware/authMiddleware.ts';
import { dataService } from '../services/dataService.ts';

function timingSafePasswordMatch(input: string, secret: string): boolean {
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(secret).digest();
  return crypto.timingSafeEqual(a, b);
}

export async function getAdminStatus(_req: Request, res: Response): Promise<void> {
  const adminCount = await dataService.countAdmins();
  const envConfigured = Boolean(env.adminEmail && env.adminPassword);
  const needsSetup = !envConfigured && adminCount === 0;

  res.json({
    needsSetup,
    envConfigured,
  });
}

export async function setupInitialAdmin(req: Request, res: Response): Promise<void> {
  const envConfigured = Boolean(env.adminEmail && env.adminPassword);
  const existingCount = await dataService.countAdmins();

  if (envConfigured || existingCount > 0) {
    res.status(403).json({
      error: 'Administrator account is already configured. Please use the Admin Login form.',
    });
    return;
  }

  const { name, email, password } = req.body ?? {};
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    res.status(400).json({ error: 'Please provide a valid administrator email.' });
    return;
  }
  if (typeof password !== 'string' || password.length < 6) {
    res.status(400).json({ error: 'Administrator password must be at least 6 characters.' });
    return;
  }

  const cleanEmail = email.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(password, 10);
  const admin = await dataService.upsertAdmin({
    name: typeof name === 'string' && name.trim().length >= 2 ? name.trim() : 'Kitchen Admin',
    email: cleanEmail,
    passwordHash,
  });

  await dataService.upsertNotificationSettings({
    adminEmail: cleanEmail,
  });

  const token = signAuthToken({
    id: admin.id,
    email: admin.email,
    name: admin.name,
    role: 'admin',
  });

  res.status(201).json({
    message: 'Administrator account created and locked.',
    token,
    admin: {
      id: admin.id,
      name: admin.name,
      email: admin.email,
      role: 'admin',
    },
  });
}

export async function adminLogin(req: Request, res: Response): Promise<void> {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const cleanEmail = email.trim().toLowerCase();

  // Configured env credentials always take precedence if present
  if (env.adminEmail && env.adminPassword && cleanEmail === env.adminEmail) {
    if (!timingSafePasswordMatch(password, env.adminPassword)) {
      res.status(401).json({ error: 'Invalid administrator credentials.' });
      return;
    }
    const existing = await dataService.findAdminByEmail(cleanEmail);
    const adminId = existing?.id || 'env-admin';
    const adminName = existing?.name || 'Kitchen Administrator';
    const token = signAuthToken({
      id: adminId,
      email: cleanEmail,
      name: adminName,
      role: 'admin',
    });
    res.json({
      token,
      admin: {
        id: adminId,
        name: adminName,
        email: cleanEmail,
        role: 'admin',
      },
    });
    return;
  }

  const admin = await dataService.findAdminByEmail(cleanEmail);
  if (!admin) {
    res.status(401).json({ error: 'Invalid administrator credentials.' });
    return;
  }

  const valid = await bcrypt.compare(password, admin.passwordHash);
  if (!valid) {
    res.status(401).json({ error: 'Invalid administrator credentials.' });
    return;
  }

  const token = signAuthToken({
    id: admin.id,
    email: admin.email,
    name: admin.name,
    role: 'admin',
  });

  res.json({
    token,
    admin: {
      id: admin.id,
      name: admin.name,
      email: admin.email,
      role: 'admin',
    },
  });
}

export async function getAdminMe(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.auth || req.auth.role !== 'admin') {
    res.status(403).json({ error: 'Administrator access required' });
    return;
  }
  const existing = await dataService.findAdminByEmail(req.auth.email);
  res.json({
    admin: {
      id: existing?.id || req.auth.id,
      name: existing?.name || req.auth.name,
      email: req.auth.email,
      role: 'admin',
    },
  });
}
