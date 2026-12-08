import { z } from 'zod';

// The search of the store (#108), kept in the URL so that a search can be shared, reloaded, and
// Back shows the previous one: `/search?q=jam&labels=vegan&withoutAllergens=milk&page=2`. The
// form sends a checked box as one more parameter of the same name (`labels=a&labels=b`); the site
// server wants one comma-separated value (`labels=a,b`): `apiQuery` turns the one into the other.

/** Products per page of results: 6 rows of 4 on desktop. */
export const PAGE_SIZE = 24;

/** Path of the results page. */
export const SEARCH_PATH = '/search';

// The same limits as the site server (backend products.schemas.ts): more is cut, never refused.
const MAX_QUERY_LENGTH = 100;
const MAX_LIST_VALUES = 20;
const MAX_PAGE = 1000;

/** The sorts the site server knows; none chosen keeps its order, which may be the AI's. */
export const SORTS = [
  { value: 'name', text: 'Name, A to Z' },
  { value: '-name', text: 'Name, Z to A' },
  { value: 'price', text: 'Price, lowest first' },
  { value: '-price', text: 'Price, highest first' },
  { value: 'unitPrice', text: 'Price per kg, litre or piece, lowest first' },
  { value: '-unitPrice', text: 'Price per kg, litre or piece, highest first' },
] as const;

export type SortValue = (typeof SORTS)[number]['value'];

export const NUTRI_SCORES = ['A', 'B', 'C', 'D', 'E'] as const;

export type NutriScore = (typeof NUTRI_SCORES)[number];

/** What the villager asked for. Lists are empty when nothing is chosen. */
export type SearchCriteria = {
  q: string;
  categoryId: string | null;
  labels: string[];
  withoutAllergens: string[];
  nutriScore: NutriScore[];
  inStock: boolean;
  sort: SortValue | null;
  page: number;
};

type RawParams = Record<string, string | string[] | undefined>;

// A parameter given once, several times, or comma-separated: one list, without empty values or
// repeats, cut to the site server's limit.
function listOf(value: string | string[] | undefined): string[] {
  const values = (Array.isArray(value) ? value : [value ?? ''])
    .flatMap((v) => v.split(','))
    .map((v) => v.trim())
    .filter(Boolean);
  return [...new Set(values)].slice(0, MAX_LIST_VALUES);
}

// The first value of a parameter given several times.
function firstOf(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? '';
}

const sortSchema = z.enum(SORTS.map((sort) => sort.value) as [SortValue, ...SortValue[]]);
const pageSchema = z.coerce.number().int().min(1).max(MAX_PAGE);

/**
 * The criteria of the URL. Anything unreadable is dropped (an unknown sort, a page "abc"), so a
 * hand-edited or old link still gives a search instead of an error.
 */
export function criteriaOf(params: RawParams): SearchCriteria {
  const sort = sortSchema.safeParse(firstOf(params.sort));
  const page = pageSchema.safeParse(firstOf(params.page));
  return {
    q: firstOf(params.q).slice(0, MAX_QUERY_LENGTH),
    categoryId: firstOf(params.categoryId) || null,
    labels: listOf(params.labels),
    withoutAllergens: listOf(params.withoutAllergens),
    nutriScore: listOf(params.nutriScore).filter((score): score is NutriScore =>
      (NUTRI_SCORES as readonly string[]).includes(score),
    ),
    inStock: firstOf(params.inStock) === 'true',
    sort: sort.success ? sort.data : null,
    page: page.success ? page.data : 1,
  };
}

/** Whether the villager asked for anything: without words or filters, there is nothing to show. */
export function hasCriteria(criteria: SearchCriteria): boolean {
  return filterCount(criteria) > 0 || criteria.q !== '';
}

/** How many filters are chosen (the words and the sort are not filters). */
export function filterCount(criteria: SearchCriteria): number {
  return (
    (criteria.categoryId ? 1 : 0) +
    criteria.labels.length +
    criteria.withoutAllergens.length +
    criteria.nutriScore.length +
    (criteria.inStock ? 1 : 0)
  );
}

/** The query of `GET /products` for these criteria, in the site server's format. */
export function apiQuery(criteria: SearchCriteria): string {
  const query = new URLSearchParams();
  if (criteria.q) query.set('q', criteria.q);
  if (criteria.categoryId) query.set('categoryId', criteria.categoryId);
  if (criteria.labels.length) query.set('labels', criteria.labels.join(','));
  if (criteria.withoutAllergens.length) {
    query.set('withoutAllergens', criteria.withoutAllergens.join(','));
  }
  if (criteria.nutriScore.length) query.set('nutriScore', criteria.nutriScore.join(','));
  if (criteria.inStock) query.set('inStock', 'true');
  if (criteria.sort) query.set('sort', criteria.sort);
  query.set('limit', String(PAGE_SIZE));
  query.set('offset', String((criteria.page - 1) * PAGE_SIZE));
  return query.toString();
}

/**
 * Address of the results for these criteria, as the form would write it (one parameter per
 * checked box), with only what is chosen. `page` 1 is left out.
 */
export function searchHref(criteria: SearchCriteria): string {
  const query = new URLSearchParams();
  if (criteria.q) query.set('q', criteria.q);
  if (criteria.categoryId) query.set('categoryId', criteria.categoryId);
  for (const label of criteria.labels) query.append('labels', label);
  for (const allergen of criteria.withoutAllergens) query.append('withoutAllergens', allergen);
  for (const score of criteria.nutriScore) query.append('nutriScore', score);
  if (criteria.inStock) query.set('inStock', 'true');
  if (criteria.sort) query.set('sort', criteria.sort);
  if (criteria.page > 1) query.set('page', String(criteria.page));
  const text = query.toString();
  return text ? `${SEARCH_PATH}?${text}` : SEARCH_PATH;
}

/** Number of pages for `total` products (at least one, even when empty). */
export function pageCount(total: number): number {
  return Math.max(1, Math.ceil(total / PAGE_SIZE));
}
