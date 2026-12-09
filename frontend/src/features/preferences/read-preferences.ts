import 'server-only';
import { connection } from 'next/server';
import { cache } from 'react';
import { categoryTreeSchema } from '@/features/catalog/catalog.schemas';
import { apiGet } from '@/lib/api/server';
import { preferencesSchema } from './preferences.schemas';

/**
 * The villager's preferences, read on the server with the session cookie (`GET /me/preferences`).
 * A visitor gets a 401. `cache` makes it one request per page view, for the layout (#48) and the
 * pages that edit them.
 */
export const readPreferences = cache(async () => {
  // Read at every request, never at build time.
  await connection();
  return apiGet('/me/preferences', preferencesSchema, { withSession: true });
});

/** The catalog's categories, for the favourite ones (`GET /products/filters`). */
export const readCategories = cache(async () => {
  await connection();
  return apiGet('/products/filters', categoryTreeSchema);
});
