import 'server-only';
import { connection } from 'next/server';
import { cache } from 'react';
import { apiGet } from '@/lib/api/server';
import { myDataSchema } from './my-data.schemas';

/**
 * The villager's data, read on the server with the session cookie (`GET /me/data`). A visitor
 * gets a 401. `cache`: one request per page view, whatever the parts that read it.
 */
export const readMyData = cache(async () => {
  // Read at every request, never at build time.
  await connection();
  return apiGet('/me/data', myDataSchema, { withSession: true });
});
