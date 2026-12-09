import { z } from 'zod';
import type { RecoFeature } from '../../generated/prisma/enums.js';
import { villagerPayloads } from '../outbox/outbox.schemas.js';

/** Most products in one list (CONTRACT.md § 3). */
const MAX_LIMIT = 50;

/** The lists the store shows, by path. SEARCH_RERANK is not one: the product search uses it. */
const LIST_PATHS = [
  'popular',
  'cold-start',
  'buy-again',
  'usual',
  'for-you',
  'similar',
  'replace',
] as const;
const TYPE_OF = {
  popular: 'POPULAR',
  'cold-start': 'COLD_START',
  'buy-again': 'BUY_AGAIN',
  usual: 'USUAL',
  'for-you': 'FOR_YOU',
  similar: 'SIMILAR',
  replace: 'REPLACE',
} as const satisfies Record<(typeof LIST_PATHS)[number], RecoFeature>;

/** The types that need the product they are about (CONTRACT.md § 3). */
const NEEDS_PRODUCT = new Set<RecoFeature>(['SIMILAR', 'REPLACE']);

// GET /recommendations/:type?productId=&limit= : the path and the query, read together.
export const recommendationQuerySchema = z
  .object({
    type: z.enum(LIST_PATHS).transform((path) => TYPE_OF[path]),
    productId: z.string().min(1).max(64).optional(),
    // Without it, the villager's own choice (VillagerPreference.suggestionLimit) applies.
    limit: z.coerce.number().int().min(1).max(MAX_LIMIT).optional(),
  })
  .refine((query) => !NEEDS_PRODUCT.has(query.type) || query.productId !== undefined, {
    path: ['productId'],
    message: 'productId is required for similar and replace',
  });

export type RecommendationQuery = z.infer<typeof recommendationQuerySchema>;

/** Reactions sent in one call: a page shows a few lists at most. */
const MAX_REACTIONS = 20;

// POST /recommendations/reactions: what the villager did with the lists (CONTRACT.md § 4.4),
// with the payloads of the contract. "added to cart" is not one: the cart sends it (addedFrom).
export const reactionsSchema = z.object({
  reactions: z
    .array(
      z.discriminatedUnion('type', [
        z.object({ type: z.literal('reco_shown'), payload: villagerPayloads.reco_shown }),
        z.object({ type: z.literal('reco_clicked'), payload: villagerPayloads.reco_clicked }),
        z.object({ type: z.literal('reco_dismissed'), payload: villagerPayloads.reco_dismissed }),
        // Browsing (§ 4.3) goes the same way: a page reports what the villager opened or searched.
        z.object({ type: z.literal('product_viewed'), payload: villagerPayloads.product_viewed }),
        z.object({
          type: z.literal('search_performed'),
          payload: villagerPayloads.search_performed,
        }),
      ]),
    )
    .min(1)
    .max(MAX_REACTIONS),
});

export type Reactions = z.infer<typeof reactionsSchema>['reactions'];
