import type { Metadata } from 'next';
import { Suspense } from 'react';
import { StockView } from '@/features/backoffice/stock-view';
import { ViewPage } from '@/features/backoffice/view-page';
import { StatusMessage } from '@/ui/status-message';

export const metadata: Metadata = { title: 'Stock · Back-office' };

export default function StockPage() {
  return (
    <Suspense fallback={<StatusMessage>Loading…</StatusMessage>}>
      <ViewPage view="stock">{() => <StockView />}</ViewPage>
    </Suspense>
  );
}
