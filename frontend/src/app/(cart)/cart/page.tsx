import type { Metadata } from 'next';
import { CartPage } from '@/features/cart/cart-page';

export const metadata: Metadata = { title: 'Your cart' };

// The cart (#107): the villager's lines, read on the server, changed from the browser.
export default function CartRoute() {
  return <CartPage />;
}
