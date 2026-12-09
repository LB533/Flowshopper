import { z } from 'zod';
import { stockSchema } from '@/features/catalog/catalog.schemas';

// Answers of the cart routes of the site server (backend/src/modules/cart). Every answer is
// checked against these schemas, and the types of the cart come from them.

/** Most units of one product in a cart (backend `MAX_LINE_QUANTITY`). */
export const MAX_LINE_QUANTITY = 99;

/** The recommendation list a product was added from (backend `RecoFeature`). */
export const addedFromSchema = z.enum([
  'POPULAR',
  'USUAL',
  'BUY_AGAIN',
  'SIMILAR',
  'REPLACE',
  'FOR_YOU',
  'COLD_START',
]);

export type AddedFrom = z.infer<typeof addedFromSchema>;

/** A line of the cart, at today's price, with what prevents ordering it. */
export const cartLineSchema = z.object({
  productId: z.string(),
  name: z.string(),
  imageUrl: z.string().nullable(),
  priceCents: z.number().int(),
  quantity: z.number().int(),
  lineTotalCents: z.number().int(),
  stock: stockSchema,
  // UNAVAILABLE: no longer sold; NOT_ENOUGH_STOCK: fewer left than the quantity.
  problem: z.enum(['UNAVAILABLE', 'NOT_ENOUGH_STOCK']).nullable(),
});

export type CartLine = z.infer<typeof cartLineSchema>;

/** The villager's cart (`GET /cart`, and the answer of every change). */
export const cartViewSchema = z.object({
  items: z.array(cartLineSchema),
  totalCents: z.number().int(),
  canCheckout: z.boolean(),
});

export type CartView = z.infer<typeof cartViewSchema>;

/** Why a product of the usual cart was not put back. */
export const usualSkipReasonSchema = z.enum(['UNAVAILABLE', 'OUT_OF_STOCK', 'CART_FULL']);

export type UsualSkipReason = z.infer<typeof usualSkipReasonSchema>;

/** The answer of "Redo my usual cart" (`POST /cart/usual`). */
export const usualCartSchema = z.object({
  cart: cartViewSchema,
  added: z.number().int(),
  skipped: z.array(
    z.object({ productId: z.string(), name: z.string(), reason: usualSkipReasonSchema }),
  ),
});

export type UsualCart = z.infer<typeof usualCartSchema>;
