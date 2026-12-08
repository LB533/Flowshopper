import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AccountCard } from '@/features/auth/account-card';
import { AuthPage } from '@/features/auth/auth-page';
import { StatusMessage } from '@/ui/status-message';

export const metadata: Metadata = { title: 'Create an account' };

// Sign-up page of the store (#106, SPEC § 8 bis): a new villager, logged in at once.
export default function SignUpPage({ searchParams }: PageProps<'/signup'>) {
  return (
    <AccountCard mode="signup" searchParams={searchParams}>
      {/* The card is static; the form waits for the session (a logged-in villager goes on). */}
      <Suspense fallback={<StatusMessage surface="light">Loading…</StatusMessage>}>
        <AuthPage mode="signup" searchParams={searchParams} />
      </Suspense>
    </AccountCard>
  );
}
