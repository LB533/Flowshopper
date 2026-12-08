import type { ReactNode } from 'react';
import { CartBadge } from '@/features/cart/cart-badge';
import { SearchBox } from '@/features/search/search-box';
import { SearchLink } from '@/features/search/search-link';
import { PLACES } from './places';

type IslandBarProps = {
  onEnter: (slug: string) => void;
  /** "Log in" or "Account" (#106), read on the server. */
  account: ReactNode;
};

type WhereToBarProps = {
  onEnter: (slug: string) => void;
};

/**
 * Glass bar at the top of the island (SPEC § 5): the store name, one button per place (desktop
 * only; the phone has the "Where do you want to go?" bar), the search, the account and the cart
 * counter.
 */
export function IslandBar({ onEnter, account }: IslandBarProps) {
  return (
    <header className="absolute inset-x-5.25 top-4 flex flex-wrap items-center gap-3 rounded-island-bar py-2 pr-2.25 pl-4.5 text-island-ink island-glass phone:inset-x-2.75 phone:top-2.75 phone:gap-2 phone:py-1.25 phone:pr-1.25 phone:pl-3.5">
      <h1 className="grow font-display text-island-brand font-semibold tracking-wide phone:text-island-lead">
        [STORE NAME]
      </h1>
      <nav aria-label="Places of the island" className="flex flex-wrap gap-0.5 phone:hidden">
        {PLACES.map((place) => (
          <button
            key={place.slug}
            type="button"
            onClick={() => onEnter(place.slug)}
            className="h-island-target cursor-pointer rounded-island-button px-3 font-display text-island-ui font-medium hover:bg-white/70"
          >
            {place.name}
          </button>
        ))}
      </nav>
      {/* The search (#108): a field on a wide screen, a magnifying glass on a phone. */}
      <SearchBox look="island" className="w-40 phone:hidden" />
      <SearchLink className="hidden phone:flex" />
      {account}
      <CartBadge look="action" />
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
