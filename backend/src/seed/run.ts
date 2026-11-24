import { join } from 'node:path';
import { Prisma, type PrismaClient } from '../generated/prisma/client.js';
import { pseudonymFor } from '../lib/pseudonym.js';
import { readCsv } from './csv.js';
import {
  CATALOG_COLUMNS,
  ORDER_COLUMNS,
  USER_COLUMNS,
  parseCatalogRow,
  parseList,
  type CategoryRef,
  type ProductData,
} from './parse.js';

export const CSV_FILES = {
  catalog: 'flowshopper_catalog.csv',
  orders: 'flowshopper_orders.csv',
  users: 'flowshopper_users.csv',
} as const;

/** Fictional staff accounts, one per role. */
export const STAFF_ACCOUNTS = [
  { username: 'nook.admin', role: 'ADMIN' },
  { username: 'nook.store', role: 'STORE_MANAGER' },
  { username: 'nook.data', role: 'DATA_STEWARD' },
  { username: 'nook.analyst', role: 'PRODUCT_ANALYST' },
] as const;

export type SeedOptions = {
  dataDir: string;
  pseudonymSecret: string;
  /** Stock given to a product when the catalog has no stock value. */
  defaultStock: number;
};

export type SeedReport = {
  categories: number;
  products: number;
  unknownAllergenProducts: number;
  skippedProducts: { id: string; reason: string }[];
  newStocks: number;
  villagers: number;
  skippedErasedVillagers: number;
  preferences: number;
  unknownFavoriteCategories: string[];
  historyOrders: number;
  historyOrderItems: number;
  skippedOrderItems: number;
  staffUsers: number;
};

const BATCH = 5000;

function chunks<T>(items: T[], size = BATCH): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += size) result.push(items.slice(i, i + size));
  return result;
}

/**
 * Fills the site database from the provided CSV files. Idempotent: running it again creates no
 * duplicate and never overwrites live data (stock, preferences, orders). Only catalog fields are
 * refreshed. Nothing is inferred: no preference comes from the purchase history, and no consent
 * or event is created.
 */
