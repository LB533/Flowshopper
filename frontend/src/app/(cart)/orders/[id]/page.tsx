import type { Metadata } from 'next';
import { OrderPage } from '@/features/checkout/order-page';

export const metadata: Metadata = { title: 'Your order' };

// Where Stripe sends the villager back after paying (#33): the state of the order.
export default function OrderRoute({ params }: PageProps<'/orders/[id]'>) {
  return <OrderPage params={params} />;
}
