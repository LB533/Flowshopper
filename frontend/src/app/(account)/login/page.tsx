import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AccountCard } from '@/features/auth/account-card';
import { AuthPage } from '@/features/auth/auth-page';
import { StatusMessage } from '@/ui/status-message';

export const metadata: Metadata = { title: 'Log in' };

// Login page of the store (#106, SPEC § 8 bis). `?next=` is the page to go back to after.
export default function LoginPage({ searchParams }: PageProps<'/login'>) {
  return (
    <AccountCard mode="login" searchParams={searchParams}>
      {/* The card is static; the form waits for the session (a logged-in villager goes on). */}
      <Suspense fallback={<StatusMessage surface="light">Loading…</StatusMessage>}>
        <AuthPage mode="login" searchParams={searchParams} />
      </Suspense>
    </AccountCard>
  );
}
