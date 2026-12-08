import Link from 'next/link';
import { AccountStatus } from '@/features/auth/account-status';
import { CartBadge } from '@/features/cart/cart-badge';
import { CartStatus } from '@/features/cart/cart-status';
import { SearchBox } from '@/features/search/search-box';

// Layout of the plain pages of the store (everything but the island): a header with the way back
// to the island, the search (#108), the account (#106) and the cart (#107), then a centred column.
export default function SiteLayout({ children }: LayoutProps<'/'>) {
  return (
    <>
      <header className="border-b border-muted">
        <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-6 py-2">
          <Link
            href="/"
            className="flex min-h-target items-center text-lg font-semibold underline-offset-2 hover:underline"
          >
            [STORE NAME]
          </Link>
          <SearchBox look="site" className="min-w-48 grow basis-48" />
          <div className="flex items-center gap-2">
            <AccountStatus look="site" />
            <CartBadge look="site" />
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
