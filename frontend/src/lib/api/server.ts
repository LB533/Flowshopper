import 'server-only';
import type { z } from 'zod';
import { parseApiResponse, UNREACHABLE_CODE, type ApiResult } from './response';

// Read at request time, so one image works in every environment (Docker: http://server:4000).
const API_URL = process.env.API_URL ?? 'http://localhost:4000';
const TIMEOUT_MS = 2000;

/**
 * Reads from the site server, for Server Components. Never throws: a network error or a timeout
 * becomes a failure, so the page can always show a message.
 */
export async function apiGet<T>(path: string, dataSchema: z.ZodType<T>): Promise<ApiResult<T>> {
  try {
    const res = await fetch(`${API_URL}${path}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return parseApiResponse(await res.json(), dataSchema);
  } catch {
    return { success: false, code: UNREACHABLE_CODE, message: 'Site server unreachable' };
  }
}
