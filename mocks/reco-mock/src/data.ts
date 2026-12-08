// The data the mock answers from: the provided CSV files (Data/, not in Git), read once at start.
// The ids are the real ones of the catalog, and the categories get the same ids as the site's
// seed (backend/src/seed/parse.ts), so every answer names products the site knows.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export type Product = {
  id: string;
  name: string;
  /** The site's category id: the subcategory, or the category when they have the same name. */
  categoryId: string;
  /** The parent category id ("food" for "food-bakery"), or null for a top category. */
  parentCategoryId: string | null;
  /** Empty and `allergenStatus` UNKNOWN when the catalog says nothing: never "no allergen". */
  allergens: string[];
  allergenStatus: 'KNOWN' | 'UNKNOWN';
  unitPrice: number | null;
  unitPriceBasis: string;
  /** 1 = A … 5 = E, null when unknown. */
  nutriScore: number | null;
  stock: number;
};

/** One order of a villager, its products once each. */
export type Order = { date: string; productIds: Set<string> };

export type MockData = {
  products: Map<string, Product>;
  /** The orders of each villager, oldest first. */
  ordersOf: Map<string, Order[]>;
  /** Units bought of each product in the last `POPULAR_DAYS` days of the orders. */
  recentSales: Map<string, number>;
  /** The villagers who bought each product. */
  buyersOf: Map<string, Set<string>>;
};

/** The period of the best sellers, counted back from the last order of the file. */
export const POPULAR_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
/** The stock of a product whose stock field is empty: the site's seed puts one too. */
const DEFAULT_STOCK = 50;
const NUTRI_SCORES = ['A', 'B', 'C', 'D', 'E'];
const TOKEN = /^[a-z][a-z0-9_]*$/;

/** Reads the catalog and the orders of `dataDir`. Throws when the catalog is missing. */
export function loadData(dataDir: string): MockData {
  const products = new Map<string, Product>();
  for (const row of readCsv(join(dataDir, 'flowshopper_catalog.csv'))) {
    const product = toProduct(row);
    if (product) products.set(product.id, product);
  }

  const orders = new Map<string, { villagerId: string; date: string; productIds: Set<string> }>();
  const lines: { productId: string; quantity: number; date: string }[] = [];
  const buyersOf = new Map<string, Set<string>>();
  // The orders are optional: without them, nobody has a history and nothing is popular.
  const orderRows = readCsv(join(dataDir, 'flowshopper_orders.csv'), { optional: true });
  for (const row of orderRows) {
    const productId = row.product_id?.trim();
    const villagerId = row.user_id?.trim();
    if (!productId || !villagerId || !products.has(productId)) continue;
    const order = orders.get(row.order_id) ?? {
      villagerId,
      date: row.order_date,
      productIds: new Set(),
    };
    order.productIds.add(productId);
    orders.set(row.order_id, order);
    lines.push({ productId, quantity: Number(row.quantity) || 1, date: row.order_date });
    const buyers = buyersOf.get(productId) ?? new Set<string>();
    buyers.add(villagerId);
    buyersOf.set(productId, buyers);
  }

  const ordersOf = new Map<string, Order[]>();
  for (const order of orders.values()) {
    const list = ordersOf.get(order.villagerId) ?? [];
    list.push({ date: order.date, productIds: order.productIds });
    ordersOf.set(order.villagerId, list);
  }
  for (const list of ordersOf.values()) list.sort((a, b) => a.date.localeCompare(b.date));

  const lastDay = lines.reduce((last, line) => (line.date > last ? line.date : last), '');
  const since = lastDay ? Date.parse(lastDay) - POPULAR_DAYS * DAY_MS : 0;
  const recentSales = new Map<string, number>();
  for (const line of lines) {
    if (Date.parse(line.date) <= since) continue;
    recentSales.set(line.productId, (recentSales.get(line.productId) ?? 0) + line.quantity);
  }

  return { products, ordersOf, recentSales, buyersOf };
}

function toProduct(row: Record<string, string>): Product | null {
  const id = row.id?.trim();
  if (!id) return null;
  const parent = slugify(row.category ?? '');
  const sub = slugify(row.subcategory ?? '');
  const hasSub = sub !== '' && sub !== parent;
  // The same rule as the seed's parseAllergens: empty or unreadable is UNKNOWN.
  const tokens = [
    ...new Set(
      (row.allergens ?? '')
        .split('|')
        .map((token) => token.trim().toLowerCase().replace(/\s+/g, '_'))
        .filter(Boolean),
    ),
  ];
  const known = tokens.length > 0 && tokens.every((token) => TOKEN.test(token));
  const stock = row.stock?.trim() ? Number(row.stock) : DEFAULT_STOCK;
  const unitPrice = Number(row.unit_price_bells);
  const nutri = NUTRI_SCORES.indexOf((row.nutriscore ?? '').trim().toUpperCase());
  return {
    id,
    name: row.name?.trim() ?? id,
    categoryId: hasSub ? `${parent}-${sub}` : parent,
    parentCategoryId: hasSub ? parent : null,
    allergens: known ? tokens : [],
    allergenStatus: known ? 'KNOWN' : 'UNKNOWN',
    unitPrice: Number.isFinite(unitPrice) && unitPrice > 0 ? unitPrice : null,
    unitPriceBasis: row.unit_price_basis?.trim() ?? '',
    nutriScore: nutri === -1 ? null : nutri + 1,
    stock: Number.isInteger(stock) && stock >= 0 ? stock : DEFAULT_STOCK,
  };
}

/** The seed's slugify: "Dairy & Eggs" -> "dairy-eggs". */
export function slugify(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** The rows of a CSV file as objects keyed by the header. Handles quoted fields. */
export function readCsv(path: string, { optional = false } = {}): Record<string, string>[] {
  let text: string;
  try {
    text = readFileSync(path, 'utf8').replace(/^﻿/, '');
  } catch (error) {
    if (optional) return [];
    throw new Error(
      `CSV file not found: ${path}. Put the provided files in the folder set by DATA_DIR ` +
        '(README.md § Installation).',
      { cause: error },
    );
  }
  const [header = [], ...rows] = parseCsv(text);
  const columns = header.map((column) => column.trim());
  return rows
    .filter((cells) => cells.some((cell) => cell !== ''))
    .map((cells) => Object.fromEntries(columns.map((column, i) => [column, cells[i] ?? ''])));
}

// RFC 4180: commas and line breaks inside quotes, "" for a quote.
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"' && text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        cell += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += char;
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}
