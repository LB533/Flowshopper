import type { Metadata } from 'next';
import { Suspense } from 'react';
import { firstOf } from '@/features/backoffice/backoffice-logic';
import { FlowView } from '@/features/backoffice/flow-view';
import { ViewPage } from '@/features/backoffice/view-page';
import { StatusMessage } from '@/ui/status-message';

export const metadata: Metadata = { title: 'Data flow · Back-office' };

export default function FlowPage({ searchParams }: PageProps<'/backoffice/flow'>) {
  return (
    <Suspense fallback={<StatusMessage>Loading…</StatusMessage>}>
      <Flow searchParams={searchParams} />
    </Suspense>
  );
}

async function Flow({ searchParams }: Pick<PageProps<'/backoffice/flow'>, 'searchParams'>) {
  const simulated = firstOf((await searchParams).simulated) === 'true';
  return <ViewPage view="flow">{() => <FlowView simulated={simulated} />}</ViewPage>;
}
