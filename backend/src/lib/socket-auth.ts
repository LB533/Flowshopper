import type { Socket } from 'socket.io';
import type { AccountRole } from '../generated/prisma/client.js';
import { getStoreSession } from '../modules/auth/auth.service.js';
import { getBackofficeSession } from '../modules/backoffice-auth/backoffice-auth.service.js';
import { getBackofficeDataSession } from '../modules/backoffice-data/backoffice-data-auth.service.js';
import type { SocketIdentity } from './realtime.types.js';

type CookieName = 'fs_store' | 'fs_backoffice' | 'fs_backoffice_data';

function parseCookies(header: string | undefined): Map<string, string> {
  const cookies = new Map<string, string>();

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

function getCookie(
  cookies: Map<string, string>,
  name: CookieName,
): string | null {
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
export async function authenticateSocket(
  socket: Socket,
): Promise<SocketIdentity | null> {
  const cookies = parseCookies(socket.handshake.headers.cookie);

  const backofficeToken = getCookie(cookies, 'fs_backoffice');

  if (backofficeToken) {
    const account = await getBackofficeSession(backofficeToken);

    if (account && isBackofficeRole(account.role)) {
      return {
        type: 'backoffice',
        role: account.role,
      };
    }
  }

  const dataToken = getCookie(cookies, 'fs_backoffice_data');

  if (dataToken) {
    const account = await getBackofficeDataSession(dataToken);

    if (account && isBackofficeRole(account.role)) {
      return {
        type: 'backoffice',
        role: account.role,
      };
    }
  }

  const storeToken = getCookie(cookies, 'fs_store');

  if (storeToken) {
    const session = await getStoreSession(storeToken);

    if (session?.account.role === 'CUSTOMER' && session.account.villagerId) {
      return {
        type: 'villager',
        villagerId: session.account.villagerId,
      };
    }
  }

  return null;
}