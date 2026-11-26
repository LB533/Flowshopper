import type { RequestHandler } from 'express';
import { HttpError } from '../lib/http-error.js';

/** Methods that only read: they never change anything, so any origin may send them. */
const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Refuses a write (POST, PUT, PATCH, DELETE) that does not come from one of `allowedOrigins`.
 * With the `SameSite=Lax` cookie, this stops another site from acting in the villager's name
 * (CSRF). Browsers always send `Origin` on these requests.
 */
export function checkOrigin(allowedOrigins: string[]): RequestHandler {
  return (req, _res, next) => {
    if (READ_METHODS.has(req.method) || allowedOrigins.includes(req.get('origin') ?? '')) {
      next();
      return;
    }
    throw new HttpError(403, 'Request origin not allowed');
  };
}
