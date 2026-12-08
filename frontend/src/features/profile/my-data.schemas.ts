import { z } from 'zod';
import { preferencesSchema } from '@/features/preferences/preferences.schemas';

// `GET /me/data` (backend modules/me-data): what the site server holds about the villager. The
// profile page shows it (#43 gave the route). Only the fields the page uses are read; zod drops
// the others.

const ORDER_STATUSES = ['PENDING', 'CONFIRMED', 'CANCELLED', 'EXPIRED'] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

const orderSchema = z.object({
  id: z.string(),
  status: z.enum(ORDER_STATUSES),
  totalCents: z.number().int(),
  createdAt: z.string(),
  items: z.array(z.object({ productId: z.string(), quantity: z.number().int() })),
});

export type Order = z.infer<typeof orderSchema>;

/** The current choice for each consent (#31); never answered counts as refused. */
export const consentsSchema = z.object({
  PERSONALIZATION: z.boolean().catch(false),
  ANALYTICS: z.boolean().catch(false),
});

export type Consents = z.infer<typeof consentsSchema>;

export type ConsentPurpose = keyof Consents;

export const myDataSchema = z.object({
  profile: z.object({ email: z.string().nullable(), createdAt: z.string() }),
  preferences: preferencesSchema,
  consents: consentsSchema,
  // Newest first.
  orders: z.array(orderSchema),
});

export type MyData = z.infer<typeof myDataSchema>;
