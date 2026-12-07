import type { Prisma } from '../../generated/prisma/client.js';
import { NutriScore } from '../../generated/prisma/enums.js';
import { prisma } from '../../lib/db.js';
import { HttpError } from '../../lib/http-error.js';
import { MAX_RERANK_CANDIDATES, rerankSearch } from '../recommendations/search-rerank.service.js';
import type { ProductSearch } from './products.schemas.js';

/** Fields of a product shown in lists. */
const PRODUCT_FIELDS = {
  id: true,
  name: true,
  brand: true,
  categoryId: true,
  priceCents: true,
  quantity: true,
  unit: true,
  unitPriceCents: true,
  labels: true,
  allergens: true,
  allergenStatus: true,
  nutriScore: true,
  imageUrl: true,
  stock: { select: { quantity: true, alertThreshold: true } },
} satisfies Prisma.ProductSelect;

type ProductRow = Prisma.ProductGetPayload<{ select: typeof PRODUCT_FIELDS }>;

export type StockStatus =
  { status: 'IN_STOCK' } | { status: 'LOW'; remaining: number } | { status: 'OUT_OF_STOCK' };

/** What the store shows of a stock: the exact quantity only when few are left. */
export function stockStatusOf(
  stock: { quantity: number; alertThreshold: number } | null,
): StockStatus {
  if (!stock || stock.quantity <= 0) return { status: 'OUT_OF_STOCK' };
  if (stock.quantity <= stock.alertThreshold) return { status: 'LOW', remaining: stock.quantity };
  return { status: 'IN_STOCK' };
}

function toCatalogProduct({ stock, quantity, ...product }: ProductRow) {
  return { ...product, quantity: quantity.toNumber(), stock: stockStatusOf(stock) };
}

export type CatalogProduct = ReturnType<typeof toCatalogProduct>;

const ORDER_BY = {
  name: { name: 'asc' },
  '-name': { name: 'desc' },
  price: { priceCents: 'asc' },
  '-price': { priceCents: 'desc' },
  unitPrice: { unitPriceCents: 'asc' },
  '-unitPrice': { unitPriceCents: 'desc' },
} as const satisfies Record<
  NonNullable<ProductSearch['sort']>,
  Prisma.ProductOrderByWithRelationInput
>;

type SearchPage = { items: CatalogProduct[]; total: number };

function orderOf(sort: ProductSearch['sort']): Prisma.ProductOrderByWithRelationInput[] {
  // The id breaks ties, so that pages never overlap.
  return [ORDER_BY[sort ?? 'name'], { id: 'asc' }];
}

/**
 * Searches the active products; every filter is optional and they all combine. A search of a
 * logged-in villager, without a chosen sort, may come in the AI's order (CONTRACT.md § 3).
 */
export async function searchProducts(
  search: ProductSearch,
  villagerId: string | null = null,
): Promise<SearchPage> {
  const where = await searchWhere(search);
  const canRerank = villagerId && search.q && !search.sort && search.offset < MAX_RERANK_CANDIDATES;
  const reranked = canRerank ? await rerankedPage(where, search, villagerId) : null;
  if (reranked) return reranked;
  const [rows, total] = await prisma.$transaction([
    prisma.product.findMany({
      where,
      select: PRODUCT_FIELDS,
      orderBy: orderOf(search.sort),
      take: search.limit,
      skip: search.offset,
    }),
    prisma.product.count({ where }),
  ]);
  return { items: rows.map(toCatalogProduct), total };
}

async function searchWhere(search: ProductSearch): Promise<Prisma.ProductWhereInput> {
  return {
    active: true,
    AND: [
      ...wordsOf(search.q).map(matchWord),
      await categoryFilter(search.categoryId),
      search.labels?.length ? { labels: { hasEvery: search.labels } } : {},
      allergenFilter(search.withoutAllergens),
      search.nutriScore?.length ? { nutriScore: { in: search.nutriScore } } : {},
      search.inStock ? { stock: { quantity: { gt: 0 } } } : {},
    ],
  };
}

// The first results in the store's order, reordered by the AI; the page is cut from them. A page
// that goes past them is completed in the store's order. Null when the AI keeps the store's order.
async function rerankedPage(
  where: Prisma.ProductWhereInput,
  search: ProductSearch,
  villagerId: string,
): Promise<SearchPage | null> {
  const candidates = await prisma.product.findMany({
    where,
    select: { id: true },
    orderBy: orderOf(undefined),
    take: MAX_RERANK_CANDIDATES,
  });
  const order = await rerankSearch(
    villagerId,
    search.q ?? '',
    candidates.map((row) => row.id),
  );
  if (!order) return null;
  const end = search.offset + search.limit;
  const rest =
    candidates.length === MAX_RERANK_CANDIDATES && end > MAX_RERANK_CANDIDATES
      ? await prisma.product.findMany({
          where,
          select: { id: true },
          orderBy: orderOf(undefined),
          skip: MAX_RERANK_CANDIDATES,
          take: end - MAX_RERANK_CANDIDATES,
        })
      : [];
  const pageIds = [...order, ...rest.map((row) => row.id)].slice(search.offset, end);
  const [items, total] = await Promise.all([
    findCatalogProducts(pageIds, {}),
    prisma.product.count({ where }),
  ]);
  return { items, total };
}

