import 'server-only';
import { connection } from 'next/server';
import { cache, Suspense } from 'react';
import { apiGet } from '@/lib/api/server';
import { cartViewSchema } from './cart.schemas';
import { CartSync } from './cart-sync';

/**
 * The villager's cart, read on the server with the session cookie (`GET /cart`). A visitor gets
 * a 401. `cache` makes it one request per page view, for the layout and the cart page.
 */
export const readCart = cache(async () => {
  // Read at every request, never at build time.
  await connection();
  return apiGet('/cart', cartViewSchema, { withSession: true });
});

/**
 * Tells the browser's cart who is there (#107): put once in every layout that shows a cart
 * counter. Renders nothing visible.
 */
export function CartStatus() {
  return (
    <Suspense fallback={null}>
      <CartFromServer />
    </Suspense>
  );
}

async function CartFromServer() {
  const result = await readCart();
  // A visitor (401), or a server that does not answer: the cart of this device, merged into the
  // villager's cart once the server is back.
  return <CartSync view={result.success ? result.data : null} />;
}
