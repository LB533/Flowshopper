import type { z } from 'zod';
import { parseApiResponse, UNREACHABLE_CODE, type ApiResult } from './response';

// Address of the site server as the browser sees it. Inlined in the bundle at build time
// (Dockerfile `ARG NEXT_PUBLIC_API_URL`; the end-to-end tests build with their mock's address).
const PUBLIC_API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
const TIMEOUT_MS = 8000;

type ApiSendOptions<T> = {
  method: 'POST' | 'PUT' | 'DELETE';
  /** Sent as JSON; leave it out for a request without a body (logout). */
  body?: unknown;
  dataSchema: z.ZodType<T>;
};

/**
 * Writes to the site server, for Client Components (CODING.md § 3): with the session cookie
 * (`credentials: 'include'`). Never throws: a network error or a timeout becomes a failure with
 * the code 0, so the form can always show a message.
 */
export async function apiSend<T>(
  path: string,
  { method, body, dataSchema }: ApiSendOptions<T>,
): Promise<ApiResult<T>> {
  try {
    const res = await fetch(`${PUBLIC_API_URL}${path}`, {
      method,
      credentials: 'include',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return parseApiResponse(await res.json(), dataSchema);
  } catch {
    return { success: false, code: UNREACHABLE_CODE, message: 'Site server unreachable' };
  }
}
