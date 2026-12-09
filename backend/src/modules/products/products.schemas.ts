import { z } from 'zod';
import { NutriScore } from '../../generated/prisma/enums.js';

/** Longest search text, and most words or list values taken from it. */
const MAX_QUERY_LENGTH = 100;
const MAX_LIST_VALUES = 20;
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;

/** A comma-separated query parameter (`vegan,organic`), as a list of values. */
function commaList<T extends z.ZodType<string, string>>(value: T) {
  return z
    .string()
    .transform((text) =>
      text
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean),
    )
    .pipe(z.array(value).max(MAX_LIST_VALUES));
}

export const productSearchSchema = z.object({
  q: z.string().trim().max(MAX_QUERY_LENGTH).optional(),
  categoryId: z.string().min(1).optional(),
  labels: commaList(z.string().min(1)).optional(),
  withoutAllergens: commaList(z.string().min(1)).optional(),
  nutriScore: commaList(z.enum(NutriScore)).optional(),
  inStock: z.stringbool().optional(),
  // Without it: by name, or in the AI's order for a search of a consenting villager.
  sort: z.enum(['name', '-name', 'price', '-price', 'unitPrice', '-unitPrice']).optional(),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
  offset: z.coerce.number().int().min(0).default(0),
});

export type ProductSearch = z.infer<typeof productSearchSchema>;

export const productIdSchema = z.object({ id: z.string().min(1).max(64) });
