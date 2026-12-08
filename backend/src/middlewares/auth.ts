import type { Request, RequestHandler, Response } from 'express';
import { env } from '../config/env.js';
import type { AccountRole } from '../generated/prisma/client.js';
import { HttpError } from '../lib/http-error.js';
import {
  getStoreSession,
  type NewSession,
  type SessionAccount,
} from '../modules/auth/auth.service.js';

/** Name of the store's session cookie. The back-office will have its own (`fs_backoffice`). */
export const STORE_COOKIE = 'fs_store';

const NOT_LOGGED_IN = 'You need to log in';

/**
 * Sent by the store's own server when it reads with the browser's cookie (`/auth/me`, `/cart`):
 * a cookie set in that answer would never reach the browser, so the session is not renewed there
 * (issue #117). The browser renews it itself (`POST /auth/renew`). Anyone may send this header:
 * it only keeps their own session from being extended.
 */
export const SKIP_RENEWAL_HEADER = 'x-session-renewal';

// The store session of the request, renewed unless the store's server asked otherwise.
function readSession(req: Request) {
  const token = sessionToken(req.cookies);
  if (!token) return null;
  return getStoreSession(token, { renew: req.get(SKIP_RENEWAL_HEADER) !== 'skip' });
}

/** Sets the session cookie: unreadable by JavaScript, not sent by other sites' forms. */
export function setSessionCookie(res: Response, session: NewSession): void {
  res.cookie(STORE_COOKIE, session.token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/',
    expires: session.expiresAt,
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(STORE_COOKIE, { path: '/' });
}

/** The JWT of the session cookie, if any. */
export function sessionToken(cookies: unknown): string | null {
  if (typeof cookies !== 'object' || cookies === null) return null;
  const token: unknown = (cookies as Record<string, unknown>)[STORE_COOKIE];
  return typeof token === 'string' && token.length > 0 ? token : null;
}

/** Lets the request through only with a valid store session; the account goes in `res.locals`. */
export const requireAuth: RequestHandler = async (req, res, next) => {
  const session = await readSession(req);
  if (!session) {
    clearSessionCookie(res);
    throw new HttpError(401, NOT_LOGGED_IN);
  }
  if (session.renewed) setSessionCookie(res, session.renewed);
  res.locals.account = session.account;
  next();
};

/** Reads the store session when there is one; a visitor goes through without an account. */
export const optionalAuth: RequestHandler = async (req, res, next) => {
  const session = await readSession(req);
  if (session) {
    if (session.renewed) setSessionCookie(res, session.renewed);
    res.locals.account = session.account;
  }
  next();
};

/** The logged-in villager's id, or null for a visitor or a staff account. After `optionalAuth`. */
export function optionalVillagerId(res: Response): string | null {
  const account: SessionAccount | undefined = res.locals.account;
  return account?.villagerId ?? null;
}

/** The account set by `requireAuth`. Use it only in routes placed after `requireAuth`. */
export function currentAccount(res: Response): SessionAccount {
  const { account } = res.locals;
  if (!account) throw new HttpError(401, NOT_LOGGED_IN);
  return account;
}

/** The logged-in villager's id; Nook's team accounts are not villagers (403). After `requireAuth`. */
export function currentVillagerId(res: Response): string {
  const { villagerId } = currentAccount(res);
  if (!villagerId) throw new HttpError(403, 'Only villagers can do this');
  return villagerId;
}

/** Lets the request through only for these roles. Place it after `requireAuth`. */
export function requireRole(...roles: AccountRole[]): RequestHandler {
  return (_req, res, next) => {
    if (!roles.includes(currentAccount(res).role)) {
      throw new HttpError(403, 'You are not allowed to do this');
    }
    next();
  };
}
