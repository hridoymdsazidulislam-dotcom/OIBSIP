import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import type { Request, Response } from 'express';
import { env } from '../config/env.ts';
import { type AuthenticatedRequest, signAuthToken } from '../middleware/authMiddleware.ts';
import { dataService, type UserRecord } from '../services/dataService.ts';
import {
  getMissingSmtpVars,
  sendStrictEmail,
  SmtpDeliveryError,
} from '../services/emailService.ts';

function resolveRequestAppUrl(req: Request): string {
  const configured = env.appUrl;
  const isLocalDefault =
    configured.startsWith('http://localhost') || configured.startsWith('http://127.0.0.1');
  if (!isLocalDefault) {
    return configured;
  }
  const forwardedHost = req.get('x-forwarded-host') || req.get('host');
  if (forwardedHost && /^[a-zA-Z0-9.-]+(:\d+)?$/.test(forwardedHost.trim())) {
    const protoHeader = (req.get('x-forwarded-proto') || req.protocol || 'https')
      .split(',')[0]
      .trim()
      .toLowerCase();
    const proto = protoHeader === 'http' || protoHeader === 'https' ? protoHeader : 'https';
    return `${proto}://${forwardedHost.trim()}`;
  }
  return configured;
}

function isValidEmail(val: unknown): val is string {
  return typeof val === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());
}

function isNonEmptyString(val: unknown, minLen = 1): val is string {
  return typeof val === 'string' && val.trim().length >= minLen;
}

function toPublicUserProfile(user: UserRecord) {
  const resolvedAddress = (user.deliveryAddress || user.address || '').trim();
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone || '',
    address: resolvedAddress,
    deliveryAddress: resolvedAddress,
    isVerified: user.isVerified,
    role: 'customer' as const,
  };
}

function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildVerificationEmailHtml(name: string, verifyUrl: string): string {
  const safeName = escapeHtml(name);
  const safeUrl = escapeHtml(verifyUrl);
  return `
    <div style="font-family:sans-serif;max-width:560px;margin:0 auto;color:#1c1917;background:#faf8f5;padding:24px;border-radius:12px;">
      <h2 style="color:#e85d24;margin-top:0;">Welcome to PIZZA NOVA</h2>
      <p>Hi ${safeName},</p>
      <p>Please verify your email address to activate ordering and live order tracking.</p>
      <p style="margin:24px 0;">
        <a href="${safeUrl}" style="display:inline-block;background:#e85d24;color:#ffffff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;">Verify Email Address</a>
      </p>
      <p style="font-size:13px;color:#57534e;word-break:break-all;">Or copy and paste this link into your browser:<br/><a href="${safeUrl}" style="color:#e85d24;">${safeUrl}</a></p>
      <p style="font-size:12px;color:#78716c;margin-bottom:0;">This verification link expires in 24 hours.</p>
    </div>
  `;
}

