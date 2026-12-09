'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';

type PageLinksProps = {
  /** Page shown now: the focus is checked again each time it changes. */
  page: number;
  /** Address of the previous page, or undefined on the first page. */
  previousHref: string | undefined;
  /** Address of the next page, or undefined on the last page. */
  nextHref: string | undefined;
};

/**
 * "Previous products" and "Next products". On the first and the last page one of them is gone;
 * if it had the focus, the focus would fall back to the top of the page. So after a change of
 * page started from these links, the focus moves to the link that remains (WCAG 2.4.3).
 */
// The name of the list whose link was just used ("Pages of Pantry"). Outside the component, so
// it survives the links being mounted again while the new page loads.
let changingList: string | null = null;

/** The name of the navigation around the links, which tells the lists apart. */
function listName(container: HTMLElement | null): string | null {
  return container?.closest('nav')?.getAttribute('aria-label') ?? null;
}

export function PageLinks({ page, previousHref, nextHref }: PageLinksProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || changingList === null || listName(container) !== changingList) return;
    changingList = null;
    // The link still exists and keeps the focus: nothing to do.
    if (container.contains(document.activeElement)) return;
    container.querySelector('a')?.focus();
  }, [page]);

  function startChange() {
    changingList = listName(containerRef.current);
  }

  return (
    <div ref={containerRef} className="flex gap-2">
      {previousHref && (
        <PageLink href={previousHref} onClick={startChange}>
          Previous products
        </PageLink>
      )}
      {nextHref && (
        <PageLink href={nextHref} onClick={startChange}>
          Next products
        </PageLink>
      )}
    </div>
  );
}

type PageLinkProps = {
  href: string;
  onClick: () => void;
  children: string;
};

function PageLink({ href, onClick, children }: PageLinkProps) {
  return (
    // scroll={false}: the island and the panel stay where they are; only the products change.
    // replace: the pages are not added to the history, so Back and "Leave" still go back to the
    // island in one step.
    <Link
      href={href}
      scroll={false}
      replace
      onClick={onClick}
      className="flex h-island-target items-center rounded-island-control px-3 font-display text-island-label font-medium island-soft-button"
    >
      {children}
    </Link>
  );
}
