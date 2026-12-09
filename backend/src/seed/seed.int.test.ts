import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { verifyPassword } from '../lib/password.js';
import { pseudonymFor } from '../lib/pseudonym.js';
import { resetDatabase, testPrisma as prisma } from '../test/db.js';
import { demoEmail, runSeed, type SeedOptions } from './run.js';

const options: SeedOptions = {
  dataDir: join(import.meta.dirname, '__fixtures__'),
  pseudonymSecret: 'test-secret-for-pseudonyms-only',
  defaultStock: 7,
};

async function counts() {
  const [categories, products, stocks, movements, villagers, preferences, orders, items, staff] =
    await Promise.all([
      prisma.category.count(),
      prisma.product.count(),
      prisma.stock.count(),
      prisma.stockMovement.count(),
      prisma.villager.count(),
      prisma.villagerPreference.count(),
      prisma.order.count(),
      prisma.orderItem.count(),
      prisma.staffUser.count(),
    ]);
  return { categories, products, stocks, movements, villagers, preferences, orders, items, staff };
}

describe('runSeed', () => {
  beforeEach(resetDatabase);
  afterAll(() => prisma.$disconnect());

  it('imports an empty allergen field as UNKNOWN and keeps known lists', async () => {
    await runSeed(prisma, options);

    const apples = await prisma.product.findUniqueOrThrow({ where: { id: 'T-003' } });
    const brioche = await prisma.product.findUniqueOrThrow({ where: { id: 'T-002' } });

    expect(apples.allergenStatus).toBe('UNKNOWN');
    expect(apples.allergens).toEqual([]);
    expect(brioche.allergenStatus).toBe('KNOWN');
    expect(brioche.allergens).toEqual(['eggs', 'gluten', 'milk']);
  });

  it('gives products sold by weight and by the piece different units and coherent unit prices', async () => {
    await runSeed(prisma, options);

    const baguette = await prisma.product.findUniqueOrThrow({ where: { id: 'T-001' } });
    const brioche = await prisma.product.findUniqueOrThrow({ where: { id: 'T-002' } });

    expect(baguette.unit).toBe('PIECE');
    expect(baguette.unitPriceCents).toBe(baguette.priceCents);
    expect(brioche.unit).toBe('KG');
    expect(brioche.quantity.toString()).toBe('0.4');
    expect(brioche.unitPriceCents).toBe(Math.round(brioche.priceCents / 0.4));
  });

  it('sets aside products whose unit cannot be read, and their order lines', async () => {
    const report = await runSeed(prisma, options);

    expect(report.skippedProducts).toEqual([{ id: 'T-005', reason: 'unknown unit "box"' }]);
    expect(report.skippedOrderItems).toBe(1);
    expect(await prisma.product.findUnique({ where: { id: 'T-005' } })).toBeNull();
  });

  it('creates stock from the catalog, with the default when the catalog has none', async () => {
    await runSeed(prisma, options);

    expect((await prisma.stock.findUniqueOrThrow({ where: { productId: 'T-001' } })).quantity).toBe(
      59,
    );
    expect((await prisma.stock.findUniqueOrThrow({ where: { productId: 'T-002' } })).quantity).toBe(
      7,
    );
    expect(await prisma.stockMovement.count({ where: { reason: 'INITIAL_IMPORT' } })).toBe(5);
  });

  it('creates no duplicate and does not reset live data when run again', async () => {
    await runSeed(prisma, options);
    const first = await counts();
    await prisma.stock.update({ where: { productId: 'T-001' }, data: { quantity: 3 } });

    const report = await runSeed(prisma, options);

    expect(await counts()).toEqual(first);
    expect(report.newStocks).toBe(0);
    expect((await prisma.stock.findUniqueOrThrow({ where: { productId: 'T-001' } })).quantity).toBe(
      3,
    );
  });

  it('creates no consent, no event, no payment, and only declared preferences', async () => {
    await runSeed(prisma, options);

    expect(await prisma.consent.count()).toBe(0);
    expect(await prisma.outboxEvent.count()).toBe(0);
    expect(await prisma.analyticsEvent.count()).toBe(0);
    expect(await prisma.payment.count()).toBe(0);
    // TV-002 has a purchase history but declared nothing: no preference is derived from it.
    expect(
      await prisma.villagerPreference.findUnique({ where: { villagerId: 'TV-002' } }),
    ).toBeNull();
    expect(
      await prisma.villagerPreference.findUniqueOrThrow({ where: { villagerId: 'TV-001' } }),
    ).toMatchObject({
      diets: ['vegetarian'],
      allergens: ['gluten', 'milk'],
      favoriteCategoryIds: ['food-bakery'],
    });
  });

  it('reports favorite categories that are not in the catalog', async () => {
    const report = await runSeed(prisma, options);

    expect(report.unknownFavoriteCategories).toEqual(['Unknown aisle']);
    expect(
      (await prisma.villagerPreference.findUniqueOrThrow({ where: { villagerId: 'TV-003' } }))
        .favoriteCategoryIds,
    ).toEqual(['beverages-juices-smoothies']);
  });

  it('keeps the history identifiers and imports confirmed orders without payment', async () => {
    await runSeed(prisma, options);

    const villager = await prisma.villager.findUniqueOrThrow({ where: { id: 'TV-001' } });
    const order = await prisma.order.findUniqueOrThrow({
      where: { id: 'TO-001' },
      include: { items: true },
    });

    expect(villager).toMatchObject({
      origin: 'HISTORY',
      pseudonym: pseudonymFor('TV-001', options.pseudonymSecret),
    });
    expect(order).toMatchObject({ villagerId: 'TV-001', source: 'HISTORY', status: 'CONFIRMED' });
    expect(order.totalCents).toBe(2 * 17300 + 25000);
    expect(order.items).toHaveLength(2);
  });

  it('creates one staff account per role', async () => {
    await runSeed(prisma, options);

    const roles = (await prisma.staffUser.findMany()).map((s) => s.role).sort();
    expect(roles).toEqual(['ADMIN', 'DATA_STEWARD', 'PRODUCT_ANALYST', 'STORE_MANAGER']);
  });

  it('creates no login account without a demo password', async () => {
    const report = await runSeed(prisma, options);

    expect(report.accounts).toBeNull();
    expect(await prisma.account.count()).toBe(0);
  });

  it('gives each villager and staff member a demo account, once', async () => {
    const withPassword = { ...options, demoPassword: 'demo-password-for-tests' };
    await runSeed(prisma, withPassword);

    const report = await runSeed(prisma, withPassword);

    const villagers = await prisma.villager.count();
    expect(report.accounts).toBe(villagers + 4);
    expect(await prisma.account.count()).toBe(villagers + 4);
    const tv1 = await prisma.account.findUniqueOrThrow({ where: { email: demoEmail('TV-001') } });
    expect(tv1).toMatchObject({ role: 'CUSTOMER', villagerId: 'TV-001' });
    expect(await verifyPassword('demo-password-for-tests', tv1.passwordHash)).toBe(true);
    const admin = await prisma.account.findUniqueOrThrow({
      where: { email: 'nook.admin@nook.test' },
    });
    expect(admin).toMatchObject({ role: 'ADMIN', villagerId: null });
  });

  it('does not bring back a villager who erased their data', async () => {
    await runSeed(prisma, options);
    const pseudonym = pseudonymFor('TV-001', options.pseudonymSecret);
    await prisma.villager.delete({ where: { id: 'TV-001' } });
    await prisma.erasureRequest.create({ data: { villagerPseudonym: pseudonym } });

    const report = await runSeed(prisma, options);

    expect(report.skippedErasedVillagers).toBe(1);
    expect(await prisma.villager.findUnique({ where: { id: 'TV-001' } })).toBeNull();
    expect(
      (await prisma.order.findUniqueOrThrow({ where: { id: 'TO-001' } })).villagerId,
    ).toBeNull();
  });

  describe('with broken CSV files', () => {
    let dir: string;
    beforeEach(async () => {
      dir = await mkdtemp(join(tmpdir(), 'seed-'));
      await cp(options.dataDir, dir, { recursive: true });
    });
    afterAll(async () => {
      if (dir) await rm(dir, { recursive: true, force: true });
    });

    it('stops when a file is missing', async () => {
      await rm(join(dir, 'flowshopper_orders.csv'));

      await expect(runSeed(prisma, { ...options, dataDir: dir })).rejects.toThrow(
        /CSV file not found/,
      );
    });

    it('stops when a column is missing', async () => {
      const catalog = join(dir, 'flowshopper_catalog.csv');
      const content = await readFile(catalog, 'utf8');
      await writeFile(catalog, content.replace('allergens,', 'allergen_list,'));

      await expect(runSeed(prisma, { ...options, dataDir: dir })).rejects.toThrow(
        /missing column\(s\) allergens/,
      );
    });
  });
});
