import Link from 'next/link';
import type { ReactNode } from 'react';
import { AccountStatus } from '@/features/auth/account-status';
import { CartBadge } from '@/features/cart/cart-badge';
import { CartStatus } from '@/features/cart/cart-status';
import { SearchBox } from '@/features/search/search-box';
import { IslandBackdrop } from './island-backdrop';

type IslandPageShellProps = {
  /** The page in front: the cart link says so on the cart, the search page has its own field. */
  currentPage: 'cart' | 'search';
  children: ReactNode;
};

// The cart is a column; the results need room for the filters and 4 columns of cards.
const WIDTHS = { cart: 'max-w-4xl', search: 'max-w-6xl' } as const;

/**
 * The frame of the store's pages in the island's look, /cart and /search (DECISIONS.md "Cart"):
 * the island blurred behind, a glass bar like the island's, and the page in a column in front.
 */
export function IslandPageShell({ currentPage, children }: IslandPageShellProps) {
  return (
    <div className="relative min-h-dvh bg-island-sea text-island-ink">
      <IslandBackdrop />
      <header className="relative mx-5.25 mt-4 flex flex-wrap items-center gap-3 rounded-island-bar py-2 pr-2.25 pl-2 island-glass phone:mx-2.75 phone:mt-2.75 phone:gap-2 phone:py-1.25 phone:pr-1.25">
        <Link
          href="/"
          className="flex h-island-target grow items-center rounded-island-button px-2.5 font-display text-island-brand font-semibold tracking-wide phone:text-island-lead"
        >
          <span aria-hidden="true">←&nbsp;</span>
          [STORE NAME]
          <span className="sr-only">, back to the island</span>
        </Link>
        {/* On a phone, the field takes a row of its own under the bar's buttons. */}
        {currentPage !== 'search' && (
          <SearchBox look="island" className="w-64 phone:order-last phone:w-full" />
        )}
        <AccountStatus look="island" />
        <CartBadge look="action" isCurrentPage={currentPage === 'cart'} />
      </header>
      <main
        id="main"
        tabIndex={-1}
        className={`relative mx-auto flex w-full flex-col px-5.25 py-6 phone:px-2.75 phone:py-3 ${WIDTHS[currentPage]}`}
      >
        {children}
      </main>
      <CartStatus />
    </div>
  );
}
