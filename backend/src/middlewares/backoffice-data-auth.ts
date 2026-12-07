import type { RequestHandler, Response } from 'express';
import { env } from '../config/env.js';
import type { AccountRole } from '../generated/prisma/client.js';
import { HttpError } from '../lib/http-error.js';
import {
  getBackofficeDataSession,
  type BackofficeDataAccount,
} from '../modules/backoffice-data/backoffice-data-auth.service.js';

export const BACKOFFICE_DATA_COOKIE = 'fs_backoffice_data';

const NOT_LOGGED_IN = 'You need to log in';

type BackofficeDataResponseLocals = {
  backofficeDataAccount?: BackofficeDataAccount;
};

/** Extracts the data back-office session token from request cookies. */
export function backofficeDataSessionToken(cookies: unknown): string | null {
  if (typeof cookies !== 'object' || cookies === null) return null;

  const token: unknown = (cookies as Record<string, unknown>)[BACKOFFICE_DATA_COOKIE];

  return typeof token === 'string' && token.length > 0 ? token : null;
}

/** Sets the data back-office session cookie. */
export function setBackofficeDataCookie(
  res: Response,
  session: { token: string; expiresAt: Date },
): void {
  res.cookie(BACKOFFICE_DATA_COOKIE, session.token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/',
    expires: session.expiresAt,
  });
}

/** Clears the data back-office session cookie. */
export function clearBackofficeDataCookie(res: Response): void {
  res.clearCookie(BACKOFFICE_DATA_COOKIE, { path: '/' });
}

/** Requires a valid data back-office session. */
export const requireBackofficeDataAuth: RequestHandler = async (req, res, next) => {
  const token = backofficeDataSessionToken(req.cookies);
  const account = token ? await getBackofficeDataSession(token) : null;

  if (!account) {
    clearBackofficeDataCookie(res);
    throw new HttpError(401, NOT_LOGGED_IN);
  }

  (res.locals as BackofficeDataResponseLocals).backofficeDataAccount = account;
  next();
};

/** Returns the authenticated data back-office account. */
export function currentBackofficeDataAccount(res: Response): BackofficeDataAccount {
  const { backofficeDataAccount } = res.locals as BackofficeDataResponseLocals;

  if (!backofficeDataAccount) throw new HttpError(401, NOT_LOGGED_IN);

  return backofficeDataAccount;
}

/** Restricts a route to the specified back-office roles. */
export function requireBackofficeDataRole(...roles: AccountRole[]): RequestHandler {
  return (_req, res, next) => {
    if (!roles.includes(currentBackofficeDataAccount(res).role)) {
      throw new HttpError(403, 'You are not allowed to do this');
    }

    next();
  };
}