export async function register(req: Request, res: Response): Promise<void> {
  const { name, email, password, phone, address, deliveryAddress } = req.body ?? {};

  if (!isNonEmptyString(name, 2)) {
    res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
    return;
  }
  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }
  if (!isNonEmptyString(password, 6)) {
    res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existing = await dataService.findUserByEmail(normalizedEmail);
  if (existing) {
    if (!existing.isVerified) {
      res.status(409).json({
        error:
          'An unverified account with this email already exists. Please use Resend Verification Email to receive a new link.',
        needsVerification: true,
      });
      return;
    }
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const missingSmtp = getMissingSmtpVars();
  if (missingSmtp.length > 0) {
    res.status(503).json({
      error: `Email verification requires SMTP configuration on the server (missing ${missingSmtp.join(', ')}). Please configure SMTP settings in Secrets.`,
    });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const rawVerificationToken = crypto.randomBytes(32).toString('hex');
  const verificationTokenHash = hashToken(rawVerificationToken);
  const verificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const initialAddress =
    typeof deliveryAddress === 'string' && deliveryAddress.trim()
      ? deliveryAddress.trim()
      : typeof address === 'string'
      ? address.trim()
      : '';

  const user = await dataService.createUser({
    name: name.trim(),
    email: normalizedEmail,
    passwordHash,
    phone: typeof phone === 'string' ? phone.trim() : '',
    address: initialAddress,
    deliveryAddress: initialAddress,
    isVerified: false,
    verificationToken: verificationTokenHash,
    verificationExpires,
    resetPasswordToken: null,
    resetPasswordExpires: null,
  });

  const verifyUrl = `${resolveRequestAppUrl(req)}/verify-email?token=${encodeURIComponent(rawVerificationToken)}`;

  try {
    await sendStrictEmail({
      to: user.email,
      subject: 'Verify your PIZZA NOVA account',
      type: 'verification',
      summary: `Account verification link sent to ${user.email}`,
      text: `Welcome to PIZZA NOVA, ${user.name}! Please verify your email by visiting: ${verifyUrl} (expires in 24 hours).`,
      html: buildVerificationEmailHtml(user.name, verifyUrl),
    });
  } catch (err) {
    // Roll back unverified registration if SMTP delivery fails so the user can retry cleanly
    await dataService.deleteUser(user.id).catch(() => false);
    if (err instanceof SmtpDeliveryError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    res.status(502).json({
      error: 'Could not send verification email due to an unexpected mail server error.',
    });
    return;
  }

  res.status(201).json({
    message:
      'Account created! We sent a verification link to your email address. Please check your inbox and click the link to activate your account.',
    requiresVerification: true,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      isVerified: false,
    },
  });
}

export async function verifyEmail(req: Request, res: Response): Promise<void> {
  const tokenRaw = req.body?.token ?? req.params?.token ?? req.query?.token;
  if (typeof tokenRaw !== 'string' || !tokenRaw.trim()) {
    res.status(400).json({ error: 'Verification token is required.' });
    return;
  }

  const trimmedToken = tokenRaw.trim();
  const tokenHash = hashToken(trimmedToken);
  const user = await dataService.findUserByVerificationToken(tokenHash);
  if (!user) {
    res.status(400).json({
      error: 'Invalid or already used verification link. Please request a new verification email.',
    });
    return;
  }

  if (!user.verificationExpires || new Date(user.verificationExpires).getTime() < Date.now()) {
    await dataService.updateUser(user.id, {
      verificationToken: null,
      verificationExpires: null,
    });
    res.status(400).json({
      error: 'This verification link has expired. Please request a new verification email.',
      expired: true,
    });
    return;
  }

  const verifiedUser =
    (await dataService.updateUser(user.id, {
      isVerified: true,
      verificationToken: null,
      verificationExpires: null,
    })) || { ...user, isVerified: true };

  const authToken = signAuthToken({
    id: verifiedUser.id,
    email: verifiedUser.email,
    name: verifiedUser.name,
    role: 'customer',
  });

  res.json({
    message: 'Email verified successfully! Your PIZZA NOVA account is now active.',
    token: authToken,
    user: toPublicUserProfile(verifiedUser),
  });
}

export async function resendVerification(req: Request, res: Response): Promise<void> {
  const { email } = req.body ?? {};
  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Valid email address is required.' });
    return;
  }

  const missingSmtp = getMissingSmtpVars();
  if (missingSmtp.length > 0) {
    res.status(503).json({
      error: `Email delivery is not configured on the server (missing ${missingSmtp.join(', ')}). Please configure SMTP settings in Secrets.`,
    });
    return;
  }

  const user = await dataService.findUserByEmail(email.trim().toLowerCase());
  if (!user) {
    res.json({
      message: 'If an unverified account exists for that email, a verification link has been sent.',
    });
    return;
  }
  if (user.isVerified) {
    res.status(400).json({ error: 'This account is already verified. Please sign in.' });
    return;
  }

  const previousTokenHash = user.verificationToken;
  const previousExpires = user.verificationExpires;
  const rawVerificationToken = crypto.randomBytes(32).toString('hex');
  const verificationTokenHash = hashToken(rawVerificationToken);
  const verificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  await dataService.updateUser(user.id, {
    verificationToken: verificationTokenHash,
    verificationExpires,
  });

  const verifyUrl = `${resolveRequestAppUrl(req)}/verify-email?token=${encodeURIComponent(rawVerificationToken)}`;

  try {
    await sendStrictEmail({
      to: user.email,
      subject: 'PIZZA NOVA — New Verification Link',
      type: 'verification',
      summary: `Resent verification link to ${user.email}`,
      text: `Verify your PIZZA NOVA account: ${verifyUrl} (expires in 24 hours).`,
      html: buildVerificationEmailHtml(user.name, verifyUrl),
    });
  } catch (err) {
    await dataService
      .updateUser(user.id, {
        verificationToken: previousTokenHash,
        verificationExpires: previousExpires,
      })
      .catch(() => undefined);

    if (err instanceof SmtpDeliveryError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    res.status(502).json({
      error: 'Could not send verification email due to an unexpected mail server error.',
    });
    return;
  }

  res.json({
    message: 'A new verification link has been sent to your email address. Please check your inbox.',
  });
}

export async function login(req: Request, res: Response): Promise<void> {
  const { email, password } = req.body ?? {};
  if (!isValidEmail(email) || typeof password !== 'string' || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const user = await dataService.findUserByEmail(email.trim().toLowerCase());
  if (!user) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  if (!user.isVerified) {
    res.status(403).json({
      error: 'Please verify your email address before signing in.',
      needsVerification: true,
    });
    return;
  }

  const token = signAuthToken({
    id: user.id,
    email: user.email,
    name: user.name,
    role: 'customer',
  });

  res.json({
    token,
    user: toPublicUserProfile(user),
  });
}

function getFirebaseApiKey(): string | null {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as { apiKey?: unknown };
    return typeof parsed.apiKey === 'string' && parsed.apiKey.trim() ? parsed.apiKey.trim() : null;
  } catch {
    return null;
  }
}

export async function googleLogin(req: Request, res: Response): Promise<void> {
  const { idToken } = req.body ?? {};
  if (!isNonEmptyString(idToken, 20)) {
    res.status(400).json({ error: 'A valid Google ID token is required.' });
    return;
  }

  const apiKey = getFirebaseApiKey();
  if (!apiKey) {
    res.status(503).json({ error: 'Google sign-in is not configured on this server.' });
    return;
  }

  try {
    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: idToken.trim() }),
      }
    );

    if (!verifyRes.ok) {
      res.status(401).json({ error: 'Invalid or expired Google credentials. Please try again.' });
      return;
    }

    const payload = (await verifyRes.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
        displayName?: string;
      }>;
    };

    const firebaseUser = payload.users?.[0];
    if (!firebaseUser || !isValidEmail(firebaseUser.email) || firebaseUser.emailVerified !== true) {
      res.status(401).json({ error: 'Google account email must be verified to sign in.' });
      return;
    }

    const normalizedEmail = firebaseUser.email.trim().toLowerCase();
    let user = await dataService.findUserByEmail(normalizedEmail);

    if (!user) {
      const randomSecret = crypto.randomBytes(32).toString('hex');
      const passwordHash = await bcrypt.hash(randomSecret, 10);
      const fallbackName = normalizedEmail.split('@')[0] || 'Pizza Lover';
      const displayName =
        typeof firebaseUser.displayName === 'string' && firebaseUser.displayName.trim().length >= 2
          ? firebaseUser.displayName.trim()
          : fallbackName;

      user = await dataService.createUser({
        name: displayName,
        email: normalizedEmail,
        passwordHash,
        phone: '',
        address: '',
        deliveryAddress: '',
        isVerified: true,
        verificationToken: null,
        verificationExpires: null,
        resetPasswordToken: null,
        resetPasswordExpires: null,
      });
    } else if (!user.isVerified) {
      const updated = await dataService.updateUser(user.id, {
        isVerified: true,
        verificationToken: null,
        verificationExpires: null,
      });
      if (updated) {
        user = updated;
      }
    }

    const token = signAuthToken({
      id: user.id,
      email: user.email,
      name: user.name,
      role: 'customer',
    });

    res.json({
      token,
      user: toPublicUserProfile({ ...user, isVerified: true }),
    });
  } catch (err) {
    console.error('Google sign-in verification error:', err);
    res.status(502).json({ error: 'Could not verify Google sign-in right now. Please try again.' });
  }
}

