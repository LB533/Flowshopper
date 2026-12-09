'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { productPath } from '@/features/catalog/product-card';
import { AddToCartButton } from '@/features/cart/add-to-cart-button';
import { addToCart } from '@/features/cart/cart-store';
import { formatBells } from '@/lib/format';
import { sendReaction } from './reactions';
import type { RecoList } from './reco.schemas';

/** Closed for the rest of the visit: it is a reminder, not a nag. */
export const DONT_FORGET_CLOSED_KEY = 'store-dont-forget-closed';

/**
 * The "Don't forget…" card over the island (#39): a few products the villager buys again, each
 * with its reason and "Add", and "Add all". Nothing goes in the cart without a click. Closing it
 * is ignoring it: it stays closed until the browser tab is closed. On a phone it opens folded (its
 * title and count only), so that it does not hide the island: a tap on the title unfolds it.
 */
export function DontForgetCard({ list }: { list: RecoList }) {
  const titleId = useId();
  const bodyId = useId();
  // Phone only (the CSS decides): folded until the villager opens it.
  const [isUnfolded, setIsUnfolded] = useState(false);
  const isClosedBefore = useSyncExternalStore(subscribeNothing, readClosed, () => true);
  const [isClosed, setIsClosed] = useState(false);
  const [status, setStatus] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const isShown = useRef(false);
  const isVisible = !isClosedBefore && !isClosed;

  // Shown once, when it really appears (not when it was closed before).
  useEffect(() => {
    if (!isVisible || isShown.current) return;
    isShown.current = true;
    sendReaction({
      type: 'reco_shown',
      payload: {
        type: list.type,
        productIds: list.items.map((item) => item.product.id),
        fallback: list.fallback,
      },
    });
  }, [isVisible, list]);

  if (!isVisible) return null;

  function close() {
    try {
      sessionStorage.setItem(DONT_FORGET_CLOSED_KEY, 'true');
    } catch {
      // Private browsing: closed for this page only.
    }
    setIsClosed(true);
  }

  // One after the other, like as many clicks on "Add"; the count says what went in.
  async function addAll() {
    if (isAdding) return;
    setIsAdding(true);
    let added = 0;
    for (const item of list.items) {
      const change = await addToCart(item.product.id, list.type);
      if (change.success) added += 1;
    }
    setIsAdding(false);
    setStatus(
      added === list.items.length
        ? 'All added to your cart.'
        : `${added} of ${list.items.length} added to your cart.`,
    );
  }

  return (
    // Short screens (a phone held sideways): never taller than the space under the top bar; the
    // card scrolls inside instead of going off the screen.
    <section
      aria-labelledby={titleId}
      className={`absolute bottom-5 left-5.25 z-10 flex max-h-[calc(100dvh-6.5rem)] w-[min(21rem,calc(100vw-1.5rem))] flex-col gap-2.5 overflow-y-auto overscroll-contain rounded-island-card p-3.5 text-island-ink island-glass phone:bottom-34 phone:left-2.75 phone:max-h-[calc(100dvh-14rem)] ${isUnfolded ? '' : 'phone:w-auto phone:p-2'}`}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id={titleId} className="font-display text-island-lead font-semibold">
          {/* On a phone the title is the button that folds and unfolds the card. */}
          <button
            type="button"
            aria-expanded={isUnfolded}
            aria-controls={bodyId}
            onClick={() => setIsUnfolded(!isUnfolded)}
            className="hidden min-h-island-target cursor-pointer items-center gap-2 rounded-full px-2 phone:flex"
          >
            Don’t forget… ({list.items.length})
            <svg
              aria-hidden="true"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={isUnfolded ? 'rotate-180' : ''}
            >
              <path d="m6 15 6-6 6 6" />
            </svg>
          </button>
          <span className="phone:hidden">Don’t forget…</span>
        </h2>
        <button
          type="button"
          onClick={close}
          aria-label="Close “Don’t forget”"
          className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/70 hover:bg-white"
        >
          <svg
            aria-hidden="true"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </div>
      <div id={bodyId} className={`flex flex-col gap-2.5 ${isUnfolded ? '' : 'phone:hidden'}`}>
        <ul className="flex flex-col gap-2">
          {list.items.map(({ product, reason }) => (
            <li
              key={product.id}
              className="grid grid-cols-[1fr_auto] items-center gap-x-2 rounded-island-control bg-white px-2.5 py-1.5"
            >
              <div className="min-w-0">
                <Link
                  href={productPath(product.id, 'recommendation')}
                  onClick={() =>
                    sendReaction({
                      type: 'reco_clicked',
                      payload: { type: list.type, productId: product.id },
                    })
                  }
                  className="flex min-h-island-target items-center font-display text-island-ui font-medium underline-offset-2 hover:underline"
                >
                  {product.name}
                </Link>
                <p className="text-island-caption text-island-ink-soft">
                  {formatBells(product.priceCents)}
                  {reason && ` · ${reason}`}
                </p>
              </div>
              <div className="flex w-18 flex-col">
                <AddToCartButton
                  productId={product.id}
                  productName={product.name}
                  addedFrom={list.type}
                />
              </div>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={addAll}
          aria-disabled={isAdding || undefined}
          className="h-island-target cursor-pointer rounded-island-button bg-island-action font-display text-island-ui font-medium text-island-on-action aria-disabled:cursor-wait"
        >
          Add all {list.items.length}
        </button>
        <p role="status" className="text-island-label font-medium">
          {status}
        </p>
      </div>
    </section>
  );
}

function readClosed(): boolean {
  try {
    return sessionStorage.getItem(DONT_FORGET_CLOSED_KEY) === 'true';
  } catch {
    return false;
  }
}

// The closed flag changes only through this card, which keeps its own state: nothing to listen to.
function subscribeNothing(): () => void {
  return () => {};
}
