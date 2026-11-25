// Pure parsing of the provided CSV rows. No database access here, so every rule is unit-tested.

export type CsvRow = Record<string, string>;

export const CATALOG_COLUMNS = [
  'id', 'name', 'brand', 'category', 'subcategory', 'description', 'size', 'unit',
  'price_bells', 'unit_price_bells', 'unit_price_basis', 'labels', 'allergens', 'stock',
  'energy_kcal', 'fat_g', 'saturated_fat_g', 'sugars_g', 'salt_g', 'protein_g', 'fiber_g',
  'nutriscore',
] as const;
export const ORDER_COLUMNS = ['order_id', 'user_id', 'order_date', 'product_id', 'quantity'] as const;
export const USER_COLUMNS = [
  'user_id', 'declared_diets', 'declared_allergens', 'favorite_categories',
] as const;

/** Throws when a CSV misses a column the seed relies on: better stop than guess. */
export function assertColumns(file: string, header: string[], required: readonly string[]): void {
  const missing = required.filter((column) => !header.includes(column));
  if (missing.length > 0) {
    throw new Error(`${file}: missing column(s) ${missing.join(', ')}`);
  }
}

/** Stable identifier built from a name: "Dairy & Eggs" -> "dairy-eggs". */
export function slugify(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export type CategoryRef = { id: string; name: string; parentId: string | null };

/**
 * The catalog has two text levels (category, subcategory) and no identifier. A product belongs to
 * its subcategory; when the subcategory has the same name as its category ("Baby" / "Baby"), the
 * product belongs to the category itself.
 */
export function categoryPath(category: string, subcategory: string): CategoryRef[] {
  const parent: CategoryRef = { id: slugify(category), name: category.trim(), parentId: null };
  if (!subcategory.trim() || slugify(subcategory) === parent.id) {
    return [parent];
  }
  return [
    parent,
    { id: `${parent.id}-${slugify(subcategory)}`, name: subcategory.trim(), parentId: parent.id },
  ];
}

const TOKEN = /^[a-z][a-z0-9_]*$/;

/** Splits a "a|b|c" field into normalized tokens (lowercase, trimmed, no duplicates). */
export function parseList(raw: string | undefined): string[] {
  if (!raw) return [];
  const tokens = raw.split('|').map((token) => token.trim().toLowerCase().replace(/\s+/g, '_'));
  return [...new Set(tokens.filter((token) => token.length > 0))];
}

export type AllergenInfo =
  | { status: 'KNOWN'; allergens: string[] }
  | { status: 'UNKNOWN'; allergens: []; reason: 'empty' | 'unreadable' };

/**
 * An empty, missing or unreadable allergen field is UNKNOWN, never an empty KNOWN list:
 * the catalog does not say "no allergen", it says nothing.
 */
export function parseAllergens(raw: string | undefined): AllergenInfo {
  const tokens = parseList(raw);
  if (tokens.length === 0) {
    return { status: 'UNKNOWN', allergens: [], reason: 'empty' };
  }
  if (!tokens.every((token) => TOKEN.test(token))) {
    return { status: 'UNKNOWN', allergens: [], reason: 'unreadable' };
  }
  return { status: 'KNOWN', allergens: tokens };
}

const NUTRI_SCORES = ['A', 'B', 'C', 'D', 'E'] as const;
export type NutriScoreValue = (typeof NUTRI_SCORES)[number];

export function parseNutriScore(raw: string | undefined): NutriScoreValue | null {
  const value = raw?.trim().toUpperCase();
  return NUTRI_SCORES.find((score) => score === value) ?? null;
}

const NUTRITION_FIELDS: Record<string, string> = {
  energy_kcal: 'energyKcal',
  fat_g: 'fatG',
  saturated_fat_g: 'saturatedFatG',
  sugars_g: 'sugarsG',
  salt_g: 'saltG',
  protein_g: 'proteinG',
  fiber_g: 'fiberG',
};

/** Nutrition values per 100 g/ml as given by the catalog; null when the catalog gives none. */
export function parseNutrition(row: CsvRow): Record<string, number> | null {
  const nutrition: Record<string, number> = {};
  for (const [column, key] of Object.entries(NUTRITION_FIELDS)) {
    const raw = row[column]?.trim();
    if (raw) {
      const value = Number(raw);
      if (Number.isFinite(value)) nutrition[key] = value;
    }
  }
  return Object.keys(nutrition).length > 0 ? nutrition : null;
}

export type UnitValue = 'KG' | 'L' | 'PIECE';

/** Selling quantity converted to the unit used for unit prices (500 g -> 0.5 KG). */
const UNITS: Record<string, { unit: UnitValue; factor: number }> = {
  g: { unit: 'KG', factor: 1 / 1000 },
  kg: { unit: 'KG', factor: 1 },
  ml: { unit: 'L', factor: 1 / 1000 },
  cl: { unit: 'L', factor: 1 / 100 },
  l: { unit: 'L', factor: 1 },
  piece: { unit: 'PIECE', factor: 1 },
};

/** Bells (possibly with decimals) to integer hundredths of a bell. */
export function toCents(raw: string | undefined): number | null {
  const value = Number(raw?.trim());
  if (!raw?.trim() || !Number.isFinite(value) || value < 0) return null;
  return Math.round(value * 100);
}

/** Tolerance between our unit price and the catalog's, which is rounded to 0.1 bell. */
const UNIT_PRICE_TOLERANCE_CENTS = 10;

export type ProductData = {
  id: string;
  name: string;
  description: string | null;
  brand: string | null;
  categoryId: string;
  priceCents: number;
  quantity: string;
  unit: UnitValue;
  unitPriceCents: number;
  labels: string[];
  allergens: string[];
  allergenStatus: 'KNOWN' | 'UNKNOWN';
  nutriScore: NutriScoreValue | null;
  nutrition: Record<string, number> | null;
  initialStock: number | null;
};

export type ParsedProduct =
  | { ok: true; product: ProductData; categories: CategoryRef[]; allergenIssue?: string }
  | { ok: false; id: string; reason: string };

export function parseCatalogRow(row: CsvRow): ParsedProduct {
  const id = row.id?.trim() ?? '';
  if (!id) return { ok: false, id: '(no id)', reason: 'missing id' };
  const name = row.name?.trim();
  if (!name) return { ok: false, id, reason: 'missing name' };
  if (!row.category?.trim()) return { ok: false, id, reason: 'missing category' };

  const priceCents = toCents(row.price_bells);
  if (priceCents === null) return { ok: false, id, reason: `unreadable price "${row.price_bells}"` };

  const unitInfo = UNITS[row.unit?.trim().toLowerCase() ?? ''];
  const size = Number(row.size?.trim());
  if (!unitInfo) return { ok: false, id, reason: `unknown unit "${row.unit}"` };
  if (!row.size?.trim() || !Number.isFinite(size) || size <= 0) {
    return { ok: false, id, reason: `unreadable size "${row.size}"` };
  }
  const quantity = size * unitInfo.factor;
  const unitPriceCents = Math.round(priceCents / quantity);

  // The catalog gives its own unit price: if it disagrees, the unit is not reliable.
  const catalogUnitPrice = toCents(row.unit_price_bells);
  if (catalogUnitPrice !== null && Math.abs(catalogUnitPrice - unitPriceCents) > UNIT_PRICE_TOLERANCE_CENTS) {
    return {
      ok: false,
      id,
      reason: `unit price ${unitPriceCents} differs from the catalog's ${catalogUnitPrice}`,
    };
  }

  const categories = categoryPath(row.category, row.subcategory ?? '');
  const allergens = parseAllergens(row.allergens);
  const stock = row.stock?.trim() ? Number(row.stock) : NaN;

  return {
    ok: true,
    categories,
    allergenIssue: allergens.status === 'UNKNOWN' ? allergens.reason : undefined,
    product: {
      id,
      name,
      description: row.description?.trim() || null,
      brand: row.brand?.trim() || null,
      categoryId: categories[categories.length - 1].id,
      priceCents,
      quantity: quantity.toFixed(3),
      unit: unitInfo.unit,
      unitPriceCents,
      labels: parseList(row.labels),
      allergens: allergens.allergens,
      allergenStatus: allergens.status,
      nutriScore: parseNutriScore(row.nutriscore),
      nutrition: parseNutrition(row),
      initialStock: Number.isInteger(stock) && stock >= 0 ? stock : null,
    },
  };
}
