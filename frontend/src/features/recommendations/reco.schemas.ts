import { z } from 'zod';
import { productSchema } from '@/features/catalog/catalog.schemas';
import { addedFromSchema } from '@/features/cart/cart.schemas';

// `GET /recommendations/:type` (backend modules/recommendations): the AI's list, already checked
// by the site server, or its own best sellers when the AI cannot answer (`fallback`).

/** The lists the store shows (backend `RecoFeature`, without the search's reranking). */
export type RecoType = z.infer<typeof addedFromSchema>;

/** The path of each list (CONTRACT.md § 3). */
export const RECO_PATHS: Record<RecoType, string> = {
  POPULAR: 'popular',
  COLD_START: 'cold-start',
  BUY_AGAIN: 'buy-again',
  USUAL: 'usual',
  FOR_YOU: 'for-you',
  SIMILAR: 'similar',
  REPLACE: 'replace',
};

/** The lists made from the villager's own data: their fallback is not theirs, so not shown. */
export const PERSONAL_TYPES = new Set<RecoType>(['BUY_AGAIN', 'USUAL', 'FOR_YOU']);

const recommendationSchema = z.object({
  product: productSchema,
  // The reason as a short English text, ready to show; null for a fallback.
  reason: z.string().nullable(),
});

export type Recommendation = z.infer<typeof recommendationSchema>;

export const recoListSchema = z.object({
  type: addedFromSchema,
  fallback: z.boolean(),
  items: z.array(recommendationSchema),
});

export type RecoList = z.infer<typeof recoListSchema>;
