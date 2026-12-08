import type { Socket } from 'socket.io';
import type { AccountRole } from '../generated/prisma/client.js';
import { getStoreSession } from '../modules/auth/auth.service.js';
import { getBackofficeSession } from '../modules/backoffice-auth/backoffice-auth.service.js';
import { getBackofficeDataSession } from '../modules/backoffice-data/backoffice-data-auth.service.js';
import type { SocketIdentity } from './realtime.types.js';

type CookieName = 'fs_store' | 'fs_backoffice' | 'fs_backoffice_data';

type Cookies = Map<string, string>;

function parseCookies(header: string | undefined): Cookies {
  const cookies: Cookies = new Map();

  if (!header) return cookies;

  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 1) continue;

    const name = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();

    try {
      cookies.set(name, decodeURIComponent(value));
    } catch {
      continue;
    }
  }

  return cookies;
}

function getCookie(cookies: Cookies, name: CookieName): string | null {
  return cookies.get(name) ?? null;
}

function isBackofficeRole(
  role: AccountRole,
): role is 'ADMIN' | 'STORE_MANAGER' | 'DATA_STEWARD' | 'PRODUCT_ANALYST' {
  return (
    role === 'ADMIN' ||
    role === 'STORE_MANAGER' ||
    role === 'DATA_STEWARD' ||
    role === 'PRODUCT_ANALYST'
  );
}

/** Authenticates a Socket.IO connection using an existing session cookie. */
export async function authenticateSocket(socket: Socket): Promise<SocketIdentity | null> {
  const cookies = parseCookies(socket.handshake.headers.cookie);

  const backofficeIdentity = await authenticateBackoffice(cookies);
  if (backofficeIdentity) return backofficeIdentity;

  const dataIdentity = await authenticateBackofficeData(cookies);
  if (dataIdentity) return dataIdentity;

  return authenticateVillager(cookies);
}

/** Authenticates ADMIN and STORE_MANAGER sessions. */
async function authenticateBackoffice(cookies: Cookies): Promise<SocketIdentity | null> {
  const token = getCookie(cookies, 'fs_backoffice');
  if (!token) return null;

  const account = await getBackofficeSession(token);

  if (!account || !isBackofficeRole(account.role)) return null;

  return {
    type: 'backoffice',
    role: account.role,
  };
}

/** Authenticates DATA_STEWARD and PRODUCT_ANALYST sessions. */
async function authenticateBackofficeData(cookies: Cookies): Promise<SocketIdentity | null> {
  const token = getCookie(cookies, 'fs_backoffice_data');
  if (!token) return null;

  const account = await getBackofficeDataSession(token);

  if (!account || !isBackofficeRole(account.role)) return null;

  return {
    type: 'backoffice',
    role: account.role,
  };
}

/** Authenticates CUSTOMER sessions. */
async function authenticateVillager(cookies: Cookies): Promise<SocketIdentity | null> {
  const token = getCookie(cookies, 'fs_store');
  if (!token) return null;

  const session = await getStoreSession(token);

  if (session?.account.role !== 'CUSTOMER' || !session.account.villagerId) {
    return null;
  }

  return {
    type: 'villager',
    villagerId: session.account.villagerId,
  };
}
