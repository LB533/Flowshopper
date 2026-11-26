import { join } from 'node:path';
import { Prisma, type PrismaClient } from '../generated/prisma/client.js';
import { hashPassword } from '../lib/password.js';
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

/** Domain of the demo accounts' emails: reserved for tests, it never delivers mail. */
export const DEMO_EMAIL_DOMAIN = 'nook.test';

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
  /** Password of every demo account. Without it, no account is created. */
  demoPassword?: string;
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
  /** Demo accounts created (villagers and staff); null when SEED_DEMO_PASSWORD is not set. */
  accounts: number | null;
};

const BATCH = 5000;

function chunks<T>(items: T[], size = BATCH): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += size) result.push(items.slice(i, i + size));
  return result;
}

/** What every step of the seed needs. Each step adds its own numbers to the report. */
type SeedContext = { prisma: PrismaClient; options: SeedOptions; report: SeedReport };

type Catalog = { categories: Map<string, CategoryRef>; products: ProductData[] };

type HistoryOrder = { id: string; villagerId: string; date: Date; items: Map<string, number> };

type Declared = { diets: string[]; allergens: string[]; favorites: string[] };

function emptyReport(): SeedReport {
  return {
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
    accounts: null,
  };
}

/**
 * Fills the site database from the provided CSV files. Idempotent: running it again creates no
 * duplicate and never overwrites live data (stock, preferences, orders). Only catalog fields are
 * refreshed. Nothing is inferred: no preference comes from the purchase history, and no consent
 * or event is created.
 */
export async function runSeed(prisma: PrismaClient, options: SeedOptions): Promise<SeedReport> {
  const ctx: SeedContext = { prisma, options, report: emptyReport() };

  const catalog = await readCatalog(ctx);
  await saveCatalog(ctx, catalog);
  await createMissingStock(ctx, catalog.products);

  const prices = new Map(catalog.products.map((p) => [p.id, p.priceCents]));
  const orders = await readHistory(ctx, prices);
  const declared = await readDeclared(ctx);

  const villagerIds = new Set([
    ...[...orders.values()].map((o) => o.villagerId),
    ...declared.keys(),
  ]);
  const kept = await saveVillagers(ctx, villagerIds);
  await savePreferences(ctx, { declared, kept, categories: catalog.categories });
  await saveHistoryOrders(ctx, { orders: [...orders.values()], kept, prices });
  await saveStaff(ctx);
  await saveAccounts(ctx, kept);

  return ctx.report;
}

/** Reads the catalog; rows that cannot be a product are listed in the report. */
async function readCatalog({ options, report }: SeedContext): Promise<Catalog> {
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
  return { categories, products };
}

/** Creates or refreshes the categories and products (catalog fields only, never the stock). */
async function saveCatalog({ prisma, report }: SeedContext, catalog: Catalog): Promise<void> {
  // Parents first, so that children can reference them.
  const ordered = [...catalog.categories.values()].sort(
    (a, b) => Number(a.parentId !== null) - Number(b.parentId !== null),
  );
  for (const category of ordered) {
    await prisma.category.upsert({
      where: { id: category.id },
      create: category,
      update: { name: category.name, parentId: category.parentId },
    });
  }
  for (const batch of chunks(catalog.products, 200)) {
    await prisma.$transaction(
      batch.map(({ initialStock: _stock, ...product }) => {
        const data = { ...product, nutrition: product.nutrition ?? Prisma.DbNull };
        return prisma.product.upsert({ where: { id: product.id }, create: data, update: data });
      }),
    );
  }
  report.categories = catalog.categories.size;
  report.products = catalog.products.length;
  report.unknownAllergenProducts = catalog.products.filter(
    (p) => p.allergenStatus === 'UNKNOWN',
  ).length;
}

/** Stock only for products that have none yet, so a re-run never resets live stock. */
async function createMissingStock(ctx: SeedContext, products: ProductData[]): Promise<void> {
  const { prisma, options, report } = ctx;
  const existing = await prisma.stock.findMany({ select: { productId: true } });
  const withStock = new Set(existing.map((s) => s.productId));
  const newStocks = products
    .filter((p) => !withStock.has(p.id))
    .map((p) => ({ productId: p.id, quantity: p.initialStock ?? options.defaultStock }));
  const movements = newStocks.map((s) => ({
    productId: s.productId,
    delta: s.quantity,
    reason: 'INITIAL_IMPORT' as const,
  }));
  await prisma.$transaction([
    prisma.stock.createMany({ data: newStocks, skipDuplicates: true }),
    prisma.stockMovement.createMany({ data: movements }),
  ]);
  report.newStocks = newStocks.length;
}

