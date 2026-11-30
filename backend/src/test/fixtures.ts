// Rows created directly in the test database by the integration tests (*.int.test.ts).
import type { AllergenStatus, NutriScore } from '../generated/prisma/enums.js';
import { testPrisma as prisma } from './db.js';

export async function createVillager(id = 'V-1'): Promise<void> {
  await prisma.villager.create({ data: { id, pseudonym: `Villager-${id}`, origin: 'SIGNUP' } });
}

/**
 * Without `stock`, the product has no Stock row. Without `categoryId`, it goes to the "food"
 * category, created when missing; any other category must exist.
 */
type ProductFixture = {
  id: string;
  name: string;
  priceCents: number;
  stock?: number;
  categoryId?: string;
  brand?: string;
  labels?: string[];
  allergens?: string[];
  allergenStatus?: AllergenStatus;
  nutriScore?: NutriScore;
  active?: boolean;
};

export async function createProduct({
  id,
  name,
  priceCents,
  stock,
  categoryId,
  allergenStatus = 'UNKNOWN',
  ...optional
}: ProductFixture) {
  await prisma.product.create({
    data: {
      id,
      name,
      category: categoryId
        ? { connect: { id: categoryId } }
        : { connectOrCreate: { where: { id: 'food' }, create: { id: 'food', name: 'Food' } } },
      priceCents,
      quantity: '1',
      unit: 'PIECE',
      unitPriceCents: priceCents,
      allergens: [],
      allergenStatus,
      ...optional,
      ...(stock === undefined ? {} : { stock: { create: { quantity: stock } } }),
    },
  });
}

type PendingOrderFixture = {
  sessionId: string;
  lines: { productId: string; quantity: number; unitPriceCents: number }[];
  villagerId?: string;
};

/** A PENDING order with its lines and payment, as createCheckout leaves it. Returns its id. */
export async function createPendingOrder({
  sessionId,
  lines,
  villagerId = 'V-1',
}: PendingOrderFixture): Promise<string> {
  const totalCents = lines.reduce((sum, l) => sum + l.unitPriceCents * l.quantity, 0);
  const order = await prisma.order.create({
    data: {
      villagerId,
      totalCents,
      items: { create: lines },
      payment: { create: { checkoutSessionId: sessionId, amountCents: totalCents } },
    },
  });
  return order.id;
}
