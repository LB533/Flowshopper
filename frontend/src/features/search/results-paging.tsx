'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { RESULTS_TITLE_ID } from './search-results';

type ResultsPagingProps = {
  /** Page shown now: when it changes after a click here, the focus goes to the results. */
  page: number;
  pages: number;
  previousHref: string | undefined;
  nextHref: string | undefined;
};

/**
 * "Previous page" and "Next page" of the results. A new page is a new address (Back comes back
 * to the previous page). After a click, the focus goes to the title of the results, which is
 * scrolled into view: the villager starts reading the new products from the top, and a link that
 * disappeared on the last page never leaves the focus on nothing (WCAG 2.4.3).
 */
export function ResultsPaging({ page, pages, previousHref, nextHref }: ResultsPagingProps) {
  // true between a click on one of the links and the new page.
  const isChangingPageRef = useRef(false);

  useEffect(() => {
    if (!isChangingPageRef.current) return;
    isChangingPageRef.current = false;
    document.getElementById(RESULTS_TITLE_ID)?.focus();
  }, [page]);

  const link =
    'flex h-island-target items-center rounded-island-control px-3 font-display text-island-label font-medium island-soft-button';

  return (
    <nav
      aria-label="Pages of the results"
      className="flex flex-wrap items-center justify-between gap-2 rounded-island-card py-2 pr-2 pl-4 island-glass"
    >
      <p className="text-island-note text-island-ink-soft">
        Page {page} of {pages}
      </p>
      <div className="flex gap-2">
        {previousHref && (
          <Link
            href={previousHref}
            onClick={() => (isChangingPageRef.current = true)}
            className={link}
          >
            Previous page
          </Link>
        )}
        {nextHref && (
          <Link href={nextHref} onClick={() => (isChangingPageRef.current = true)} className={link}>
            Next page
          </Link>
        )}
      </div>
    </nav>
  );
}
