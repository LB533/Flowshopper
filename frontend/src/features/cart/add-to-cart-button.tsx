'use client';

import { addToCart } from './cart-store';

type AddToCartButtonProps = {
  productId: string;
  productName: string;
};

/** "Add" button of a product card; its full name says which product goes in the cart. */
export function AddToCartButton({ productId, productName }: AddToCartButtonProps) {
  return (
    <button
      type="button"
      onClick={() => addToCart(productId)}
      aria-label={`Add ${productName} to the cart`}
      className="h-island-target cursor-pointer rounded-island-button bg-island-action font-display text-island-label font-medium text-island-on-action"
    >
      Add
    </button>
  );
}