export async function forgotPassword(req: Request, res: Response): Promise<void> {
  const { email } = req.body ?? {};
  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }

  const missingSmtp = getMissingSmtpVars();
  if (missingSmtp.length > 0) {
    res.status(503).json({
      error: `Password reset email requires SMTP configuration on the server (missing ${missingSmtp.join(', ')}). Please configure SMTP settings in Secrets.`,
    });
    return;
  }

  const user = await dataService.findUserByEmail(email.trim().toLowerCase());
  if (user) {
    const previousToken = user.resetPasswordToken;
    const previousExpires = user.resetPasswordExpires;
    const rawResetToken = crypto.randomBytes(32).toString('hex');
    const resetTokenHash = hashToken(rawResetToken);
    const resetExpires = new Date(Date.now() + 60 * 60 * 1000).toISOString();

    await dataService.updateUser(user.id, {
      resetPasswordToken: resetTokenHash,
      resetPasswordExpires: resetExpires,
    });

    const resetUrl = `${resolveRequestAppUrl(req)}/reset-password?token=${encodeURIComponent(rawResetToken)}`;
    const safeName = escapeHtml(user.name);
    const safeResetUrl = escapeHtml(resetUrl);
    try {
      await sendStrictEmail({
        to: user.email,
        subject: 'PIZZA NOVA — Password Reset Request',
        type: 'reset',
        summary: `Password reset link sent to ${user.email}`,
        text: `Reset your PIZZA NOVA password using this link (valid for 1 hour): ${resetUrl}`,
        html: `
          <div style="font-family:sans-serif;max-width:560px;margin:0 auto;color:#1c1917;">
            <h2 style="color:#e85d24;">Password Reset Request</h2>
            <p>Hi ${safeName},</p>
            <p>Click the button below to choose a new password. This link expires in 1 hour.</p>
            <p style="margin:24px 0;">
              <a href="${safeResetUrl}" style="background:#1c1917;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;">Reset Password</a>
            </p>
          </div>
        `,
      });
    } catch (err) {
      await dataService
        .updateUser(user.id, {
          resetPasswordToken: previousToken,
          resetPasswordExpires: previousExpires,
        })
        .catch(() => undefined);

      if (err instanceof SmtpDeliveryError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(502).json({
        error: 'Could not send password reset email due to a mail server error.',
      });
      return;
    }
  }

  res.json({
    message:
      'If an account exists for that email, a time-limited password reset link has been sent.',
  });
}

