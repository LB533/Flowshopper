import { Suspense } from 'react';
import { BackendStatus } from '@/features/health/backend-status';
import { StatusMessage } from '@/ui/status-message';

export default function HomePage() {
  return (
    <>
      <h1 className="text-3xl font-bold">Flowshopper</h1>
      <p className="text-lg">The online grocery store of Nook island.</p>
      <Suspense fallback={<StatusMessage>Site server: checking…</StatusMessage>}>
        <BackendStatus />
      </Suspense>
    </>
  );
}
