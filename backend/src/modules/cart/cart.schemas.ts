import { z } from 'zod';
import { RecoFeature } from '../../generated/prisma/enums.js';

/** Most different products in a cart, and most units of one: the checkout's limits too. */
export const MAX_CART_LINES = 50;
export const MAX_LINE_QUANTITY = 99;

export const cartProductParamsSchema = z.object({ productId: z.string().min(1).max(64) });

export const cartItemSchema = z.object({
  quantity: z.number().int().min(1).max(MAX_LINE_QUANTITY),
  addedFrom: z.enum(RecoFeature).optional(),
});

export type CartItemInput = z.infer<typeof cartItemSchema>;
