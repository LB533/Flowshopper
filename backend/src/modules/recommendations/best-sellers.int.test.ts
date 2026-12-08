import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { resetDatabase, testPrisma as prisma } from '../../test/db.js';
import { createProduct, createVillager } from '../../test/fixtures.js';
import { bestSellerRanking, forgetBestSellerRanking } from './best-sellers.js';

async function sell(productId: string, quantity: number): Promise<void> {
  await prisma.order.create({
    data: {
      villagerId: 'V-1',
      status: 'CONFIRMED',
      totalCents: 100 * quantity,
      items: { create: [{ productId, quantity, unitPriceCents: 100 }] },
    },
  });
}

beforeEach(async () => {
  forgetBestSellerRanking();
  await resetDatabase();
  await createVillager('V-1');
  await createProduct({ id: 'P-BREAD', name: 'Bread', priceCents: 250, stock: 10 });
  await createProduct({ id: 'P-MILK', name: 'Milk', priceCents: 120, stock: 10 });
});
afterAll(() => prisma.$disconnect());

describe('bestSellerRanking', () => {
  it('keeps the ranking a minute, then ranks the orders again', async () => {
    await sell('P-BREAD', 5);
    const first = await bestSellerRanking(0);
    await sell('P-MILK', 9);

    expect(await bestSellerRanking(30_000)).toEqual(first); // within the minute: the same ranking
    expect(await bestSellerRanking(61_000)).toEqual(['P-MILK', 'P-BREAD']); // after it: again
  });
});