export async function resetPassword(req: Request, res: Response): Promise<void> {
  const { token, newPassword } = req.body ?? {};
  if (typeof token !== 'string' || !token.trim()) {
    res.status(400).json({ error: 'Reset token is required.' });
    return;
  }
  if (!isNonEmptyString(newPassword, 6)) {
    res.status(400).json({ error: 'New password must be at least 6 characters long.' });
    return;
  }

  const tokenHash = hashToken(token.trim());
  const user = await dataService.findUserByResetToken(tokenHash);
  if (!user) {
    res.status(400).json({ error: 'Invalid or already used password reset token.' });
    return;
  }

  if (user.resetPasswordExpires && new Date(user.resetPasswordExpires).getTime() < Date.now()) {
    await dataService.updateUser(user.id, {
      resetPasswordToken: null,
      resetPasswordExpires: null,
    });
    res.status(400).json({ error: 'Password reset link has expired. Please request a new one.' });
    return;
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);
  await dataService.updateUser(user.id, {
    passwordHash,
    resetPasswordToken: null,
    resetPasswordExpires: null,
  });

  res.json({ message: 'Password updated successfully. You can now sign in with your new password.' });
}

export async function getMe(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.auth) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const user = await dataService.findUserById(req.auth.id);
  if (!user) {
    res.status(404).json({ error: 'User account not found' });
    return;
  }
  res.json({
    user: toPublicUserProfile(user),
  });
}

export async function updateProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.auth) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const { name, phone, address, deliveryAddress } = req.body ?? {};
  const updates: Record<string, string> = {};
  if (typeof name === 'string' && name.trim().length >= 2) updates.name = name.trim();
  if (typeof phone === 'string' && phone.trim().length > 0) updates.phone = phone.trim();

  const rawDelivery = typeof deliveryAddress === 'string' ? deliveryAddress.trim() : '';
  const rawAddress = typeof address === 'string' ? address.trim() : '';
  const candidateAddress = rawDelivery || rawAddress;
  if (candidateAddress.length > 0) {
    updates.deliveryAddress = candidateAddress;
    updates.address = candidateAddress;
  }

  const updated = await dataService.updateUser(req.auth.id, updates);
  if (!updated) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  res.json({
    user: toPublicUserProfile(updated),
  });
}

export async function setAccountPassword(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.auth) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const { newPassword } = req.body ?? {};
  if (!isNonEmptyString(newPassword, 6)) {
    res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    return;
  }

  const user = await dataService.findUserById(req.auth.id);
  if (!user) {
    res.status(404).json({ error: 'User account not found.' });
    return;
  }
  if (!user.isVerified) {
    res.status(403).json({ error: 'Please verify your email address before setting a password.' });
    return;
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);
  await dataService.updateUser(user.id, { passwordHash });

  res.json({
    message: 'Password updated! You can now sign in anytime using your email and password.',
  });
}
