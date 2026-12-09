'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { z } from 'zod';
import { apiSend } from '@/lib/api/browser';

type AccountMenuProps = {
  /** The logged-in email, or null for a visitor. */
  email: string | null;
  /**
   * "island": the glass bar of the island; "site": the header of the other pages; "menu": inside
   * the round menu of the bars (`SiteMenu`), shown as it is, without a menu of its own.
   */
  look: 'island' | 'site' | 'menu';
};

const LOOKS = {
  island: {
    button:
      'h-island-target rounded-island-button px-3 font-display text-island-ui font-medium hover:bg-white/70',
    panel: 'rounded-island-card text-island-ink island-glass',
    action: 'rounded-island-control bg-island-action text-island-on-action',
    muted: 'text-island-ink-soft',
  },
  site: {
    button: 'min-h-target rounded-lg px-3 font-medium underline-offset-2 hover:underline',
    panel: 'rounded-lg border border-muted bg-surface text-text shadow-lg',
    action: 'rounded-lg bg-primary text-on-primary',
    muted: 'text-muted',
  },
  menu: {
    button:
      'h-island-target justify-center rounded-island-button bg-island-action px-4 font-display text-island-ui font-medium text-island-on-action',
    panel: '',
    action: 'rounded-island-button bg-white font-display text-island-ink shadow-island-chip',
    muted: 'text-island-ink-soft',
  },
} as const;

// Pages where "Log in" would lead to the page itself.
const AUTH_PATHS = ['/login', '/signup'];

/**
 * The account in every bar (#106). A visitor gets "Log in", which comes back to this page after.
 * A logged-in villager gets "Account": a small menu with the email and "Log out". After logging
 * out, the focus goes to "Log in" and the change is announced, so nobody is left on nothing.
 */
export function AccountMenu({ email, look }: AccountMenuProps) {
  const router = useRouter();
  const pathname = usePathname();
  const styles = LOOKS[look];
  const panelId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const [hasLoggedOut, setHasLoggedOut] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const logInRef = useRef<HTMLAnchorElement>(null);

  // Escape or a click elsewhere closes the menu; Escape gives the focus back to its button.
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

  // The page read the session again without it: "Log in" replaces the menu and gets the focus.
  useEffect(() => {
    if (hasLoggedOut && email === null) logInRef.current?.focus();
  }, [hasLoggedOut, email]);

  async function logOut() {
    setIsSending(true);
    setHasFailed(false);
    const result = await apiSend('/auth/logout', { method: 'POST', dataSchema: z.null() });
    setIsSending(false);
    // 401: the session had already ended, which is what was asked.
    if (!result.success && result.code !== 401) {
      setHasFailed(true);
      return;
    }
    setIsOpen(false);
    setHasLoggedOut(true);
    router.refresh();
  }

  // What a logged-in villager can do, the same in the "Account" panel and in the round menu:
  // their profile (SPEC § 8 ter), their preferences (#32), then "Log out".
  const accountActions = (
    <>
      <Link
        href="/account"
        className="mt-3 flex min-h-target items-center font-medium underline underline-offset-2"
      >
        Your account
      </Link>
      <Link
        href="/account/preferences"
        className="flex min-h-target items-center font-medium underline underline-offset-2"
      >
        Your preferences
      </Link>
      <button
        type="button"
        onClick={logOut}
        disabled={isSending}
        className={`mt-3 min-h-target w-full cursor-pointer px-4 font-medium disabled:cursor-wait ${styles.action}`}
      >
        {isSending ? 'Logging out…' : 'Log out'}
      </button>
      {hasFailed && (
        <p role="alert" className="mt-2">
          You could not be logged out. Try again.
        </p>
      )}
    </>
  );

  if (email === null) {
    if (AUTH_PATHS.includes(pathname)) return null;
    return (
      <>
        <Link
          ref={logInRef}
          href={pathname === '/' ? '/login' : `/login?next=${encodeURIComponent(pathname)}`}
          className={`flex shrink-0 items-center whitespace-nowrap ${styles.button}`}
        >
          Log in
        </Link>
        {hasLoggedOut && (
          <p role="status" className="sr-only">
            You are logged out.
          </p>
        )}
      </>
    );
  }

  // In the round menu: the account is already behind a button, so it is shown at once.
  if (look === 'menu') {
    return (
      <section aria-label="Your account">
        <p className={styles.muted}>Logged in as</p>
        <p className="font-medium break-all">{email}</p>
        {accountActions}
      </section>
    );
  }

  return (
    <div ref={rootRef} className="relative shrink-0">
      {/* A disclosure button: it shows or hides the panel below (WAI-ARIA disclosure pattern). */}
      <button
        ref={toggleRef}
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setIsOpen(!isOpen)}
        className={`flex cursor-pointer items-center whitespace-nowrap ${styles.button}`}
      >
        Account
      </button>
      <div
        id={panelId}
        hidden={!isOpen}
        className={`absolute top-full right-0 z-20 mt-2 w-max max-w-[min(20rem,calc(100vw-2rem))] px-4 py-3 ${styles.panel}`}
      >
        <p className={styles.muted}>Logged in as</p>
        {/* A long email wraps instead of widening the page. */}
        <p className="font-medium break-all">{email}</p>
        {accountActions}
      </div>
    </div>
  );
}
