import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import { IslandDrawing, LeafIcon, TentDrawing } from './account-icons';
import type { AuthMode } from './auth-form-logic';
import { AuthTabs, AuthTabsFromUrl } from './auth-tabs';
import { STORE_NAME } from '@/lib/store-name';

type AccountCardProps = {
  mode: AuthMode;
  /** The page's search params: the tabs keep `?next=`. */
  searchParams: Promise<Record<string, string | string[] | undefined>>;
  /** The form, read at request time (inside `<Suspense>` in the page). */
  children: ReactNode;
};

// Texts of the kit's mockups, in English (CODING.md § 9; DECISIONS.md "Login and sign-up pages").
const TEXTS = {
  login: {
    drawing: <IslandDrawing />,
    welcome: 'Welcome back to the island!',
    story:
      'Show your passport at the island’s welcome desk to find your neighbours and your house.',
    title: 'Show your passport',
    lead: 'Enter your details to come aboard.',
  },
  signup: {
    drawing: <TentDrawing />,
    welcome: 'Off on an adventure!',
    story: 'Pack your tent and start a peaceful new life on the island.',
    title: 'New plane ticket',
    lead: 'Create your island passport!',
  },
} as const;

/**
 * The card of the login and sign-up pages (SPEC § 8 bis): the green welcome panel, then the form
 * with its "Log in / Sign up" links. Two columns on a wide screen, one on a phone (the panel
 * above the form), by wrapping like the mockup.
 */
export function AccountCard({ mode, searchParams, children }: AccountCardProps) {
  const texts = TEXTS[mode];

  return (
    <div className="relative flex w-full max-w-205 flex-wrap overflow-hidden rounded-account-card border-3 border-account-card-edge bg-account-card text-island-ink shadow-account-card">
      <section
        aria-label="Welcome"
        className="flex min-w-0 grow basis-76 flex-col gap-6 account-panel px-6.5 pt-6.5 pb-7 text-white"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* The store's name, a way back to the island (the page has no other bar). */}
          <Link
            href="/"
            className="inline-flex h-island-target items-center gap-2.5 rounded-full border-2 border-white/45 pr-4 pl-3 font-display text-island-lead"
          >
            <LeafIcon />
            {STORE_NAME}
            <span className="sr-only">, back to the island</span>
          </Link>
          <span className="rounded-full bg-account-sun px-3 py-1 text-island-caption font-bold tracking-wider text-island-ink">
            ISLAND PASS
          </span>
        </div>

        <div className="flex grow flex-col items-center justify-center gap-4 py-3 text-center">
          <div className="flex size-23 items-center justify-center rounded-full border-4 border-account-medal-edge bg-account-medal shadow-account-medal">
            {texts.drawing}
          </div>
          {/* Not a heading: the page's only h1 is the form's title (CODING.md § 5). */}
          <p className="font-display text-island-title leading-tight">{texts.welcome}</p>
          <p className="max-w-68 text-island-ui leading-relaxed">{texts.story}</p>
        </div>

        {/* Lilou, the island's welcome host: an original character (SPEC § 8 bis). */}
        <figure className="rounded-account-bubble border-3 border-account-sun bg-white px-4 py-3.5 text-island-ink shadow-account-bubble">
          <figcaption className="mb-2 inline-block rounded-full bg-account-sun px-3 py-0.5 text-island-caption font-bold">
            Lilou, island welcome host
          </figcaption>
          <blockquote className="text-island-label leading-relaxed font-semibold">
            “So glad to see you! Have a look at the notice board in the square, there is something
            new today!”
          </blockquote>
        </figure>
      </section>

      <section
        aria-labelledby="account-title"
        className="flex min-w-0 grow basis-89 flex-col gap-4 px-5 py-6 sm:px-10 sm:py-9"
      >
        {/* Read on the server with `?next=`; the fallback has the same links, without it. */}
        <Suspense fallback={<AuthTabs mode={mode} next="/" />}>
          <AuthTabsFromUrl mode={mode} searchParams={searchParams} />
        </Suspense>
        <div>
          <h1 id="account-title" className="mb-1 font-display text-island-title-sm font-medium">
            {texts.title}
          </h1>
          <p className="text-island-ui text-island-ink-soft">{texts.lead}</p>
        </div>
        {children}
      </section>
    </div>
  );
}
