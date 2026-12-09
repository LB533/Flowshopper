import Link from 'next/link';
import type { ReactNode } from 'react';
import { CartBadge } from '@/features/cart/cart-badge';
import { PLACES } from './places';
import { SiteMenu } from './site-menu';
import { STORE_NAME } from '@/lib/store-name';

type IslandBarProps = {
  onEnter: (slug: string) => void;
  /** The account part of the menu (#106), read on the server. */
  account: ReactNode;
};

type WhereToBarProps = {
  onEnter: (slug: string) => void;
};

/**
 * The top of the island: no bar across it, so the island shows from edge to edge. The store name
 * on a glass pill on the left; on the right, "For you" (#39), the cart and the round menu, which
 * holds the search, the places and the account (DECISIONS.md "Round menu").
 */
export function IslandBar({ onEnter, account }: IslandBarProps) {
  return (
    <header className="pointer-events-none absolute inset-x-5.25 top-4 flex items-start justify-between gap-3 text-island-ink phone:inset-x-2.75 phone:top-2.75 phone:gap-2">
      <h1 className="pointer-events-auto flex h-12 items-center rounded-full px-5 font-display text-island-brand font-semibold tracking-wide island-glass phone:px-4 phone:text-island-lead">
        {STORE_NAME}
      </h1>
      <div className="pointer-events-auto flex items-center gap-2">
        {/* The suggestions (#39). On a phone, in the round menu: the top is too narrow. */}
        <Link
          href="/for-you"
          className="flex h-12 items-center gap-2 rounded-full px-5 font-display text-island-ui font-semibold island-glass phone:hidden"
        >
          <span aria-hidden="true">✦</span>
          For you
        </Link>
        <CartBadge look="action" />
        <SiteMenu account={account} onEnterPlace={onEnter} />
      </div>
    </header>
  );
}

/** Hint at the bottom of the desktop island. */
export function IslandHint() {
  return (
    <p className="absolute bottom-5 left-1/2 -translate-x-1/2 rounded-island-control px-4.5 py-2.25 font-display text-island-ui font-medium whitespace-nowrap text-island-ink island-glass phone:hidden">
      Click on a house or the market to go in
    </p>
  );
}

/**
 * Phone menu at the bottom of the island (SPEC § 5): a row of 44 px buttons that scrolls
 * sideways, each with a dot of the place's accent colour.
 */
export function WhereToBar({ onEnter }: WhereToBarProps) {
  return (
    <nav
      aria-labelledby="where-to-title"
      className="absolute inset-x-2.75 bottom-3.5 hidden rounded-island-menu py-3 pl-3 text-island-ink island-glass phone:block"
    >
      <h2 id="where-to-title" className="mb-2.25 font-display text-island-lead font-semibold">
        Where do you want to go?
      </h2>
      <ul className="no-scrollbar flex gap-2 overflow-x-auto pr-3">
        {PLACES.map((place) => (
          <li key={place.slug} className="shrink-0">
            <button
              type="button"
              onClick={() => onEnter(place.slug)}
              className="flex h-island-target cursor-pointer items-center gap-2 rounded-island-control bg-white px-3.5 font-display text-island-ui font-medium whitespace-nowrap shadow-island-chip"
            >
              {/* The accent colour is decoration: the name says which place it is. */}
              <span
                aria-hidden="true"
                className="size-2.25 rounded-full"
                style={{ background: place.accent }}
              />
              {place.name}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
