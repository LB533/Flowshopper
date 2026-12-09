import { connection } from 'next/server';
import { Suspense } from 'react';
import { catalogFiltersSchema, productPageListSchema } from '@/features/catalog/catalog.schemas';
import { apiGet } from '@/lib/api/server';
import { StatusMessage } from '@/ui/status-message';
import { SearchFilters } from './search-filters';
import { SearchForm } from './search-form';
import { apiQuery, criteriaOf, hasCriteria } from './search-params';
import { SearchResults } from './search-results';

type SearchPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * The results page of the search (#108), in the island's look like the cart: a clear glass panel
 * over the blurred island, the text always on an opaque surface. The words on top, the filters
 * beside the results (above them on a phone, folded).
 */
export function SearchPage({ searchParams }: SearchPageProps) {
  return (
    <div className="flex flex-col gap-3 rounded-island-panel px-5 pt-5 pb-5 island-glass-clear phone:rounded-island-sheet phone:px-2.25 phone:pt-2.25">
      <header className="flex flex-col gap-3 rounded-island-card px-5 py-4 island-glass phone:px-4 phone:py-3">
        <h1 className="font-display text-island-title font-semibold tracking-tight phone:text-island-title-sm">
          Search the store
        </h1>
        {/* An empty box of the field's height while the address is read. */}
        <Suspense fallback={<div className="h-[4.5rem]" />}>
          <WordsField searchParams={searchParams} />
        </Suspense>
      </header>
      <Suspense
        fallback={
          <div className="rounded-island-card bg-white px-5 py-4 shadow-island-card">
            <StatusMessage surface="light">Loading the results…</StatusMessage>
          </div>
        }
      >
        <FiltersAndResults searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

// The field of the words, filled with those of the address.
async function WordsField({ searchParams }: SearchPageProps) {
  await connection();
  return <SearchForm q={criteriaOf(await searchParams).q} />;
}

async function FiltersAndResults({ searchParams }: SearchPageProps) {
  // Read at every request, never at build time.
  await connection();
  const criteria = criteriaOf(await searchParams);
  // The filters and the results at the same time. The results are read with the villager's
  // session: the site server may then put them in the AI's order (#41).
  const [filters, result] = await Promise.all([
    apiGet('/products/filters', catalogFiltersSchema),
    hasCriteria(criteria)
      ? apiGet(`/products?${apiQuery(criteria)}`, productPageListSchema, { withSession: true })
      : null,
  ]);

  return (
    <div className="grid grid-cols-[17rem_1fr] items-start gap-3 phone:grid-cols-1">
      <SearchFilters criteria={criteria} filters={filters.success ? filters.data : null} />
      <SearchResults criteria={criteria} result={result} />
    </div>
  );
}