/** Groups the purchase history by order; lines with an unknown product or quantity are skipped. */
async function readHistory(
  { options, report }: SeedContext,
  prices: Map<string, number>,
): Promise<Map<string, HistoryOrder>> {
  const orders = new Map<string, HistoryOrder>();
  for await (const row of readCsv(join(options.dataDir, CSV_FILES.orders), ORDER_COLUMNS)) {
    const quantity = Number(row.quantity);
    if (!prices.has(row.product_id) || !Number.isInteger(quantity) || quantity <= 0) {
      report.skippedOrderItems += 1;
      continue;
    }
    const order = orders.get(row.order_id) ?? {
      id: row.order_id,
      villagerId: row.user_id,
      date: new Date(`${row.order_date}T00:00:00.000Z`),
      items: new Map<string, number>(),
    };
    orders.set(row.order_id, order);
    order.items.set(row.product_id, (order.items.get(row.product_id) ?? 0) + quantity);
  }
  return orders;
}

/** Reads the preferences declared by the villagers. */
async function readDeclared({ options }: SeedContext): Promise<Map<string, Declared>> {
  const declared = new Map<string, Declared>();
  for await (const row of readCsv(join(options.dataDir, CSV_FILES.users), USER_COLUMNS)) {
    declared.set(row.user_id, {
      diets: parseList(row.declared_diets),
      allergens: parseList(row.declared_allergens),
      favorites: (row.favorite_categories ?? '')
        .split('|')
        .map((name) => name.trim())
        .filter(Boolean),
    });
  }
  return declared;
}

/** Gives each id its pseudonym; stops on a collision, and skips villagers who asked for erasure. */
async function pseudonymizeVillagers(
  { prisma, options, report }: SeedContext,
  ids: Set<string>,
): Promise<{ id: string; pseudonym: string; origin: 'HISTORY' }[]> {
  const requests = await prisma.erasureRequest.findMany({ select: { villagerPseudonym: true } });
  const erased = new Set(requests.map((e) => e.villagerPseudonym));
  const seen = new Map<string, string>();
  const villagers: { id: string; pseudonym: string; origin: 'HISTORY' }[] = [];
  for (const id of [...ids].sort()) {
    const pseudonym = pseudonymFor(id, options.pseudonymSecret);
    const other = seen.get(pseudonym);
    if (other) {
      throw new Error(
        `Pseudonym collision between ${other} and ${id}: increase PSEUDONYM_HEX_LENGTH`,
      );
    }
    seen.set(pseudonym, id);
    if (erased.has(pseudonym)) report.skippedErasedVillagers += 1;
    else villagers.push({ id, pseudonym, origin: 'HISTORY' });
  }
  return villagers;
}

/** Creates the villagers and returns the ids that were kept. */
async function saveVillagers(ctx: SeedContext, ids: Set<string>): Promise<Set<string>> {
  const { prisma, report } = ctx;
  const villagers = await pseudonymizeVillagers(ctx, ids);
  for (const batch of chunks(villagers)) {
    await prisma.villager.createMany({ data: batch, skipDuplicates: true });
  }
  // skipDuplicates also hides a pseudonym clash with another villager: check every id landed.
  const stored = await prisma.villager.count({ where: { id: { in: villagers.map((v) => v.id) } } });
  if (stored !== villagers.length) {
    throw new Error(
      `${villagers.length - stored} villager(s) could not be stored (pseudonym clash?)`,
    );
  }
  report.villagers = villagers.length;
  return new Set(villagers.map((v) => v.id));
}

