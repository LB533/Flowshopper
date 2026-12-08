import 'server-only';
import { cookies } from 'next/headers';
import type { z } from 'zod';
import { parseApiResponse, UNREACHABLE_CODE, type ApiResult } from './response';

// Read at request time, so one image works in every environment (Docker: http://server:4000).
const API_URL = process.env.API_URL ?? 'http://localhost:4000';
const TIMEOUT_MS = 2000;
/** Session cookie set by the site server at login (backend `middlewares/auth.ts`). */
const SESSION_COOKIE = 'fs_store';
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
};

/**
 * Reads from the site server, for Server Components. Never throws: a network error or a timeout
 * becomes a failure, so the page can always show a message.
 */
export async function apiGet<T>(
  path: string,
  dataSchema: z.ZodType<T>,
  { withSession = false }: ApiGetOptions = {},
): Promise<ApiResult<T>> {
  const headers = withSession ? await sessionHeaders() : undefined;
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

// The session cookie of the browser's request, passed on to the site server. Only this cookie:
// the store's other cookies are none of the server's business.
async function sessionHeaders(): Promise<HeadersInit | undefined> {
  const session = (await cookies()).get(SESSION_COOKIE);
  return session ? { Cookie: `${SESSION_COOKIE}=${session.value}`, ...SKIP_RENEWAL } : undefined;
}
