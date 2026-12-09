import type { CSSProperties } from 'react';
import type { CatalogProduct } from '@/features/catalog/catalog.schemas';
import { ProductCard } from '@/features/catalog/product-card';
import { CompareLink } from '@/features/compare/compare-link';
import { SearchPerformed } from '@/features/recommendations/browsing-events';
import { RetryButton } from '@/ui/retry-button';
import { StatusMessage } from '@/ui/status-message';
import type { ApiResult } from '@/lib/api/response';
import { ResultsPaging } from './results-paging';
import {
  filterCount,
  PAGE_SIZE,
  pageCount,
  searchHref,
  type SearchCriteria,
} from './search-params';

/** Id of the title of the results: the focus goes to it after a change of page. */
export const RESULTS_TITLE_ID = 'results-title';

type SearchResultsProps = {
  criteria: SearchCriteria;
  /** The answer of `GET /products`, or null when nothing was asked yet. */
  result: ApiResult<{ items: CatalogProduct[]; total: number }> | null;
};

const CARD = 'rounded-island-card bg-white px-5 py-4 shadow-island-card';

/**
 * The products found, with how many there are and the links between pages. The cards are those
 * of the places of the island, on a neutral wall colour.
 */
export function SearchResults({ criteria, result }: SearchResultsProps) {
  if (!result) {
    return (
      <div className={CARD}>
        <p className="text-island-ui">
          Type the name of a product, a brand or a category, or choose filters.
        </p>
      </div>
    );
  }
  if (!result.success) {
    return (
      <div className={`${CARD} flex flex-col items-start gap-3`}>
        <StatusMessage surface="light" tone="danger">
          The results cannot be shown right now. The store is having trouble reaching its server.
        </StatusMessage>
        <RetryButton className="rounded-island-button bg-island-action px-4 font-display text-island-ui font-medium text-island-on-action" />
      </div>
    );
  }

  const { items, total } = result.data;
  const pages = pageCount(total);
  const first = (criteria.page - 1) * PAGE_SIZE + 1;
  const last = first + items.length - 1;

  return (
    <section
      aria-labelledby={RESULTS_TITLE_ID}
      // The wall colour of the cards' thumbnails (set by the interior in a place).
      style={{ '--place-wall': 'var(--island-veil-light)' } as CSSProperties}
      className="@container flex flex-col gap-3"
    >
      <SearchPerformed query={criteria.q} resultCount={total} />
      <div className={`${CARD} flex flex-col gap-0.5 py-3`}>
        <h2
          id={RESULTS_TITLE_ID}
          tabIndex={-1}
          className="font-display text-island-lead font-semibold"
        >
          {resultsTitle(total, criteria.q)}
        </h2>
        {/* Announced when the results change: a new search, new filters, another page. */}
        <p role="status" className="text-island-label text-island-ink-soft">
          {items.length > 0
            ? `Products ${first} to ${last} of ${total}`
            : noResultText(total, criteria)}
        </p>
      </div>

      {items.length > 0 && (
        <div className="grid grid-cols-2 gap-3 @lg:grid-cols-3 @3xl:grid-cols-4">
          {items.map((product) => (
            <ProductCard key={product.id} product={product} from="search" />
          ))}
        </div>
      )}
      {items.length > 0 && <CompareLink />}

      {pages > 1 && (
        <ResultsPaging
          page={criteria.page}
          pages={pages}
          previousHref={
            criteria.page > 1 ? searchHref({ ...criteria, page: criteria.page - 1 }) : undefined
          }
          nextHref={
            criteria.page < pages ? searchHref({ ...criteria, page: criteria.page + 1 }) : undefined
          }
        />
      )}
    </section>
  );
}

// "12 products for “jam”", "1 product", "No product".
function resultsTitle(total: number, q: string): string {
  const count = total === 0 ? 'No product' : `${total} ${total === 1 ? 'product' : 'products'}`;
  return q ? `${count} for “${q}”` : count;
}

// What to do when the page has nothing to show.
function noResultText(total: number, criteria: SearchCriteria): string {
  if (total > 0) return 'This page is empty. Go back to the first one.';
  return filterCount(criteria) > 0
    ? 'Try other words, or fewer filters.'
    : 'Try other words, or a shorter search.';
}
