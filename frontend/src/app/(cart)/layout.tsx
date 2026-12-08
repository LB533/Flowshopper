import Link from 'next/link';
import { AccountStatus } from '@/features/auth/account-status';
import { CartBadge } from '@/features/cart/cart-badge';
import { CartStatus } from '@/features/cart/cart-status';
import { IslandBackdrop } from '@/features/island/island-backdrop';

// Layout of the cart page (#107): the island's look (DECISIONS.md "Cart"), the island blurred
// behind, a glass bar like the island's, and the page in a column in front.
export default function CartLayout({ children }: LayoutProps<'/'>) {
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
        <AccountStatus look="island" />
        <CartBadge look="action" isCurrentPage />
      </header>
      <main
        id="main"
        tabIndex={-1}
        className="relative mx-auto flex w-full max-w-4xl flex-col px-5.25 py-6 phone:px-2.75 phone:py-3"
      >
        {children}
      </main>
      <CartStatus />
    </div>
  );
}
