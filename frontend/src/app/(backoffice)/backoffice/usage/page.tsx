import type { Metadata } from 'next';
import { Suspense } from 'react';
import { firstOf } from '@/features/backoffice/backoffice-logic';
import { UsageView } from '@/features/backoffice/usage-view';
import { ViewPage } from '@/features/backoffice/view-page';
import { StatusMessage } from '@/ui/status-message';

export const metadata: Metadata = { title: 'Recommendations and usage · Back-office' };

export default function UsagePage({ searchParams }: PageProps<'/backoffice/usage'>) {
  return (
    <Suspense fallback={<StatusMessage>Loading…</StatusMessage>}>
      <Usage searchParams={searchParams} />
    </Suspense>
  );
}

async function Usage({ searchParams }: Pick<PageProps<'/backoffice/usage'>, 'searchParams'>) {
  const simulated = firstOf((await searchParams).simulated) === 'true';
  return <ViewPage view="usage">{() => <UsageView simulated={simulated} />}</ViewPage>;
}
