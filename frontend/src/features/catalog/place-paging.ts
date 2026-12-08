import { z } from 'zod';

// Paging of the products of a place, kept in the URL so that Back, a reload and a shared link
// show the same products: `/place/<slug>?section=<categoryId>&page=<n>`. Only one section is
// paged at a time; the others show their first page.

/** Products per page of a section: 4 rows of 3 on desktop. */
export const PAGE_SIZE = 12;

const pagingSchema = z.object({
  section: z.string().min(1).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(1000).optional().catch(undefined),
});

/** The page of one section; anything invalid in the URL gives the first page. */
export function pageOf(
  searchParams: Record<string, string | string[] | undefined>,
  categoryId: string,
): number {
  const paging = pagingSchema.parse(searchParams);
  return paging.section === categoryId ? (paging.page ?? 1) : 1;
}

/** `offset` of a page for `GET /products`. */
export function offsetOf(page: number): number {
  return (page - 1) * PAGE_SIZE;
}

/** Number of pages for `total` products (at least one, even when empty). */
export function pageCount(total: number): number {
  return Math.max(1, Math.ceil(total / PAGE_SIZE));
}

/** Address of a page of one section of a place. */
export function pagePath(placePath: string, categoryId: string, page: number): string {
  if (page <= 1) return placePath;
  const query = new URLSearchParams({ section: categoryId, page: String(page) });
  return `${placePath}?${query.toString()}`;
}
