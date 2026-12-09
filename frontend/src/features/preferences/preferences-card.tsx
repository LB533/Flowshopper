import Link from 'next/link';
import type { ReactNode } from 'react';
import { LeafIcon } from '@/features/auth/account-icons';
import { STORE_NAME } from '@/lib/store-name';

type PreferencesCardProps = { children: ReactNode };

/**
 * The card of the preferences pages (#32), in the style of the login page (SPEC § 8 bis): the
 * cream card on the sky, one column, the store's name leading back to the island (the page has
 * no other bar).
 */
export function PreferencesCard({ children }: PreferencesCardProps) {
  return (
    <section
      aria-labelledby="preferences-title"
      className="relative flex w-full max-w-180 flex-col gap-5 rounded-account-card border-3 border-account-card-edge bg-account-card px-5 py-6 text-island-ink shadow-account-card sm:px-10 sm:py-9"
    >
      <Link
        href="/"
        className="inline-flex h-island-target items-center gap-2.5 self-start rounded-full border-2 border-account-card-edge pr-4 pl-3 font-display text-island-lead text-account-green"
      >
        <LeafIcon />
        {STORE_NAME}
        <span className="sr-only">, back to the island</span>
      </Link>
      {children}
    </section>
  );
}
