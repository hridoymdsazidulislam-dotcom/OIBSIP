import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env.ts';
import { dataService } from './dataService.ts';

let cachedTransporter: Transporter | null = null;
let cachedConfigKey = '';
let smtpAuthFailed = false;
let lastSmtpNotice: string | null = null;

export class SmtpDeliveryError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 502) {
    super(message);
    this.name = 'SmtpDeliveryError';
    this.statusCode = statusCode;
  }
}

export function getMissingSmtpVars(): string[] {
  const missing: string[] = [];
  if (!env.smtpHost) missing.push('SMTP_HOST');
  if (!env.smtpPort || !Number.isFinite(env.smtpPort)) missing.push('SMTP_PORT');
  if (!env.smtpUser) missing.push('SMTP_USER');
  if (!env.smtpPass) missing.push('SMTP_PASS');
  return missing;
}

function sanitizeSmtpErrorMessage(rawMessage: string): string {
  let clean = rawMessage;
  if (env.smtpPass) {
    clean = clean.split(env.smtpPass).join('[REDACTED]');
  }
  return clean;
}

function formatSmtpErrorNotice(error: unknown): {
  isAuthError: boolean;
  notice: string;
  strictMessage: string;
} {
  const errObj = error as { code?: string; responseCode?: number; message?: string };
  const safeMsg = sanitizeSmtpErrorMessage(errObj?.message || String(error));
  const isAuthError =
    errObj?.code === 'EAUTH' ||
    errObj?.responseCode === 535 ||
    safeMsg.includes('535') ||
    safeMsg.includes('Username and Password not accepted') ||
    safeMsg.includes('Invalid login');

  if (isAuthError) {
    return {
      isAuthError: true,
      notice:
        'SMTP login rejected (535). Turn on 2-Step Verification on Gmail and set SMTP_PASS to a 16-character Google App Password in Secrets.',
      strictMessage:
        'SMTP authentication failed (535: Username and Password not accepted). Please update SMTP_USER and SMTP_PASS in Secrets (for Gmail, use a 16-character Google App Password with 2-Step Verification enabled).',
    };
  }

  return {
    isAuthError: false,
    notice: `SMTP delivery failed (${safeMsg}). Check SMTP_HOST, SMTP_PORT, and credentials in Secrets.`,
    strictMessage: `Could not send email via SMTP (${safeMsg}). Please check SMTP_HOST, SMTP_PORT, and network connectivity.`,
  };
}

function createTransporter(): Transporter | null {
  if (!env.hasSmtpConfig) {
    return null;
  }
  const configKey = `${env.smtpHost}:${env.smtpPort}:${env.smtpUser}:${env.smtpPass.length}`;
  if (!cachedTransporter || cachedConfigKey !== configKey) {
    cachedConfigKey = configKey;
    cachedTransporter = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpPort === 465,
      connectionTimeout: 6000,
      greetingTimeout: 6000,
      socketTimeout: 8000,
      auth: {
        user: env.smtpUser,
        pass: env.smtpPass,
      },
    });
  }
  return cachedTransporter;
}

export async function verifySmtpTransport(): Promise<boolean> {
  const transporter = createTransporter();
  if (!transporter) {
    return false;
  }
  try {
    await transporter.verify();
    lastSmtpNotice = null;
    smtpAuthFailed = false;
    return true;
  } catch (error) {
    const { isAuthError, notice } = formatSmtpErrorNotice(error);
    lastSmtpNotice = notice;
    if (isAuthError) {
      smtpAuthFailed = true;
    }
    cachedTransporter = null;
    console.log(notice);
    return false;
  }
}

export function getSmtpNotice(): string | null {
  return lastSmtpNotice;
}

export interface SendEmailPayload {
  to: string;
  subject: string;
  type: 'verification' | 'reset' | 'low-stock' | 'order';
  html: string;
  text: string;
  summary: string;
}

export async function sendStrictEmail(payload: SendEmailPayload): Promise<{ sentVia: 'smtp' }> {
  const missing = getMissingSmtpVars();
  if (missing.length > 0) {
    throw new SmtpDeliveryError(
      `Email delivery is not configured on the server (missing ${missing.join(', ')}). Please configure SMTP settings in Secrets.`,
      503
    );
  }

  const transporter = createTransporter();
  if (!transporter) {
    throw new SmtpDeliveryError('SMTP transport could not be initialized.', 503);
  }

  try {
    await transporter.sendMail({
      from: env.smtpFrom,
      to: payload.to,
      subject: payload.subject,
      text: payload.text,
      html: payload.html,
    });
    lastSmtpNotice = null;
    smtpAuthFailed = false;

    await dataService.addEmailLog({
      to: payload.to,
      subject: payload.subject,
      type: payload.type,
      summary: payload.summary,
      sentVia: 'smtp',
    });

    return { sentVia: 'smtp' };
  } catch (error) {
    const { isAuthError, notice, strictMessage } = formatSmtpErrorNotice(error);
    lastSmtpNotice = notice;
    if (isAuthError) {
      smtpAuthFailed = true;
    }
    cachedTransporter = null;
    console.log(`[SMTP] ${payload.type} email delivery error:`, sanitizeSmtpErrorMessage(error instanceof Error ? error.message : String(error)));
    throw new SmtpDeliveryError(strictMessage, 502);
  }
}

export async function sendEmail(payload: SendEmailPayload): Promise<{
  sentVia: 'smtp' | 'failed';
  delivered: boolean;
  error?: string;
}> {
  const missing = getMissingSmtpVars();
  if (missing.length > 0) {
    const errorMsg = `SMTP not configured (missing ${missing.join(', ')}).`;
    lastSmtpNotice = errorMsg;
    await dataService.addEmailLog({
      to: payload.to,
      subject: payload.subject,
      type: payload.type,
      summary: `${payload.summary} (Delivery failed: ${errorMsg})`,
      sentVia: 'failed',
    });
    return { sentVia: 'failed', delivered: false, error: errorMsg };
  }

  const transporter = createTransporter();
  if (!transporter) {
    const errorMsg = 'SMTP transport could not be initialized.';
    lastSmtpNotice = errorMsg;
    await dataService.addEmailLog({
      to: payload.to,
      subject: payload.subject,
      type: payload.type,
      summary: `${payload.summary} (Delivery failed: ${errorMsg})`,
      sentVia: 'failed',
    });
    return { sentVia: 'failed', delivered: false, error: errorMsg };
  }

  try {
    await transporter.sendMail({
      from: env.smtpFrom,
      to: payload.to,
      subject: payload.subject,
      text: payload.text,
      html: payload.html,
    });
    lastSmtpNotice = null;
    smtpAuthFailed = false;
    await dataService.addEmailLog({
      to: payload.to,
      subject: payload.subject,
      type: payload.type,
      summary: payload.summary,
      sentVia: 'smtp',
    });
    return { sentVia: 'smtp', delivered: true };
  } catch (error) {
    const { isAuthError, notice, strictMessage } = formatSmtpErrorNotice(error);
    lastSmtpNotice = notice;
    if (isAuthError) {
      smtpAuthFailed = true;
    }
    cachedTransporter = null;
    console.log(notice);
    await dataService.addEmailLog({
      to: payload.to,
      subject: payload.subject,
      type: payload.type,
      summary: `${payload.summary} (Delivery failed: ${strictMessage})`,
      sentVia: 'failed',
    });
    return { sentVia: 'failed', delivered: false, error: strictMessage };
  }
}