const MAX_SEARCH_WORDS = 10;

function wordsOf(query: string | undefined): string[] {
  return (query ?? '').split(/\s+/).filter(Boolean).slice(0, MAX_SEARCH_WORDS);
}

/** A word of the search bar, found in the name, the brand or the category. */
function matchWord(word: string): Prisma.ProductWhereInput {
  const contains = { contains: word, mode: 'insensitive' } as const;
  return { OR: [{ name: contains }, { brand: contains }, { category: { name: contains } }] };
}

/** Products safe for these allergens: an UNKNOWN product never is (CONTRACT.md § 3). */
export function allergenFilter(allergens: string[] | undefined): Prisma.ProductWhereInput {
  if (!allergens?.length) return {};
  return { allergenStatus: 'KNOWN', NOT: { allergens: { hasSome: allergens } } };
}

/** What a suggestion may show: active, in stock, and safe for these allergens. */
export function showableWhere(allergens: string[]): Prisma.ProductWhereInput {
  return { active: true, stock: { quantity: { gt: 0 } }, ...allergenFilter(allergens) };
}

/** The products of these ids that match `where`, each once, in the order of the ids. */
export async function findCatalogProducts(
  ids: string[],
  where: Prisma.ProductWhereInput,
): Promise<CatalogProduct[]> {
  const rows = await prisma.product.findMany({
    where: { ...where, id: { in: ids } },
    select: PRODUCT_FIELDS,
  });
  const byId = new Map(rows.map((row) => [row.id, toCatalogProduct(row)]));
  return [...new Set(ids)].flatMap((id) => byId.get(id) ?? []);
}

async function categoryFilter(categoryId: string | undefined): Promise<Prisma.ProductWhereInput> {
  if (!categoryId) return {};
  const categories = await prisma.category.findMany({ select: { id: true, parentId: true } });
  return { categoryId: { in: withDescendants(categoryId, categories) } };
}

/** The category and all the categories below it. */
export function withDescendants(
  rootId: string,
  categories: { id: string; parentId: string | null }[],
): string[] {
  const ids = [rootId];
  for (let i = 0; i < ids.length; i += 1) {
    ids.push(...categories.filter((c) => c.parentId === ids[i]).map((c) => c.id));
  }
  return ids;
}

export type CategoryNode = { id: string; name: string; children: CategoryNode[] };

export type CatalogFilters = {
  labels: string[];
  allergens: string[];
  nutriScores: NutriScore[];
  categories: CategoryNode[];
};

/** The values the filters can take, as found in the catalog. */
export async function getCatalogFilters(): Promise<CatalogFilters> {
  // Prisma cannot list the distinct values of an array column: unnest does it in SQL.
  const [labels, allergens, categories] = await Promise.all([
    prisma.$queryRaw<{ value: string }[]>`
      SELECT DISTINCT unnest(labels) AS value FROM "Product" WHERE active ORDER BY value`,
    prisma.$queryRaw<{ value: string }[]>`
      SELECT DISTINCT unnest(allergens) AS value FROM "Product" WHERE active ORDER BY value`,
    prisma.category.findMany({
      select: { id: true, name: true, parentId: true },
      orderBy: { name: 'asc' },
    }),
  ]);
  return {
    labels: labels.map((row) => row.value),
    allergens: allergens.map((row) => row.value),
    nutriScores: Object.values(NutriScore),
    categories: toTree(categories, null),
  };
}

function toTree(
  categories: { id: string; name: string; parentId: string | null }[],
  parentId: string | null,
): CategoryNode[] {
  return categories
    .filter((c) => c.parentId === parentId)
    .map((c) => ({ id: c.id, name: c.name, children: toTree(categories, c.id) }));
}

/** Fields of a product shown on its page: the list fields, plus its details. */
const PRODUCT_PAGE_FIELDS = {
  ...PRODUCT_FIELDS,
  description: true,
  nutrition: true,
  category: { select: { id: true, name: true } },
} satisfies Prisma.ProductSelect;

export type CatalogProductPage = CatalogProduct & {
  description: string | null;
  nutrition: Prisma.JsonValue;
  category: { id: string; name: string };
};

/** One active product with everything its page shows; 404 if unknown or inactive. */
export async function getProduct(id: string): Promise<CatalogProductPage> {
  const product = await prisma.product.findFirst({
    where: { id, active: true },
    select: PRODUCT_PAGE_FIELDS,
  });
  if (!product) throw new HttpError(404, 'Product not found');
  const { stock, quantity, ...details } = product;
  return { ...details, quantity: quantity.toNumber(), stock: stockStatusOf(stock) };
}
