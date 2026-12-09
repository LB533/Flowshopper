import type { Metadata } from 'next';
import { Suspense } from 'react';
import { firstOf, periodOf } from '@/features/backoffice/backoffice-logic';
import { SalesView } from '@/features/backoffice/sales-view';
import { ViewPage } from '@/features/backoffice/view-page';
import { StatusMessage } from '@/ui/status-message';

export const metadata: Metadata = { title: 'Sales · Back-office' };

export default function SalesPage({ searchParams }: PageProps<'/backoffice/sales'>) {
  return (
    <Suspense fallback={<StatusMessage>Loading…</StatusMessage>}>
      <Sales searchParams={searchParams} />
    </Suspense>
  );
}

async function Sales({ searchParams }: Pick<PageProps<'/backoffice/sales'>, 'searchParams'>) {
  const params = await searchParams;
  const period = periodOf(firstOf(params.from), firstOf(params.to), new Date());
  return <ViewPage view="sales">{() => <SalesView period={period} />}</ViewPage>;
}
