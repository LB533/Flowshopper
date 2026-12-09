import Link from 'next/link';
import { redirect } from 'next/navigation';
import { LeafIcon } from '@/features/auth/account-icons';
import { SessionRenewal } from '@/features/auth/session-renewal';
import { RetryButton } from '@/ui/retry-button';
import { StatusMessage } from '@/ui/status-message';
import { CARD } from './card';
import { Orders } from './orders';
import { Overview } from './overview';
import { Passport } from './passport';
import { tabOf } from './profile-logic';
import { ProfileTabs } from './profile-tabs';
import { readMyData } from './read-my-data';
import { Settings } from './settings';
import { STORE_NAME } from '@/lib/store-name';

type ProfilePageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * The villager's profile (SPEC § 8 ter, adapted in DECISIONS.md "Profile page"): the passport,
 * then the tab of the address. Only what the site server holds is shown. A visitor is sent to
 * the login, which comes back here.
 */
export async function ProfilePage({ searchParams }: ProfilePageProps) {
  const tab = tabOf((await searchParams).tab);
  const result = await readMyData();

  if (!result.success && result.code === 401) {
    const here = tab === 'overview' ? '/account' : `/account?tab=${tab}`;
    redirect(`/login?next=${encodeURIComponent(here)}`);
  }

  return (
    <div className="flex w-full max-w-275 flex-col gap-5.5">
      <header
        className={`flex flex-wrap items-center gap-3.5 rounded-account-button py-2.5 pr-3 pl-4 ${CARD}`}
      >
        {/* The store's name, the way back to the island: the page has no other bar. */}
        <Link
          href="/"
          className="inline-flex h-island-target items-center gap-2.5 rounded-full pr-3 font-display text-island-lead"
        >
          <span className="flex size-10 items-center justify-center rounded-full bg-account-mint text-account-green">
            <LeafIcon />
          </span>
          {STORE_NAME}
          <span className="sr-only">, back to the island</span>
        </Link>
        <span className="text-island-note font-semibold text-account-green">Your account</span>
      </header>

      {result.success ? (
        <>
          <Passport profile={result.data.profile} />
          <ProfileTabs current={tab} />
          {tab === 'overview' && <Overview data={result.data} now={new Date()} />}
          {tab === 'orders' && <Orders orders={result.data.orders} />}
          {tab === 'settings' && (
            <Settings preferences={result.data.preferences} consents={result.data.consents} />
          )}
        </>
      ) : (
        <div className={`flex flex-col items-start gap-3 p-5.5 ${CARD}`}>
          <h1 className="font-display text-island-title font-medium">Your account</h1>
          <StatusMessage surface="light" tone="danger">
            Your account cannot be shown right now. The store is having trouble reaching its server.
          </StatusMessage>
          <RetryButton className="rounded-account-button bg-account-green px-4 font-display text-island-ui font-medium text-white" />
        </div>
      )}
      {/* The page has no bar, whose account button keeps the session alive (#117). */}
      <SessionRenewal />
    </div>
  );
}
