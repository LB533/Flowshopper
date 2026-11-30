import { z } from 'zod';

/** Most different products in one order, and most units of one product. */
export const MAX_ORDER_LINES = 50;
export const MAX_LINE_QUANTITY = 99;

export const checkoutLinesSchema = z
  .array(
    z.object({
      productId: z.string().min(1),
      quantity: z.number().int().positive().max(MAX_LINE_QUANTITY),
    }),
  )
  .min(1)
  .max(MAX_ORDER_LINES)
  .refine((lines) => new Set(lines.map((l) => l.productId)).size === lines.length, {
    message: 'Each product must appear only once',
  });

export type CheckoutLine = z.infer<typeof checkoutLinesSchema>[number];
