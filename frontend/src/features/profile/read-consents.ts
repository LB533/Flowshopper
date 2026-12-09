import 'server-only';
import { connection } from 'next/server';
import { apiGet } from '@/lib/api/server';
import { consentsSchema } from './my-data.schemas';

/** The villager's current consents (`GET /me/consents`), read on the server with the session. */
export async function readConsents() {
  // Read at every request, never at build time.
  await connection();
  return apiGet('/me/consents', consentsSchema, { withSession: true });
}
