'use client';

import Link from 'next/link';
import { comparePath } from './compare-logic';
import { useCompared } from './compare-store';

/** Under a list of products, kept in sight: how many are chosen, and the way to compare from 2. */
export function CompareLink() {
  const ids = useCompared();
  if (ids.length === 0) return null;

  return (
    <p
      role="status"
      className="sticky bottom-3 z-10 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-island-card bg-white px-4 py-2 text-island-ui shadow-island-card"
    >
      {ids.length === 1 ? (
        'One product chosen. Choose one or two more to compare them.'
      ) : (
        <Link
          href={comparePath(ids)}
          className="flex min-h-island-target items-center font-display font-semibold underline underline-offset-2"
        >
          Compare the {ids.length} products chosen
        </Link>
      )}
    </p>
  );
}
