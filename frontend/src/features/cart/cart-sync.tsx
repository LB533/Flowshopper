'use client';

import { useEffect } from 'react';
import type { CartView } from './cart.schemas';
import { connectCart } from './cart-store';

type CartSyncProps = {
  /** The villager's cart read on the server, or null for a visitor. */
  view: CartView | null;
};

/**
 * Hands the cart read on the server to the browser's cart store, at every page view, login,
 * logout and refresh (a new `view` each time). Renders nothing.
 */
export function CartSync({ view }: CartSyncProps) {
  useEffect(() => {
    connectCart(view);
  }, [view]);
  return null;
}
