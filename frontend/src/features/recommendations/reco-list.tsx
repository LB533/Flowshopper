'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { productPath } from '@/features/catalog/product-card';
import { allergenText } from '@/features/catalog/product-text';
import { AddToCartButton } from '@/features/cart/add-to-cart-button';
import { formatBells, formatUnitPrice } from '@/lib/format';
import { dismissedNow, dismissProduct, useDismissed } from './dismissed-store';
import { sendReaction } from './reactions';
import type { RecoList as List, Recommendation } from './reco.schemas';

type RecoListProps = {
  list: List;
  title: string;
  /** The heading's level in its page: 2 on its own page, 3 under a product's h2. */
  level?: 2 | 3;
};

/**
 * A list of suggestions (#39): a title, then a card per product with its reason when the AI
 * gave one, "Add" and "Not interested". Nothing goes in the cart without a click, and every
 * suggestion can be ignored. The site server sees what was shown, clicked and dismissed.
 */
export function RecoList({ list, title, level = 2 }: RecoListProps) {
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const dismissed = useDismissed();
  const [announce, setAnnounce] = useState('');
  const items = list.items.filter((item) => !dismissed.has(item.product.id));
  const Heading = `h${level}` as const;

  // Shown once, with what is left once the dismissed products are hidden.
  const isShown = useRef(false);
  useEffect(() => {
    if (isShown.current) return;
    isShown.current = true;
    const hidden = dismissedNow();
    const productIds = list.items.map((item) => item.product.id).filter((id) => !hidden.has(id));
    if (productIds.length === 0) return;
    sendReaction({
      type: 'reco_shown',
      payload: { type: list.type, productIds, fallback: list.fallback },
    });
  }, [list]);

  function handleDismiss(item: Recommendation) {
    sendReaction({
      type: 'reco_dismissed',
      payload: { type: list.type, productId: item.product.id },
    });
    dismissProduct(item.product.id);
    setAnnounce(`${item.product.name} will not be suggested again.`);
    // Its card is gone: the focus goes to the list's title, not to the top of the page.
    titleRef.current?.focus();
  }

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3">
      <Heading
        id={titleId}
        ref={titleRef}
        tabIndex={-1}
        className="font-display text-island-lead font-semibold"
      >
        {title}
      </Heading>
      <p role="status" className="sr-only">
        {announce}
      </p>
      {items.length === 0 ? (
        <p className="text-island-label text-island-ink-soft">Nothing more to suggest here.</p>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-3">
          {items.map((item) => (
            <li key={item.product.id} className="flex">
              <RecoCard item={item} list={list} onDismiss={() => handleDismiss(item)} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

type RecoCardProps = { item: Recommendation; list: List; onDismiss: () => void };

// The island's product card, with the reason and "Not interested".
function RecoCard({ item, list, onDismiss }: RecoCardProps) {
  const { product, reason } = item;
  return (
    <article className="flex grow flex-col gap-1.5 rounded-island-card bg-white px-2 pt-2 pb-2.25 shadow-island-card">
      {/* The catalog has no photos yet: the kit's placeholder, hidden from screen readers. */}
      <div
        aria-hidden="true"
        className="flex aspect-4/3 items-center justify-center rounded-island-control bg-linear-160 from-white to-island-room text-island-caption font-medium text-island-ink-soft"
      >
        [Photo]
      </div>
      <h3 className="font-display text-island-ui font-medium">
        <Link
          href={productPath(product.id, 'recommendation')}
          onClick={() =>
            sendReaction({
              type: 'reco_clicked',
              payload: { type: list.type, productId: product.id },
            })
          }
          className="flex min-h-island-target items-center rounded-island-control px-1 underline-offset-2 hover:underline"
        >
          {product.name}
        </Link>
      </h3>
      {/* Why this product: the AI's words; the store's own best sellers have none. */}
      {reason && (
        <p className="rounded-island-control bg-island-room px-2 py-1 text-island-caption font-medium">
          {reason}
        </p>
      )}
      <p className="px-1 font-display text-island-ui font-semibold">
        {formatBells(product.priceCents)}
      </p>
      <p className="px-1 text-island-caption text-island-ink-soft">
        {formatUnitPrice(product.unitPriceCents, product.unit)}
      </p>
      <p className="px-1 text-island-caption text-island-ink-soft">{allergenText(product)}</p>
      <div className="mt-auto flex flex-col gap-1 pt-1">
        <AddToCartButton productId={product.id} productName={product.name} addedFrom={list.type} />
        <button
          type="button"
          onClick={onDismiss}
          aria-label={`Not interested in ${product.name}`}
          className="h-island-target cursor-pointer rounded-island-button font-display text-island-label font-medium underline underline-offset-2 hover:bg-island-room"
        >
          Not interested
        </button>
      </div>
    </article>
  );
}
