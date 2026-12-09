import { prisma } from '../../lib/db.js';
import { HttpError } from '../../lib/http-error.js';

/** One order of the villager, as the page shown after the payment reads it (#33). */
export type OrderView = {
  id: string;
  status: 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'EXPIRED';
  totalCents: number;
  createdAt: Date;
  confirmedAt: Date | null;
  items: { productId: string; name: string; quantity: number; unitPriceCents: number }[];
};

/**
 * The villager's order. Another villager's order, or an unknown one, is "not found" alike: the
 * answer never tells that an order exists.
 */
export async function getOrder(villagerId: string, orderId: string): Promise<OrderView> {
  const order = await prisma.order.findFirst({
    where: { id: orderId, villagerId },
    select: {
      id: true,
      status: true,
      totalCents: true,
      createdAt: true,
      confirmedAt: true,
      items: {
        select: {
          productId: true,
          quantity: true,
          unitPriceCents: true,
          product: { select: { name: true } },
        },
        orderBy: { productId: 'asc' },
      },
    },
  });
  if (!order) throw new HttpError(404, 'Order not found');
  return {
    ...order,
    items: order.items.map(({ product, ...item }) => ({ ...item, name: product.name })),
  };
}
