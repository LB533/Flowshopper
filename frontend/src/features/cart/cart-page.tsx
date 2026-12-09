import { Suspense } from 'react';
import { RetryButton } from '@/ui/retry-button';
import { StatusMessage } from '@/ui/status-message';
import { CartContents } from './cart-contents';
import { CART_TITLE_ID } from './cart-messages';
import { readCart } from './cart-status';
import { VisitorCart } from './visitor-cart';

/**
 * The cart page (#107), in the island's look: a clear glass panel over the blurred island, the
 * text always on an opaque surface. A logged-in villager sees their cart, read on the server; a
 * visitor is asked to log in, and their products follow them (DECISIONS.md "Cart").
 */
export function CartPage() {
  return (
    <div className="flex flex-col gap-3 rounded-island-panel px-5 pt-5 pb-5 island-glass-clear phone:rounded-island-sheet phone:px-2.25 phone:pt-2.25">
      <header className="rounded-island-card px-5 py-4 island-glass phone:px-4 phone:py-3">
        <h1
          id={CART_TITLE_ID}
          tabIndex={-1}
          className="font-display text-island-title font-semibold tracking-tight phone:text-island-title-sm"
        >
          Your cart
        </h1>
      </header>
      <Suspense
        fallback={
          <div className="rounded-island-card bg-white px-5 py-4 shadow-island-card">
            <StatusMessage surface="light">Loading your cart…</StatusMessage>
          </div>
        }
      >
        <CartFromServer />
      </Suspense>
    </div>
  );
}

async function CartFromServer() {
  const result = await readCart();
  if (result.success) return <CartContents initialView={result.data} />;
  if (result.code === 401) return <VisitorCart />;
  return (
    <div className="flex flex-col items-start gap-3 rounded-island-card bg-white px-5 py-4 shadow-island-card">
      <StatusMessage surface="light" tone="danger">
        Your cart cannot be shown right now. The store is having trouble reaching its server.
      </StatusMessage>
      <RetryButton className="rounded-island-button bg-island-action px-4 font-display text-island-ui font-medium text-island-on-action" />
    </div>
  );
}
