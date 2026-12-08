import type { Metadata } from 'next';
import { ComparePage } from '@/features/compare/compare-page';

export const metadata: Metadata = { title: 'Compare products' };

// 2 or 3 products side by side (#30), chosen with "Compare" on their cards.
export default function Compare({ searchParams }: PageProps<'/compare'>) {
  return <ComparePage searchParams={searchParams} />;
}
