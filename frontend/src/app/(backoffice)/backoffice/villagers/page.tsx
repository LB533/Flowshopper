import type { Metadata } from 'next';
import { Suspense } from 'react';
import { firstOf } from '@/features/backoffice/backoffice-logic';
import { ViewPage } from '@/features/backoffice/view-page';
import { VillagersView } from '@/features/backoffice/villagers-view';
import { StatusMessage } from '@/ui/status-message';

export const metadata: Metadata = { title: 'Villager data · Back-office' };

export default function VillagersPage({ searchParams }: PageProps<'/backoffice/villagers'>) {
  return (
    <Suspense fallback={<StatusMessage>Loading…</StatusMessage>}>
      <Villagers searchParams={searchParams} />
    </Suspense>
  );
}

async function Villagers({
  searchParams,
}: Pick<PageProps<'/backoffice/villagers'>, 'searchParams'>) {
  const params = await searchParams;
  const q = firstOf(params.q)?.trim() || undefined;
  const pseudonym = firstOf(params.pseudonym) || undefined;
  return (
    <ViewPage view="villagers">{() => <VillagersView q={q} pseudonym={pseudonym} />}</ViewPage>
  );
}
