import 'server-only';
import { connection } from 'next/server';
import { cache } from 'react';
import { apiGet } from '@/lib/api/server';
import { orderSchema } from './checkout.schemas';

/** One order of the villager, read on the server with the session cookie (`GET /orders/:id`). */
export const readOrder = cache(async (orderId: string) => {
  // Read at every request: the order changes when the payment is confirmed.
  await connection();
  return apiGet(`/orders/${encodeURIComponent(orderId)}`, orderSchema, { withSession: true });
});
