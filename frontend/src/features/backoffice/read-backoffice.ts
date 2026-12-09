import 'server-only';
import { connection } from 'next/server';
import { cache } from 'react';
import { apiGet } from '@/lib/api/server';
import { staffSchema, type Staff } from './backoffice.schemas';

/**
 * The staff member logged in to the back-office, from whichever of the two sessions is open
 * (an administrator has both), or null. Read at every request.
 */
export const readStaff = cache(async (): Promise<Staff | null> => {
  await connection();
  const [sales, data] = await Promise.all([
    apiGet('/backoffice-auth/me', staffSchema, { withSession: true, session: 'backoffice' }),
    apiGet('/backoffice-data-auth/me', staffSchema, {
      withSession: true,
      session: 'backoffice-data',
    }),
  ]);
  if (sales.success) return sales.data;
  if (data.success) return data.data;
  return null;
});
