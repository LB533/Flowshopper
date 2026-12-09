import { redirect } from 'next/navigation';
import { nextPath } from '@/features/auth/auth-form-logic';
import { SessionRenewal } from '@/features/auth/session-renewal';
import { RetryButton } from '@/ui/retry-button';
import { StatusMessage } from '@/ui/status-message';
import { PrivacyChoices } from '@/features/profile/privacy-choices';
import { readConsents } from '@/features/profile/read-consents';
import { Onboarding } from './onboarding';
import { PreferencesForm } from './preferences-form';
import { readCategories, readPreferences } from './read-preferences';

type PreferencesPageProps = {
  /** "welcome": the onboarding after the sign-up; "profile": everything on one page. */
  kind: 'welcome' | 'profile';
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const PATHS = { welcome: '/welcome', profile: '/account/preferences' } as const;

/**
 * The villager's saved answers, for the onboarding or the profile. A visitor is sent to the
 * login, which comes back here. Without the categories, the aisles question says so.
 */
export async function PreferencesPage({ kind, searchParams }: PreferencesPageProps) {
  const next = nextPath((await searchParams).next);
  const [preferences, categories, consents] = await Promise.all([
    readPreferences(),
    readCategories(),
    kind === 'welcome' ? readConsents() : null,
  ]);

  if (!preferences.success && preferences.code === 401) {
    redirect(`/login?next=${encodeURIComponent(PATHS[kind])}`);
  }
  if (!preferences.success) {
    return (
      <div className="flex flex-col items-start gap-3">
        <StatusMessage surface="light" tone="danger">
          Your preferences cannot be shown right now. The store is having trouble reaching its
          server.
        </StatusMessage>
        <RetryButton className="rounded-account-button bg-account-green px-4 font-display text-island-ui font-medium text-white" />
      </div>
    );
  }
  const tree = categories.success ? categories.data.categories : [];
  return (
    <>
      {kind === 'welcome' ? (
        <>
          <Onboarding preferences={preferences.data} categories={tree} next={next} />
          {/* Asked at the sign-up too (#31): off until the villager says yes. */}
          <PrivacyChoices
            consents={
              consents?.success ? consents.data : { PERSONALIZATION: false, ANALYTICS: false }
            }
            isFramed={false}
          />
        </>
      ) : (
        <PreferencesForm preferences={preferences.data} categories={tree} />
      )}
      {/* These pages have no bar, whose account button keeps the session alive (#117). */}
      <SessionRenewal />
    </>
  );
}
