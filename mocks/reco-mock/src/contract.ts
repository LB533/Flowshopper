// The shapes of CONTRACT.md, as zod schemas. The mock reads every request with them, and checks
// every answer it gives against them before sending it: a mock that drifts from the contract
// fails loudly (500) instead of teaching the site something false.

import { z } from 'zod';

/** The version of CONTRACT.md the mock follows (§ 7). */
export const CONTRACT_VERSION = '1.0.0';

/** § 1: the 13 allergen tokens of the catalog. */
export const ALLERGENS = [
  'milk',
  'gluten',
  'eggs',
  'nuts',
  'soy',
  'fish',
  'celery',
  'mustard',
  'sulphites',
  'peanuts',
  'sesame',
  'crustaceans',
  'molluscs',
] as const;

/** § 1: the diets. */
export const DIETS = ['vegetarian', 'vegan', 'gluten_free'] as const;

/** § 3: each recommendation type and its path. */
export const TYPE_OF_PATH = {
  popular: 'POPULAR',
  'cold-start': 'COLD_START',
  'buy-again': 'BUY_AGAIN',
  usual: 'USUAL',
  similar: 'SIMILAR',
  replace: 'REPLACE',
  'for-you': 'FOR_YOU',
  'search-rerank': 'SEARCH_RERANK',
} as const;

export type RecoType = (typeof TYPE_OF_PATH)[keyof typeof TYPE_OF_PATH];

/** § 3: candidates of a search, at most. */
export const MAX_RERANK_CANDIDATES = 100;

// § 2
const preferencesSchema = z.object({
  diets: z.array(z.enum(DIETS)),
  allergens: z.array(z.enum(ALLERGENS)),
  favoriteCategoryIds: z.array(z.string().min(1)),
});

// § 3, request. Unknown fields are ignored (§ 1): zod drops them.
export const recoRequestSchema = z.object({
  villagerId: z.string().min(1).nullable(),
  sessionId: z.string().min(1),
  preferences: preferencesSchema,
  limit: z
    .number()
    .int()
    .min(1, 'Must be between 1 and 50')
    .max(50, 'Must be between 1 and 50')
    .default(10),
  excludeProductIds: z.array(z.string()).default([]),
  productId: z.string().min(1).optional(),
  query: z.string().optional(),
  productIds: z.array(z.string()).max(MAX_RERANK_CANDIDATES).optional(),
});

export type RecoRequest = z.infer<typeof recoRequestSchema>;

/** The extra fields each type needs (§ 3, column "Extra fields"). */
export const EXTRA_FIELDS: Partial<Record<RecoType, (keyof RecoRequest)[]>> = {
  SIMILAR: ['productId'],
  REPLACE: ['productId'],
  SEARCH_RERANK: ['query', 'productIds'],
};

const itemSchema = z.object({
  productId: z.string().min(1),
  score: z.number().min(0).max(1).optional(),
  reasonCode: z.string().optional(),
  reasonParams: z.record(z.string(), z.number().int()).optional(),
  reason: z.string().optional(),
});

export type RecoItem = z.infer<typeof itemSchema>;

export const EMPTY_REASONS = [
  'insufficient_history',
  'no_eligible_product',
  'not_confident_enough',
] as const;

// § 3, answer data. The items are never repeated, and emptyReason is null exactly when there are
// items.
export const recoAnswerSchema = z
  .object({
    type: z.enum(Object.values(TYPE_OF_PATH) as [RecoType, ...RecoType[]]),
    modelVersion: z.string(),
    items: z.array(itemSchema),
    emptyReason: z.enum(EMPTY_REASONS).nullable(),
  })
  .refine((data) => new Set(data.items.map((item) => item.productId)).size === data.items.length, {
    message: 'A product is given twice',
  })
  .refine((data) => (data.items.length === 0) === (data.emptyReason !== null), {
    message: 'emptyReason is null exactly when there are items',
  });

export type RecoAnswer = z.infer<typeof recoAnswerSchema>;

// § 4.1
export const MAX_EVENTS = 100;

export const eventsRequestSchema = z.object({
  events: z.array(z.unknown()).max(MAX_EVENTS, `At most ${MAX_EVENTS} events per call`),
});

export const eventSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  contractVersion: z.string().min(1),
  occurredAt: z.iso.datetime({ offset: true }),
  sessionId: z.string().nullable(),
  villagerId: z.string().nullable(),
  simulated: z.boolean(),
  payload: z.record(z.string(), z.unknown()),
});

export type ContractEvent = z.infer<typeof eventSchema>;

const productIdField = z.string().min(1);
const quantityField = z.number().int().positive();

// § 4.2 to § 4.4: the payload of each event type, and whether it is about a villager.
export const EVENT_TYPES = {
  product_upserted: {
    villager: false,
    payload: z.object({ product: z.object({ id: productIdField }).loose() }),
  },
  stock_changed: {
    villager: false,
    payload: z.object({ productId: productIdField, quantity: z.number().int() }),
  },
  product_viewed: {
    villager: true,
    payload: z.object({
      productId: productIdField,
      source: z.enum(['search', 'category', 'recommendation', 'direct']),
    }),
  },
  search_performed: {
    villager: true,
    payload: z.object({ query: z.string(), resultCount: z.number().int().min(0) }),
  },
  cart_item_added: {
    villager: true,
    payload: z.object({ productId: productIdField, quantity: quantityField }),
  },
  cart_item_removed: {
    villager: true,
    payload: z.object({ productId: productIdField, quantity: quantityField }),
  },
  order_confirmed: {
    villager: true,
    payload: z.object({
      orderId: z.string().min(1),
      items: z.array(
        z.object({
          productId: productIdField,
          quantity: quantityField,
          unitPriceCents: z.number().int(),
        }),
      ),
      totalCents: z.number().int(),
    }),
  },
  preferences_updated: { villager: true, payload: z.object({ preferences: preferencesSchema }) },
  reco_shown: {
    villager: true,
    payload: z.object({
      type: z.string().min(1),
      productIds: z.array(productIdField),
      fallback: z.boolean(),
    }),
  },
  reco_clicked: {
    villager: true,
    payload: z.object({ type: z.string().min(1), productId: productIdField }),
  },
  reco_dismissed: {
    villager: true,
    payload: z.object({ type: z.string().min(1), productId: productIdField }),
  },
  reco_added_to_cart: {
    villager: true,
    payload: z.object({
      type: z.string().min(1),
      productId: productIdField,
      quantity: quantityField,
    }),
  },
} as const satisfies Record<string, { villager: boolean; payload: z.ZodType }>;

export const eventsAnswerSchema = z.object({
  accepted: z.array(z.string()),
  rejected: z.array(z.object({ id: z.string(), reason: z.string() })),
});

// § 5
export const erasureAnswerSchema = z.object({ villagerId: z.string(), erased: z.literal(true) });

// § 6
export const healthAnswerSchema = z.object({
  contractVersion: z.string(),
  modelVersion: z.string().nullable(),
  modelReady: z.boolean(),
  models: z.record(z.string(), z.string()),
});

/** § 1: the `errors` of a 400, one per invalid field. */
export function fieldErrors(error: z.ZodError): { field: string; message: string }[] {
  return error.issues.map((issue) => ({
    field: issue.path.join('.') || 'body',
    message: issue.message,
  }));
}
