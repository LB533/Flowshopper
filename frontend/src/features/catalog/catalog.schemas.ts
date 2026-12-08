import { z } from 'zod';

// Answers of the catalog routes of the site server (backend/src/modules/products). Every answer
// is checked against these schemas (`apiGet`), and the types of the store come from them.

export const stockSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('IN_STOCK') }),
  // The exact quantity is given only when few are left.
  z.object({ status: z.literal('LOW'), remaining: z.number().int() }),
  z.object({ status: z.literal('OUT_OF_STOCK') }),
]);

/** A product as lists show it (`GET /products`). */
export const productSchema = z.object({
  id: z.string(),
  name: z.string(),
  brand: z.string().nullable(),
  categoryId: z.string(),
  priceCents: z.number().int(),
  quantity: z.number(),
  unit: z.enum(['KG', 'L', 'PIECE']),
  unitPriceCents: z.number().int(),
  labels: z.array(z.string()),
  allergens: z.array(z.string()),
  // UNKNOWN: `allergens` is empty because nobody knows, never because there is none.
  allergenStatus: z.enum(['KNOWN', 'UNKNOWN']),
  nutriScore: z.enum(['A', 'B', 'C', 'D', 'E']).nullable(),
  imageUrl: z.string().nullable(),
  stock: stockSchema,
});

export type CatalogProduct = z.infer<typeof productSchema>;
export type StockStatus = CatalogProduct['stock'];

/** One page of products (`GET /products`) and how many match in all. */
export const productPageListSchema = z.object({
  items: z.array(productSchema),
  total: z.number().int(),
});

/** A product with everything its page shows (`GET /products/:id`). */
export const productDetailsSchema = productSchema.extend({
  description: z.string().nullable(),
  // Free JSON on the server side (numbers per 100 g or 100 ml from the catalog): read loosely, so
  // that a new kind of value never hides the whole product; the page shows the numbers only.
  nutrition: z.record(z.string(), z.unknown()).nullable(),
  category: z.object({ id: z.string(), name: z.string() }),
});

export type ProductDetails = z.infer<typeof productDetailsSchema>;

/** A category and the categories below it. */
export type CategoryNode = { id: string; name: string; children: CategoryNode[] };

const categoryNodeSchema: z.ZodType<CategoryNode> = z.lazy(() =>
  z.object({ id: z.string(), name: z.string(), children: z.array(categoryNodeSchema) }),
);

/** The category tree of `GET /products/filters`, for the places of the island. */
export const categoryTreeSchema = z.object({ categories: z.array(categoryNodeSchema) });

/** Every value the search filters can take (`GET /products/filters`), for the search page. */
export const catalogFiltersSchema = categoryTreeSchema.extend({
  labels: z.array(z.string()),
  allergens: z.array(z.string()),
  nutriScores: z.array(z.string()),
});

export type CatalogFilters = z.infer<typeof catalogFiltersSchema>;
