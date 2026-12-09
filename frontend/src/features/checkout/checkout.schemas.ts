import { z } from 'zod';

/** `POST /checkout`: the order created, and the Stripe page where the villager pays (#33). */
export const newCheckoutSchema = z.object({
  orderId: z.string(),
  checkoutUrl: z.url(),
});

export const ORDER_STATUSES = ['PENDING', 'CONFIRMED', 'CANCELLED', 'EXPIRED'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** `GET /orders/:id`: one order of the villager, with the prices paid. */
export const orderSchema = z.object({
  id: z.string(),
  status: z.enum(ORDER_STATUSES),
  totalCents: z.number().int(),
  createdAt: z.string(),
  confirmedAt: z.string().nullable(),
  items: z.array(
    z.object({
      productId: z.string(),
      name: z.string(),
      quantity: z.number().int(),
      unitPriceCents: z.number().int(),
    }),
  ),
});
export type Order = z.infer<typeof orderSchema>;