/** Only what the villager declared; nothing is derived from the purchase history. */
async function savePreferences(
  { prisma, report }: SeedContext,
  input: {
    declared: Map<string, Declared>;
    kept: Set<string>;
    categories: Map<string, CategoryRef>;
  },
): Promise<void> {
  const categoryByName = new Map(
    [...input.categories.values()].map((c) => [c.name.toLowerCase(), c.id] as const),
  );
  const unknownFavorites = new Set<string>();
  const toCategoryIds = (names: string[]) =>
    names.flatMap((name) => {
      const id = categoryByName.get(name.toLowerCase());
      if (!id) unknownFavorites.add(name);
      return id ? [id] : [];
    });
  const preferences = [...input.declared.entries()]
    .filter(([id]) => input.kept.has(id))
    .map(([villagerId, d]) => ({
      villagerId,
      diets: d.diets,
      allergens: d.allergens,
      favoriteCategoryIds: toCategoryIds(d.favorites),
    }))
    .filter((p) => p.diets.length + p.allergens.length + p.favoriteCategoryIds.length > 0);
  for (const batch of chunks(preferences)) {
    await prisma.villagerPreference.createMany({ data: batch, skipDuplicates: true });
  }
  report.preferences = preferences.length;
  report.unknownFavoriteCategories = [...unknownFavorites];
}

/**
 * History orders: confirmed, without payment or stock movement. Prices are today's catalog
 * prices: the history does not give the price paid.
 */
async function saveHistoryOrders(
  { prisma, report }: SeedContext,
  input: { orders: HistoryOrder[]; kept: Set<string>; prices: Map<string, number> },
): Promise<void> {
  const { orders, kept, prices } = input;
  const alreadyImported = await prisma.order.count({ where: { source: 'HISTORY' } });
  if (alreadyImported < orders.length) {
    const orderRows = orders.map((o) => ({
      id: o.id,
      villagerId: kept.has(o.villagerId) ? o.villagerId : null,
      status: 'CONFIRMED' as const,
      source: 'HISTORY' as const,
      totalCents: [...o.items].reduce((sum, [pid, qty]) => sum + qty * prices.get(pid)!, 0),
      createdAt: o.date,
      confirmedAt: o.date,
    }));
    for (const batch of chunks(orderRows, 2000)) {
      await prisma.order.createMany({ data: batch, skipDuplicates: true });
    }
    const itemRows = orders.flatMap((o) =>
      [...o.items].map(([productId, quantity]) => ({
        orderId: o.id,
        productId,
        quantity,
        unitPriceCents: prices.get(productId)!,
      })),
    );
    for (const batch of chunks(itemRows)) {
      await prisma.orderItem.createMany({ data: batch, skipDuplicates: true });
    }
  }
  report.historyOrders = orders.length;
  report.historyOrderItems = orders.reduce((sum, o) => sum + o.items.size, 0);
}

async function saveStaff({ prisma, report }: SeedContext): Promise<void> {
  await prisma.staffUser.createMany({ data: [...STAFF_ACCOUNTS], skipDuplicates: true });
  report.staffUsers = STAFF_ACCOUNTS.length;
}

/** Fictional email of a demo account: `V-0001` gives `v-0001@nook.test`. */
export function demoEmail(name: string): string {
  return `${name.toLowerCase()}@${DEMO_EMAIL_DOMAIN}`;
}

/**
 * One account per villager kept and per staff member, all with the demo password. An account
 * that already exists is left as it is (its password is never reset).
 */
async function saveAccounts(
  { prisma, options, report }: SeedContext,
  villagerIds: Set<string>,
): Promise<void> {
  if (!options.demoPassword) return;
  // Hashed once for every demo account: hashing it 1,000 times would add several minutes.
  const passwordHash = await hashPassword(options.demoPassword);
  const villagers = [...villagerIds].map((id) => ({
    email: demoEmail(id),
    passwordHash,
    role: 'CUSTOMER' as const,
    villagerId: id,
  }));
  const staff = STAFF_ACCOUNTS.map((s) => ({
    email: demoEmail(s.username),
    passwordHash,
    role: s.role,
  }));
  for (const batch of chunks([...villagers, ...staff])) {
    await prisma.account.createMany({ data: batch, skipDuplicates: true });
  }
  report.accounts = villagers.length + staff.length;
}

/** The report printed by `npm run db:seed`. */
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
    `  login accounts:        ${report.accounts ?? 'none (SEED_DEMO_PASSWORD is not set)'}`,
  ];
  return lines.join('\n');
}
