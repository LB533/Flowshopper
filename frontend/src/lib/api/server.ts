import 'server-only';
import { cookies } from 'next/headers';
import type { z } from 'zod';
import { parseApiResponse, UNREACHABLE_CODE, type ApiResult } from './response';

// Read at request time, so one image works in every environment (Docker: http://server:4000).
const API_URL = process.env.API_URL ?? 'http://localhost:4000';
const TIMEOUT_MS = 2000;
/**
 * Session cookies set by the site server at login: the store's (backend `middlewares/auth.ts`)
 * and the back-office's two (`backoffice-auth.ts`, `backoffice-data-auth.ts`).
 */
const SESSION_COOKIES = {
  store: 'fs_store',
  backoffice: 'fs_backoffice',
  'backoffice-data': 'fs_backoffice_data',
} as const;

export type SessionKind = keyof typeof SESSION_COOKIES;
/**
 * Tells the site server not to renew the session on this read: its new cookie would come back
 * here, never to the browser. The browser renews it itself (`SessionRenewal`, issue #117).
 */
const SKIP_RENEWAL = { 'X-Session-Renewal': 'skip' };

type ApiGetOptions = {
  /**
   * Sends the villager's session cookie, for reads that depend on who is logged in (`/auth/me`).
   * Makes the read dynamic: call it inside `<Suspense>`.
   */
  withSession?: boolean;
  /** Which session to send: the store's by default; a back-office page sends its own. */
  session?: SessionKind;
};

/**
 * Reads from the site server, for Server Components. Never throws: a network error or a timeout
 * becomes a failure, so the page can always show a message.
 */
export async function apiGet<T>(
  path: string,
  dataSchema: z.ZodType<T>,
  { withSession = false, session = 'store' }: ApiGetOptions = {},
): Promise<ApiResult<T>> {
  const headers = withSession ? await sessionHeaders(session) : undefined;
  try {
    const res = await fetch(`${API_URL}${path}`, {
      cache: 'no-store',
      headers,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return parseApiResponse(await res.json(), dataSchema);
  } catch {
    return { success: false, code: UNREACHABLE_CODE, message: 'Site server unreachable' };
  }
}

// One session cookie of the browser's request, passed on to the site server. Only this cookie:
// the store's other cookies are none of the server's business.
async function sessionHeaders(kind: SessionKind): Promise<HeadersInit | undefined> {
  const name = SESSION_COOKIES[kind];
  const session = (await cookies()).get(name);
  return session ? { Cookie: `${name}=${session.value}`, ...SKIP_RENEWAL } : undefined;
}
