'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { SearchBox } from '@/features/search/search-box';
import { PLACES, placePath } from './places';

type SiteMenuProps = {
  /** The account part, read on the server (`<AccountStatus look="menu" />`). */
  account: ReactNode;
  /**
   * On the island: goes into a place with the camera. Elsewhere the places are plain links to
   * their page.
   */
  onEnterPlace?: (slug: string) => void;
  /** Without the search field: on the search page, which has its own. */
  hasSearch?: boolean;
};

/**
 * The round menu at the top right of every page, instead of a bar across the top: a button that
 * opens a panel below it, on the right, with the search, the places of the island and the
 * account. A disclosure (WAI-ARIA disclosure pattern), not an ARIA menu: its content is a search
 * form, links and buttons, reached with Tab in the usual order, right after the button.
 *
 * Escape closes it and gives the focus back to the button; a click elsewhere closes it too, and
 * so do choosing a place and sending the search.
 */
export function SiteMenu({ account, onEnterPlace, hasSearch = true }: SiteMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    function handleKey(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      setIsOpen(false);
      toggleRef.current?.focus();
    }
    function handlePointer(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setIsOpen(false);
    }
    document.addEventListener('keydown', handleKey);
    document.addEventListener('pointerdown', handlePointer);
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('pointerdown', handlePointer);
    };
  }, [isOpen]);

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        ref={toggleRef}
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setIsOpen(!isOpen)}
        className="flex size-12 cursor-pointer items-center justify-center rounded-full text-island-ink island-glass"
      >
        <MenuIcon isOpen={isOpen} />
        <span className="sr-only">Menu</span>
      </button>

      <div
        id={panelId}
        hidden={!isOpen}
        // The search sends the villager to the results: the panel closes behind them too.
        onSubmit={() => setIsOpen(false)}
        className="absolute top-full right-0 z-30 mt-2 flex w-[min(20rem,calc(100vw-1.5rem))] flex-col gap-3 rounded-island-card p-3 text-island-ink island-glass"
      >
        {hasSearch && <SearchBox look="island" className="w-full" />}

        {/* The suggestions (#39): a page of their own, for every page's menu. */}
        <Link
          href="/for-you"
          onClick={() => setIsOpen(false)}
          className="flex h-island-target items-center gap-2.5 rounded-island-control bg-white/85 px-3 font-display text-island-ui font-semibold hover:bg-white"
        >
          <span aria-hidden="true">✦</span>
          For you
        </Link>

        {/* The store in five steps, for a first visit. */}
        <Link
          href="/guide"
          onClick={() => setIsOpen(false)}
          className="flex h-island-target items-center gap-2.5 rounded-island-control px-3 font-display text-island-ui font-medium hover:bg-white/70"
        >
          <span aria-hidden="true">?</span>
          How it works
        </Link>

        <nav aria-label="Places of the island">
          <ul className="flex flex-col">
            {PLACES.map((place) => {
              const content = (
                <>
                  {/* The accent colour is decoration: the name says which place it is. */}
                  <span
                    aria-hidden="true"
                    className="size-2.25 shrink-0 rounded-full"
                    style={{ background: place.accent }}
                  />
                  {place.name}
                </>
              );
              const className =
                'flex h-island-target w-full cursor-pointer items-center gap-2.5 rounded-island-control px-3 text-left font-display text-island-ui font-medium hover:bg-white/70';
              return (
                <li key={place.slug}>
                  {onEnterPlace ? (
                    <button
                      type="button"
                      onClick={() => {
                        setIsOpen(false);
                        onEnterPlace(place.slug);
                      }}
                      className={className}
                    >
                      {content}
                    </button>
                  ) : (
                    // The place is another page: the panel closes behind the link.
                    <Link
                      href={placePath(place.slug)}
                      onClick={() => setIsOpen(false)}
                      className={className}
                    >
                      {content}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="flex flex-col rounded-island-control bg-white/85 px-3 py-3 font-display text-island-ui">
          {account}
        </div>
      </div>
    </div>
  );
}

// Three lines, or a cross when the panel is open. Decorative: the button says "Menu".
function MenuIcon({ isOpen }: { isOpen: boolean }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      aria-hidden="true"
    >
      {isOpen ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
    </svg>
  );
}
