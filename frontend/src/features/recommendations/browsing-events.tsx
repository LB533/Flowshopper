'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { sendReaction } from './reactions';
import { viewSourceOf } from './view-source';

// The villager's browsing, sent like the reactions to the lists (CONTRACT.md § 4.4): the site
// server keeps it only with the PERSONALIZATION consent. Nothing is shown.

/** Sends that the page of a product was seen, with where the villager came from. */
export function ProductViewed({ productId }: { productId: string }) {
  const from = useSearchParams().get('from');
  useEffect(() => {
    sendReaction({ type: 'product_viewed', payload: { productId, source: viewSourceOf(from) } });
  }, [productId, from]);
  return null;
}

/** Sends a search and how many products it found; a new page of the same results is not one. */
export function SearchPerformed({ query, resultCount }: { query: string; resultCount: number }) {
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed)
      sendReaction({ type: 'search_performed', payload: { query: trimmed, resultCount } });
  }, [query, resultCount]);
  return null;
}
