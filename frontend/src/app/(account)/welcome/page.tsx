import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PreferencesCard } from '@/features/preferences/preferences-card';
import { PreferencesPage } from '@/features/preferences/preferences-page';
import { StatusMessage } from '@/ui/status-message';

export const metadata: Metadata = { title: 'Welcome to the island' };

// The preferences onboarding (#32), right after the sign-up: three questions, each can be skipped.
export default function WelcomePage({ searchParams }: PageProps<'/welcome'>) {
  return (
    <PreferencesCard>
      {/* The card is static; the questions wait for the villager's preferences. */}
      <Suspense fallback={<StatusMessage surface="light">Loading…</StatusMessage>}>
        <PreferencesPage kind="welcome" searchParams={searchParams} />
      </Suspense>
    </PreferencesCard>
  );
}
