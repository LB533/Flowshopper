import Link from 'next/link';
import { connection } from 'next/server';
import { apiGet } from '@/lib/api/server';
import { RetryButton } from '@/ui/retry-button';
import { StatusMessage } from '@/ui/status-message';
import {
  categoryTreeSchema,
  productPageListSchema,
  type CatalogProduct,
  type CategoryNode,
} from './catalog.schemas';
import { PAGE_SIZE, offsetOf, pageCount, pageOf, pagePath } from './place-paging';
import { ProductCard } from './product-card';

type PlaceProductsProps = {
  /** Catalog categories of the place, one section each. */
  categoryIds: string[];
  /** Address of the place, for the links between pages. */
  path: string;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * The products of a place of the island, read from the site server: one section per category,
 * each with its own pages. Shown inside the glass panel of the place.
 */
export async function PlaceProducts({ categoryIds, path, searchParams }: PlaceProductsProps) {
  // Read at every request, never at build time.
  await connection();
  const params = await searchParams;
  const pages = categoryIds.map((categoryId) => pageOf(params, categoryId));

  // The names of the categories and every section are read at the same time.
  const [tree, ...lists] = await Promise.all([
    apiGet('/products/filters', categoryTreeSchema),
    ...categoryIds.map((categoryId, index) => {
      const query = new URLSearchParams({
        categoryId,
        limit: String(PAGE_SIZE),
        offset: String(offsetOf(pages[index])),
      });
      return apiGet(`/products?${query.toString()}`, productPageListSchema);
    }),
  ]);
  const categories = tree.success ? tree.data.categories : [];

  const sections = categoryIds.map((categoryId, index) => ({
    categoryId,
    // Without the category tree, the section still shows its products.
    name: categoryName(categories, categoryId) ?? 'Products',
    list: lists[index],
    page: pages[index],
  }));

  return (
    // A container: the grid takes as many columns as the panel has room for (2 on a phone, 3 in
    // a narrow panel, 4 in the wide panel of a house).
    <div className="@container flex flex-col gap-6 phone:gap-4">
      {/* Tabs to jump to a category, as in the listings of online stores; they stay at the top
          while the products scroll. Only when there is more than one category. */}
      {sections.length > 1 && (
        // A band across the whole panel (the negative margins undo the panel's padding), stuck
        // to its top edge, so the products scroll under it and never above it.
        <nav
          aria-label="Categories of this place"
          className="sticky -top-6 z-10 -mx-6 px-6 py-3 island-glass-flat phone:-top-2.25 phone:-mx-3.5 phone:px-3.5"
        >
          <ul className="no-scrollbar flex gap-2 overflow-x-auto">
            {sections.map(({ categoryId, name }) => (
              <li key={categoryId} className="shrink-0">
                <a
                  href={`#section-${categoryId}`}
                  className="flex h-island-target items-center rounded-full px-4 font-display text-island-label font-medium whitespace-nowrap island-soft-button"
                >
                  {name}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}

      {sections.map(({ categoryId, name, list, page }) => (
        <section
          key={categoryId}
          id={`section-${categoryId}`}
          aria-labelledby={`title-${categoryId}`}
          // Below the sticky tabs when a tab scrolls to it.
          className="scroll-mt-24"
        >
          <h2
            id={`title-${categoryId}`}
            className="mb-3 inline-flex rounded-full px-4 py-1.5 font-display text-island-ui font-semibold island-glass-flat"
          >
            {name}
          </h2>
          {list.success ? (
            <ProductSection
              categoryId={categoryId}
              name={name}
              products={list.data.items}
              total={list.data.total}
              page={page}
              path={path}
            />
          ) : (
            <div className="flex flex-wrap items-center gap-3 rounded-island-card px-4 py-3 island-glass">
              <StatusMessage tone="danger" surface="light">
                These products cannot be shown right now.
              </StatusMessage>
              <RetryButton className="rounded-island-control px-3 font-display text-island-ui font-medium island-soft-button" />
            </div>
          )}
        </section>
      ))}
    </div>
  );
}

type ProductSectionProps = {
  categoryId: string;
  name: string;
  products: CatalogProduct[];
  total: number;
  page: number;
  path: string;
};

// The products of one category, and the links to its other pages.
function ProductSection({ categoryId, name, products, total, page, path }: ProductSectionProps) {
  if (products.length === 0) {
    return (
      // On its own glass, like every text of the panel.
      <div className="rounded-island-card px-4 py-3 island-glass">
        <StatusMessage surface="light">
          {total === 0
            ? 'No products here for now.'
            : 'This page is empty. Go back to the first one.'}
        </StatusMessage>
      </div>
    );
  }
  const first = offsetOf(page) + 1;
  const last = offsetOf(page) + products.length;
  const pages = pageCount(total);

  return (
    <>
      <div className="grid grid-cols-2 gap-3 @sm:grid-cols-3 @3xl:grid-cols-4 @3xl:gap-4">
        {products.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>
      {pages > 1 && (
        <nav
          aria-label={`Pages of ${name}`}
          className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-island-card py-2 pr-2 pl-4 island-glass"
        >
          {/* Announced when the page changes. */}
          <p role="status" className="text-island-note text-island-ink-soft">
            Products {first} to {last} of {total}
          </p>
          <div className="flex gap-2">
            {page > 1 && (
              <PageLink href={pagePath(path, categoryId, page - 1)}>Previous products</PageLink>
            )}
            {page < pages && (
              <PageLink href={pagePath(path, categoryId, page + 1)}>Next products</PageLink>
            )}
          </div>
        </nav>
      )}
    </>
  );
}

function PageLink({ href, children }: { href: string; children: string }) {
  return (
    // scroll={false}: the island and the panel stay where they are; only the products change.
    // replace: the pages are not added to the history, so Back and "Leave" still go back to the
    // island in one step.
    <Link
      href={href}
      scroll={false}
      replace
      className="flex h-island-target items-center rounded-island-control px-3 font-display text-island-label font-medium island-soft-button"
    >
      {children}
    </Link>
  );
}

// The name of a category anywhere in the tree, or undefined.
function categoryName(nodes: CategoryNode[], id: string): string | undefined {
  for (const node of nodes) {
    if (node.id === id) return node.name;
    const below = categoryName(node.children, id);
    if (below) return below;
  }
  return undefined;
}
