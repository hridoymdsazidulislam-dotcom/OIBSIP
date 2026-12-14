import type { NextFunction, Request, Response } from 'express';

export function errorMiddleware(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  const errObj = err as {
    statusCode?: number;
    status?: number;
    message?: string;
    error?: { description?: string; code?: string };
  };

  const statusCode =
    typeof errObj?.statusCode === 'number' && errObj.statusCode >= 400 && errObj.statusCode < 600
      ? errObj.statusCode
      : typeof errObj?.status === 'number' && errObj.status >= 400 && errObj.status < 600
      ? errObj.status
      : 500;

  const message =
    err instanceof Error && err.message
      ? err.message
      : errObj?.error?.description ||
        (typeof errObj?.message === 'string' && errObj.message) ||
        'An unexpected server error occurred';

  console.error('Handled API error:', message);
  if (!res.headersSent) {
    res.status(statusCode).json({ error: message });
  }
}
