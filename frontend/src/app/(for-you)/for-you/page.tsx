import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ProductPanel } from '@/features/catalog/product-details';
import { ForYouPage } from '@/features/recommendations/for-you-page';
import { StatusMessage } from '@/ui/status-message';

export const metadata: Metadata = { title: 'For you' };

// The suggestions of the store (#39): read at request time, for the villager who asks.
export default function ForYou() {
  return (
    <Suspense
      fallback={
        <ProductPanel>
          <StatusMessage surface="light">Loading the suggestions…</StatusMessage>
        </ProductPanel>
      }
    >
      <ForYouPage />
    </Suspense>
  );
}
