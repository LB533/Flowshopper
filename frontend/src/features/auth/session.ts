import 'server-only';
import { connection } from 'next/server';
import { cache } from 'react';
import { apiGet } from '@/lib/api/server';
import { accountSchema, type Account } from './auth.schemas';

/**
 * The logged-in account, or null for a visitor (`GET /auth/me` answers 401). Read on the server
 * with the browser's session cookie; `cache` makes it one request per page view, however many
 * components ask. A server that does not answer also gives null: the store still works, as for
 * a visitor. Call it inside `<Suspense>`.
 */
export const readAccount = cache(async (): Promise<Account | null> => {
  // Read at every request, never at build time.
  await connection();
  const result = await apiGet('/auth/me', accountSchema, { withSession: true });
  return result.success ? result.data : null;
});
