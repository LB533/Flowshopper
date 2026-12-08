import 'server-only';
import { connection } from 'next/server';
import { apiGet } from '@/lib/api/server';
import {
  PERSONAL_TYPES,
  RECO_PATHS,
  recoListSchema,
  type RecoList,
  type RecoType,
} from './reco.schemas';

/**
 * One list, read on the server with the session (the site server knows the villager's
 * preferences and consent, and how many products they want). Null when there is nothing to
 * show: the site server failed, the list is empty, or a personal list is only the store's best
 * sellers. A missing list is never an error on the page (#39).
 */
export async function readRecoList(
  type: RecoType,
  { productId }: { productId?: string } = {},
): Promise<RecoList | null> {
  await connection();
  const query = productId ? `?productId=${encodeURIComponent(productId)}` : '';
  const result = await apiGet(`/recommendations/${RECO_PATHS[type]}${query}`, recoListSchema, {
    withSession: true,
  });
  if (!result.success || result.data.items.length === 0) return null;
  if (result.data.fallback && PERSONAL_TYPES.has(type)) return null;
  return result.data;
}
