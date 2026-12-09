import Link from 'next/link';
import type { ReactNode } from 'react';
import { AccountStatus } from '@/features/auth/account-status';
import { CartBadge } from '@/features/cart/cart-badge';
import { CartStatus } from '@/features/cart/cart-status';
import { IslandBackdrop } from './island-backdrop';
import { SiteMenu } from './site-menu';
import { STORE_NAME } from '@/lib/store-name';

type IslandPageShellProps = {
  /**
   * The page in front: the cart link says so on the cart, the search page has its own field.
   */
  currentPage: 'cart' | 'search' | 'product' | 'for-you';
  children: ReactNode;
};

// The cart and a product are a column; the results and the suggestions need room for 4 columns.
const WIDTHS = {
  cart: 'max-w-4xl',
  search: 'max-w-6xl',
  product: 'max-w-4xl',
  'for-you': 'max-w-6xl',
} as const;

/**
 * The frame of the store's pages in the island's look, /cart, /search, /product/<id> and /for-you
 * (DECISIONS.md "Cart"): the island blurred behind, the store name on a glass pill that leads back
 * to the island, the cart and the round menu on the right (DECISIONS.md "Round menu"), and the
 * page in a column in front.
 */
export function IslandPageShell({ currentPage, children }: IslandPageShellProps) {
  return (
    <div className="relative min-h-dvh bg-island-sea text-island-ink">
      <IslandBackdrop />
      <header className="relative z-20 mx-5.25 mt-4 flex items-start justify-between gap-3 phone:mx-2.75 phone:mt-2.75 phone:gap-2">
        <Link
          href="/"
          className="flex h-12 items-center rounded-full px-5 font-display text-island-brand font-semibold tracking-wide island-glass phone:px-4 phone:text-island-lead"
        >
          <span aria-hidden="true">←&nbsp;</span>
          {STORE_NAME}
          <span className="sr-only">, back to the island</span>
        </Link>
        <div className="flex items-center gap-2">
          <CartBadge look="action" isCurrentPage={currentPage === 'cart'} />
          <SiteMenu account={<AccountStatus look="menu" />} hasSearch={currentPage !== 'search'} />
        </div>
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
