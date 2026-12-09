import Link from 'next/link';
import { AccountStatus } from '@/features/auth/account-status';
import { CartBadge } from '@/features/cart/cart-badge';
import { CartStatus } from '@/features/cart/cart-status';
import { SiteMenu } from '@/features/island/site-menu';
import { STORE_NAME } from '@/lib/store-name';

// Layout of the plain pages of the store (the status page): the way back to the island on the
// left, the cart and the round menu on the right (DECISIONS.md "Round menu"), then a centred
// column.
export default function SiteLayout({ children }: LayoutProps<'/'>) {
  return (
    <>
      <header className="border-b border-muted">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-4 px-6 py-2">
          <Link
            href="/"
            className="flex min-h-target items-center text-lg font-semibold underline-offset-2 hover:underline"
          >
            {STORE_NAME}
          </Link>
          <div className="flex items-center gap-2">
            <CartBadge look="action" />
            <SiteMenu account={<AccountStatus look="menu" />} />
          </div>
        </div>
      </header>
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-12"
      >
        {children}
      </main>
      <CartStatus />
    </>
  );
}
