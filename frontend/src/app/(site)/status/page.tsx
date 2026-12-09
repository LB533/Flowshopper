import type { Metadata } from 'next';
import { Suspense } from 'react';
import { BackendStatus } from '@/features/health/backend-status';
import { StatusMessage } from '@/ui/status-message';

export const metadata: Metadata = { title: 'Status' };

// Health of the site server, moved from the home page when the island took its place.
export default function StatusPage() {
  return (
    <>
      <h1 className="text-3xl font-bold">Store status</h1>
      <Suspense fallback={<StatusMessage>Site server: checking…</StatusMessage>}>
        <BackendStatus />
      </Suspense>
    </>
  );
}
