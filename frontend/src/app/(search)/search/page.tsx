import type { Metadata } from 'next';
import { SearchPage } from '@/features/search/search-page';

export const metadata: Metadata = { title: 'Search' };

// The results of the search bar (#108): `/search?q=…&labels=…&page=…`.
export default function Search({ searchParams }: PageProps<'/search'>) {
  return <SearchPage searchParams={searchParams} />;
}