export async function runSeed(prisma: PrismaClient, options: SeedOptions): Promise<SeedReport> {
  const report: SeedReport = {
    categories: 0,
    products: 0,
    unknownAllergenProducts: 0,
    skippedProducts: [],
    newStocks: 0,
    villagers: 0,
    skippedErasedVillagers: 0,
    preferences: 0,
    unknownFavoriteCategories: [],
    historyOrders: 0,
    historyOrderItems: 0,
    skippedOrderItems: 0,
    staffUsers: 0,
  };

  // ── Catalog
  const categories = new Map<string, CategoryRef>();
  const products: ProductData[] = [];
  for await (const row of readCsv(join(options.dataDir, CSV_FILES.catalog), CATALOG_COLUMNS)) {
    const parsed = parseCatalogRow(row);
    if (!parsed.ok) {
      report.skippedProducts.push({ id: parsed.id, reason: parsed.reason });
      continue;
    }
    for (const category of parsed.categories) categories.set(category.id, category);
    products.push(parsed.product);
  }

  // Parents first, so that children can reference them.
  const ordered = [...categories.values()].sort(
    (a, b) => Number(a.parentId !== null) - Number(b.parentId !== null),
  );
  for (const category of ordered) {
    await prisma.category.upsert({
      where: { id: category.id },
      create: category,
      update: { name: category.name, parentId: category.parentId },
    });
  }
  report.categories = categories.size;

  for (const batch of chunks(products, 200)) {
    await prisma.$transaction(
      batch.map(({ initialStock: _stock, ...product }) => {
        const data = { ...product, nutrition: product.nutrition ?? Prisma.DbNull };
        return prisma.product.upsert({ where: { id: product.id }, create: data, update: data });
      }),
    );
  }
  report.products = products.length;
  report.unknownAllergenProducts = products.filter((p) => p.allergenStatus === 'UNKNOWN').length;

  // ── Stock: only for products that have none yet, so a re-run never resets live stock.
  const withStock = new Set(
    (await prisma.stock.findMany({ select: { productId: true } })).map((s) => s.productId),
  );
  const newStocks = products
    .filter((p) => !withStock.has(p.id))
    .map((p) => ({ productId: p.id, quantity: p.initialStock ?? options.defaultStock }));
  await prisma.$transaction([
    prisma.stock.createMany({ data: newStocks, skipDuplicates: true }),
    prisma.stockMovement.createMany({
      data: newStocks.map((s) => ({ productId: s.productId, delta: s.quantity, reason: 'INITIAL_IMPORT' as const })),
    }),
  ]);
  report.newStocks = newStocks.length;

  // ── Purchase history (read once: villagers and orders)
  const productPrice = new Map(products.map((p) => [p.id, p.priceCents]));
  type HistoryOrder = {
    id: string;
    villagerId: string;
    date: Date;
    items: Map<string, number>;
  };
  const orders = new Map<string, HistoryOrder>();
  for await (const row of readCsv(join(options.dataDir, CSV_FILES.orders), ORDER_COLUMNS)) {
    const quantity = Number(row.quantity);
    if (!productPrice.has(row.product_id) || !Number.isInteger(quantity) || quantity <= 0) {
      report.skippedOrderItems += 1;
      continue;
    }
    let order = orders.get(row.order_id);
    if (!order) {
      order = {
        id: row.order_id,
        villagerId: row.user_id,
        date: new Date(`${row.order_date}T00:00:00.000Z`),
        items: new Map(),
      };
      orders.set(row.order_id, order);
    }
    order.items.set(row.product_id, (order.items.get(row.product_id) ?? 0) + quantity);
  }

  // ── Declared preferences
  type Declared = { diets: string[]; allergens: string[]; favorites: string[] };
  const declared = new Map<string, Declared>();
  for await (const row of readCsv(join(options.dataDir, CSV_FILES.users), USER_COLUMNS)) {
    declared.set(row.user_id, {
      diets: parseList(row.declared_diets),
      allergens: parseList(row.declared_allergens),
      favorites: (row.favorite_categories ?? '').split('|').map((name) => name.trim()).filter(Boolean),
    });
  }

  // ── Villagers: every id of the history and of the declared data, with its pseudonym.
  const erased = new Set(
    (await prisma.erasureRequest.findMany({ select: { villagerPseudonym: true } })).map(
      (e) => e.villagerPseudonym,
    ),
  );
  const ids = new Set([...[...orders.values()].map((o) => o.villagerId), ...declared.keys()]);
  const villagers: { id: string; pseudonym: string; origin: 'HISTORY' }[] = [];
  const seen = new Map<string, string>();
  for (const id of [...ids].sort()) {
    const pseudonym = pseudonymFor(id, options.pseudonymSecret);
    const other = seen.get(pseudonym);
    if (other) {
      throw new Error(`Pseudonym collision between ${other} and ${id}: increase PSEUDONYM_HEX_LENGTH`);
    }
    seen.set(pseudonym, id);
    if (erased.has(pseudonym)) {
      report.skippedErasedVillagers += 1;
      continue;
    }
    villagers.push({ id, pseudonym, origin: 'HISTORY' });
  }
  for (const batch of chunks(villagers)) {
    await prisma.villager.createMany({ data: batch, skipDuplicates: true });
  }
  // skipDuplicates also hides a pseudonym clash with another villager: check every id landed.
  const stored = await prisma.villager.count({ where: { id: { in: villagers.map((v) => v.id) } } });
  if (stored !== villagers.length) {
    throw new Error(`${villagers.length - stored} villager(s) could not be stored (pseudonym clash?)`);
  }
  report.villagers = villagers.length;
  const kept = new Set(villagers.map((v) => v.id));

  // Only what the villager declared; nothing is derived from the purchase history.
  const categoryByName = new Map(
    [...categories.values()].map((c) => [c.name.toLowerCase(), c.id] as const),
  );
  const unknownFavorites = new Set<string>();
  const preferences = [...declared.entries()]
    .filter(([id]) => kept.has(id))
    .map(([villagerId, d]) => {
      const favoriteCategoryIds = d.favorites.flatMap((name) => {
        const id = categoryByName.get(name.toLowerCase());
        if (!id) unknownFavorites.add(name);
        return id ? [id] : [];
      });
      return { villagerId, diets: d.diets, allergens: d.allergens, favoriteCategoryIds };
    })
    .filter((p) => p.diets.length + p.allergens.length + p.favoriteCategoryIds.length > 0);
  for (const batch of chunks(preferences)) {
    await prisma.villagerPreference.createMany({ data: batch, skipDuplicates: true });
  }
  report.preferences = preferences.length;
  report.unknownFavoriteCategories = [...unknownFavorites];

  // ── History orders: confirmed, without payment or stock movement. Prices are today's
  // catalog prices: the history does not give the price paid.
  const historyOrders = [...orders.values()];
  const alreadyImported = await prisma.order.count({ where: { source: 'HISTORY' } });
  if (alreadyImported < historyOrders.length) {
    const orderRows = historyOrders.map((o) => ({
      id: o.id,
      villagerId: kept.has(o.villagerId) ? o.villagerId : null,
      status: 'CONFIRMED' as const,
      source: 'HISTORY' as const,
      totalCents: [...o.items].reduce((sum, [pid, qty]) => sum + qty * productPrice.get(pid)!, 0),
      createdAt: o.date,
      confirmedAt: o.date,
    }));
    for (const batch of chunks(orderRows, 2000)) {
      await prisma.order.createMany({ data: batch, skipDuplicates: true });
    }
    const itemRows = historyOrders.flatMap((o) =>
      [...o.items].map(([productId, quantity]) => ({
        orderId: o.id,
        productId,
        quantity,
        unitPriceCents: productPrice.get(productId)!,
      })),
    );
    for (const batch of chunks(itemRows)) {
      await prisma.orderItem.createMany({ data: batch, skipDuplicates: true });
    }
  }
  report.historyOrders = historyOrders.length;
  report.historyOrderItems = historyOrders.reduce((sum, o) => sum + o.items.size, 0);

  // ── Staff
  await prisma.staffUser.createMany({ data: [...STAFF_ACCOUNTS], skipDuplicates: true });
  report.staffUsers = STAFF_ACCOUNTS.length;

  return report;
}

export function formatReport(report: SeedReport): string {
  const lines = [
    'Seed report',
    `  categories:            ${report.categories}`,
    `  products:              ${report.products} (allergens UNKNOWN: ${report.unknownAllergenProducts})`,
    `  products set aside:    ${report.skippedProducts.length}`,
    ...report.skippedProducts.map((p) => `    - ${p.id}: ${p.reason}`),
    `  new stock rows:        ${report.newStocks}`,
    `  villagers:             ${report.villagers} (skipped, erased: ${report.skippedErasedVillagers})`,
    `  declared preferences:  ${report.preferences}`,
    ...(report.unknownFavoriteCategories.length
      ? [`    unknown favorite categories: ${report.unknownFavoriteCategories.join(', ')}`]
      : []),
    `  history orders:        ${report.historyOrders} (${report.historyOrderItems} items, ${report.skippedOrderItems} lines skipped)`,
    `  staff accounts:        ${report.staffUsers}`,
  ];
  return lines.join('\n');
}
