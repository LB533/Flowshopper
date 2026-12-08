import Link from 'next/link';
import { PassportIcon, PlaneIcon } from './account-icons';
import { nextPath, type AuthMode } from './auth-form-logic';

type AuthTabsProps = {
  /** The page shown now: its tab is marked as the current page. */
  mode: AuthMode;
  /** The page to go back to after logging in, kept when switching page. */
  next: string;
};

const TABS = [
  { mode: 'login', label: 'Log in', path: '/login', icon: <PassportIcon /> },
  { mode: 'signup', label: 'Sign up', path: '/signup', icon: <PlaneIcon /> },
] as const;

/**
 * The tabs with the page to go back to, read on the server from the URL: the streamed HTML has
 * the right links before any JavaScript runs. Inside `<Suspense>`, with `AuthTabs` and
 * `next="/"` as the fallback.
 */
export async function AuthTabsFromUrl({
  mode,
  searchParams,
}: {
  mode: AuthMode;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <AuthTabs mode={mode} next={nextPath((await searchParams).next)} />;
}

/**
 * "Log in" and "Sign up" at the top of the form (SPEC § 8 bis): two links between the two pages,
 * not tabs of one page, so they are a `nav` with `aria-current`.
 */
export function AuthTabs({ mode, next }: AuthTabsProps) {
  return (
    <nav
      aria-label="Log in or sign up"
      className="flex gap-1 rounded-account-button border-2 border-account-tabs-edge bg-account-tabs p-1"
    >
      {TABS.map((tab) => {
        const isCurrent = tab.mode === mode;
        return (
          <Link
            key={tab.mode}
            href={next === '/' ? tab.path : `${tab.path}?next=${encodeURIComponent(next)}`}
            aria-current={isCurrent ? 'page' : undefined}
            className={`flex h-island-target flex-1 items-center justify-center gap-2 rounded-account-field text-island-label ${
              isCurrent
                ? 'border-2 border-account-sun-soft bg-white font-semibold text-island-ink'
                : 'font-medium text-island-ink-soft hover:underline'
            }`}
          >
            {tab.icon}
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
