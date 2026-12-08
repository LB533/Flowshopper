'use client';

import Link from 'next/link';
import { formatItemCount } from './cart-badge';
import { useCartCount } from './cart-store';

// After logging in or signing up, back to the cart.
const NEXT = `?next=${encodeURIComponent('/cart')}`;

const BUTTON =
  'flex h-island-target items-center rounded-island-button px-4 font-display text-island-ui font-medium';

/**
 * The cart page of a visitor (DECISIONS.md "Cart"): how many items they put aside on this
 * device, and the way to log in. Ordering needs an account; at login, the items are added to the
 * villager's cart.
 */
export function VisitorCart() {
  const count = useCartCount();

  return (
    <section
      aria-labelledby="visitor-cart-title"
      className="flex flex-col gap-3 rounded-island-card bg-white px-5 py-4 shadow-island-card"
    >
      <h2 id="visitor-cart-title" className="font-display text-island-lead font-semibold">
        {count === 0 ? 'Your cart is empty' : `${formatItemCount(count)} put aside on this device`}
      </h2>
      <p className="text-island-ui leading-relaxed">
        Log in or create an account to see your cart and order. The products you put aside come with
        you.
      </p>
      <div className="flex flex-wrap gap-2">
        <Link href={`/login${NEXT}`} className={`${BUTTON} bg-island-action text-island-on-action`}>
          Log in
        </Link>
        <Link href={`/signup${NEXT}`} className={`${BUTTON} island-soft-button`}>
          Create an account
        </Link>
        <Link href="/" className={`${BUTTON} underline underline-offset-2`}>
          Browse the island
        </Link>
      </div>
    </section>
  );
}
