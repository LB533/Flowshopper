import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PreferencesCard } from '@/features/preferences/preferences-card';
import { PreferencesPage } from '@/features/preferences/preferences-page';
import { StatusMessage } from '@/ui/status-message';

export const metadata: Metadata = { title: 'Your preferences' };

// The villager's profile (#32): allergies, diet, aisles and display, all editable.
export default function ProfilePage({ searchParams }: PageProps<'/account/preferences'>) {
  return (
    <PreferencesCard>
      <Suspense fallback={<StatusMessage surface="light">Loading…</StatusMessage>}>
        <PreferencesPage kind="profile" searchParams={searchParams} />
      </Suspense>
    </PreferencesCard>
  );
}
