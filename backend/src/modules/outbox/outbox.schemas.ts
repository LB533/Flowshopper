import { z } from 'zod';
import { RecoFeature } from '../../generated/prisma/enums.js';

/** The contract version the events follow (CONTRACT.md § 4.1). */
export const CONTRACT_VERSION = '1.0.0';

const productId = z.string().min(1);
const productLine = z.object({ productId, quantity: z.number().int().positive() });

// The payload of each event type sent by this version of the site (CONTRACT.md § 4). The payload
// is checked before it is stored: the database does not check JSON (docs/ARCHITECTURE.md).

/** Catalog events (§ 4.2): not linked to a villager, always sent. */
export const catalogPayloads = {
  // The AI refuses a negative stock: an oversold product is sent at 0.
  stock_changed: z.object({ productId, quantity: z.number().int().nonnegative() }),
};

/** Events about a villager (§ 4.3, § 4.4): only with the PERSONALIZATION consent. */
export const villagerPayloads = {
  // Browsing (§ 4.3), sent by the store's pages: where the product page was opened from, and
  // what was searched with how many results.
  product_viewed: z.object({
    productId,
    source: z.enum(['search', 'category', 'recommendation', 'direct']),
  }),
  search_performed: z.object({
    query: z.string().trim().min(1).max(200),
    resultCount: z.number().int().nonnegative(),
  }),
  cart_item_added: productLine,
  cart_item_removed: productLine,
  order_confirmed: z.object({
    orderId: z.string().min(1),
    items: z.array(productLine.extend({ unitPriceCents: z.number().int().nonnegative() })).min(1),
    totalCents: z.number().int().nonnegative(),
  }),
  // The declared preferences of CONTRACT.md § 2 only: never the display needs.
  preferences_updated: z.object({
    preferences: z.object({
      diets: z.array(z.string()),
      allergens: z.array(z.string()),
      favoriteCategoryIds: z.array(z.string()),
    }),
  }),
  reco_added_to_cart: productLine.extend({ type: z.enum(RecoFeature) }),
  // The villager's reactions to a list (§ 4.4), sent by the store (#39). `fallback`: the list
  // was the store's best sellers, not the AI's.
  reco_shown: z.object({
    type: z.enum(RecoFeature),
    productIds: z.array(productId).min(1).max(50),
    fallback: z.boolean(),
  }),
  reco_clicked: z.object({ type: z.enum(RecoFeature), productId }),
  reco_dismissed: z.object({ type: z.enum(RecoFeature), productId }),
};

type CatalogPayloads = typeof catalogPayloads;
type VillagerPayloads = typeof villagerPayloads;

/** One catalog event: its type and its payload. */
export type CatalogEvent = {
  [T in keyof CatalogPayloads]: { type: T; payload: z.infer<CatalogPayloads[T]> };
}[keyof CatalogPayloads];

/** One event about a villager: its type and its payload. */
export type VillagerEvent = {
  [T in keyof VillagerPayloads]: { type: T; payload: z.infer<VillagerPayloads[T]> };
}[keyof VillagerPayloads];
