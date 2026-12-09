import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ProfilePage } from '@/features/profile/profile-page';
import { StatusMessage } from '@/ui/status-message';

export const metadata: Metadata = { title: 'Your account' };

// The villager's profile (SPEC § 8 ter): the passport, the overview, the orders and the settings.
export default function AccountPage({ searchParams }: PageProps<'/account'>) {
  return (
    // The account is read at request time; the sky of the layout shows at once.
    <Suspense fallback={<StatusMessage surface="light">Loading…</StatusMessage>}>
      <ProfilePage searchParams={searchParams} />
    </Suspense>
  );
}
