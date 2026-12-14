import crypto from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

function cleanEnv(value: string | undefined, expectedName?: string): string {
  let cleaned = (value || '').trim().replace(/^['"]|['"]$/g, '');
  if (expectedName && cleaned.toUpperCase().startsWith(`${expectedName.toUpperCase()}=`)) {
    cleaned = cleaned.slice(expectedName.length + 1).trim().replace(/^['"]|['"]$/g, '');
  }
  return cleaned;
}

// Generate an ephemeral in-memory secret if JWT_SECRET is not configured in env
const ephemeralJwtSecret = crypto.randomBytes(32).toString('hex');
const ephemeralRazorpayTestSecret = crypto.randomBytes(24).toString('hex');

const razorpayKeyId = cleanEnv(process.env.RAZORPAY_KEY_ID, 'RAZORPAY_KEY_ID');
const razorpayKeySecret = cleanEnv(process.env.RAZORPAY_KEY_SECRET, 'RAZORPAY_KEY_SECRET');
const smtpHost = cleanEnv(process.env.SMTP_HOST, 'SMTP_HOST');
const smtpUser = cleanEnv(process.env.SMTP_USER, 'SMTP_USER');
const rawSmtpPass = cleanEnv(process.env.SMTP_PASS, 'SMTP_PASS');
const isGmailAppPasswordFormatted =
  smtpHost.toLowerCase().includes('gmail') &&
  /^[a-z]{4}[\s-]+[a-z]{4}[\s-]+[a-z]{4}[\s-]+[a-z]{4}$/i.test(rawSmtpPass);
const smtpPass = isGmailAppPasswordFormatted ? rawSmtpPass.replace(/[\s-]+/g, '') : rawSmtpPass;

export const env = {
  nodeEnv: cleanEnv(process.env.NODE_ENV) || 'development',
  port: Number(cleanEnv(process.env.PORT) || 3000),
  appUrl: (cleanEnv(process.env.APP_URL) || 'http://localhost:3000').replace(/\/$/, ''),
  mongodbUri: cleanEnv(process.env.MONGODB_URI),
  jwtSecret: cleanEnv(process.env.JWT_SECRET) || ephemeralJwtSecret,
  adminEmail: cleanEnv(process.env.ADMIN_EMAIL).toLowerCase(),
  adminPassword: cleanEnv(process.env.ADMIN_PASSWORD),
  razorpayKeyId,
  razorpayKeySecret: razorpayKeySecret || ephemeralRazorpayTestSecret,
  hasRealRazorpayKeys: Boolean(razorpayKeyId && razorpayKeySecret),
  smtpHost,
  smtpPort: Number(cleanEnv(process.env.SMTP_PORT) || 587),
  smtpUser,
  smtpPass,
  smtpFrom:
    cleanEnv(process.env.SMTP_FROM) ||
    (smtpUser && smtpHost.toLowerCase().includes('gmail')
      ? `PIZZA NOVA <${smtpUser}>`
      : 'PIZZA NOVA <no-reply@pizzanova.local>'),
  hasSmtpConfig: Boolean(smtpHost && smtpUser && smtpPass),
  lowStockThreshold: Number(cleanEnv(process.env.LOW_STOCK_THRESHOLD) || 20),
};
