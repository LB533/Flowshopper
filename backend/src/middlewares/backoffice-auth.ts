import type { RequestHandler, Response } from 'express';
import { env } from '../config/env.js';
import { HttpError } from '../lib/http-error.js';
import {
  getBackofficeSession,
  type BackofficeAccount,
} from '../modules/backoffice-auth/backoffice-auth.service.js';

export const BACKOFFICE_COOKIE = 'fs_backoffice';

const NOT_LOGGED_IN = 'You need to log in';

type BackofficeResponseLocals = {
  backofficeAccount?: BackofficeAccount;
};

/** Reads the back-office session cookie. */
export function backofficeSessionToken(cookies: unknown): string | null {
  if (typeof cookies !== 'object' || cookies === null) return null;

  const token: unknown = (cookies as Record<string, unknown>)[BACKOFFICE_COOKIE];

  return typeof token === 'string' && token.length > 0 ? token : null;
}

/** Sets the HTTP-only back-office cookie. */
export function setBackofficeCookie(
  res: Response,
  session: { token: string; expiresAt: Date },
): void {
  res.cookie(BACKOFFICE_COOKIE, session.token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/',
    expires: session.expiresAt,
  });
}

/** Clears the back-office cookie. */
export function clearBackofficeCookie(res: Response): void {
  res.clearCookie(BACKOFFICE_COOKIE, { path: '/' });
}

/** Requires a valid ADMIN or STORE_MANAGER back-office session. */
export const requireBackofficeAuth: RequestHandler = async (req, res, next) => {
  const token = backofficeSessionToken(req.cookies);
  const account = token ? await getBackofficeSession(token) : null;

  if (!account) {
    clearBackofficeCookie(res);
    throw new HttpError(401, NOT_LOGGED_IN);
  }

  (res.locals as BackofficeResponseLocals).backofficeAccount = account;
  next();
};

/** Returns the account established by requireBackofficeAuth. */
export function currentBackofficeAccount(res: Response): BackofficeAccount {
  const locals = res.locals as BackofficeResponseLocals;
  const account = locals.backofficeAccount;

  if (!account) throw new HttpError(401, NOT_LOGGED_IN);

  return account;
}
