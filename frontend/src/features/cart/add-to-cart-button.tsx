'use client';

import { useId, useState } from 'react';
import type { AddedFrom } from './cart.schemas';
import { addToCart } from './cart-store';

type AddToCartButtonProps = {
  productId: string;
  productName: string;
  /** The recommendation list the button is in, if any: sent with the product (#39). */
  addedFrom?: AddedFrom;
};

/**
 * "Add" button of a product card; its full name says which product goes in the cart. The cart
 * counters show the new count; a refusal (no stock left, full cart, server out of reach) is
 * written under the button and announced.
 */
export function AddToCartButton({ productId, productName, addedFrom }: AddToCartButtonProps) {
  const errorId = useId();
  const [error, setError] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);

  async function handleClick() {
    // A click while the last one is sent is ignored: the button keeps its focus (never
    // `disabled`, which would drop it).
    if (isSending) return;
    setIsSending(true);
    const change = await addToCart(productId, addedFrom);
    setIsSending(false);
    setError(change.success ? null : change.message);
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label={`Add ${productName} to the cart`}
        aria-describedby={error ? errorId : undefined}
        aria-disabled={isSending || undefined}
        className="h-island-target cursor-pointer rounded-island-button bg-island-action font-display text-island-label font-medium text-island-on-action aria-disabled:cursor-wait"
      >
        Add
      </button>
      {/* On white, so it stays readable on the product page in dark mode too. */}
      {error && (
        <p
          id={errorId}
          role="alert"
          className="mt-1 rounded-island-control bg-white px-1 py-0.5 text-island-caption font-medium text-danger-on-light"
        >
          {error}
        </p>
      )}
    </>
  );
}
