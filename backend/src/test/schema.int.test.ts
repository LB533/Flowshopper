// Guarantees that come from the schema itself (keys and ON DELETE rules), checked on PostgreSQL.
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { getCurrentConsents, recordConsent } from '../modules/privacy/consent.service.js';
import { resetDatabase, testPrisma as prisma } from './db.js';

async function createCategoryAndProduct() {
  await prisma.category.create({ data: { id: 'food', name: 'Food' } });
  return prisma.product.create({
    data: {
      id: 'T-001',
      name: 'Test bread',
      categoryId: 'food',
      priceCents: 100,
      quantity: '1',
      unit: 'PIECE',
      unitPriceCents: 100,
      allergens: [],
      allergenStatus: 'UNKNOWN',
    },
  });
}

describe('WebhookEvent', () => {
  beforeEach(resetDatabase);
  afterAll(() => prisma.$disconnect());

  it('cannot store the same provider event twice', async () => {
    await prisma.webhookEvent.create({ data: { id: 'evt_123', type: 'checkout.session.completed' } });

    await expect(
      prisma.webhookEvent.create({ data: { id: 'evt_123', type: 'checkout.session.completed' } }),
    ).rejects.toMatchObject({ code: 'P2002' });
    expect(await prisma.webhookEvent.count()).toBe(1);
  });
});

describe('Villager erasure', () => {
  beforeEach(resetDatabase);

  it('erases declared data, consents, cart, sessions and events, and keeps orders unlinked', async () => {
    const product = await createCategoryAndProduct();
    const villager = await prisma.villager.create({
      data: {
        id: 'V-1',
        pseudonym: 'Villager-00000001',
        origin: 'SIGNUP',
        preference: { create: { allergens: ['milk'], diets: [], favoriteCategoryIds: [] } },
        consents: { create: { purpose: 'ANALYTICS', granted: true, textVersion: '1' } },
        cart: { create: { items: { create: { productId: product.id, quantity: 1 } } } },
        orders: {
          create: {
            status: 'CONFIRMED',
            totalCents: 100,
            items: { create: { productId: product.id, quantity: 1, unitPriceCents: 100 } },
          },
        },
      },
    });
    const session = await prisma.siteSession.create({ data: { villagerId: villager.id } });
    await prisma.analyticsEvent.create({ data: { sessionId: session.id, name: 'feature_used', feature: 'compare' } });
    await prisma.outboxEvent.create({
      data: { villagerId: villager.id, sessionId: session.id, type: 'product_viewed', contractVersion: '1.0.0', payload: {} },
    });

    await prisma.villager.delete({ where: { id: villager.id } });

    expect(await prisma.villagerPreference.count()).toBe(0);
    expect(await prisma.consent.count()).toBe(0);
    expect(await prisma.cart.count()).toBe(0);
    expect(await prisma.cartItem.count()).toBe(0);
    expect(await prisma.siteSession.count()).toBe(0);
    expect(await prisma.analyticsEvent.count()).toBe(0);
    expect(await prisma.outboxEvent.count()).toBe(0);
    const orders = await prisma.order.findMany({ include: { items: true } });
    expect(orders).toHaveLength(1);
    expect(orders[0].villagerId).toBeNull();
    expect(orders[0].items).toHaveLength(1);
  });
});

describe('Consent', () => {
  beforeEach(resetDatabase);

  it('reads the latest row of each purpose as the current choice', async () => {
    await prisma.villager.create({ data: { id: 'V-1', pseudonym: 'Villager-00000001', origin: 'SIGNUP' } });
    await prisma.consent.createMany({
      data: [
        { villagerId: 'V-1', purpose: 'ANALYTICS', granted: true, textVersion: '1', createdAt: new Date('2026-01-01') },
        { villagerId: 'V-1', purpose: 'ANALYTICS', granted: false, textVersion: '1', createdAt: new Date('2026-02-01') },
        { villagerId: 'V-1', purpose: 'PERSONALIZATION', granted: false, textVersion: '1', createdAt: new Date('2026-01-01') },
        { villagerId: 'V-1', purpose: 'PERSONALIZATION', granted: true, textVersion: '2', createdAt: new Date('2026-03-01') },
      ],
    });

    expect(await getCurrentConsents(prisma, 'V-1')).toEqual({ ANALYTICS: false, PERSONALIZATION: true });
  });

  it('counts a purpose never answered as not granted, and only appends', async () => {
    await prisma.villager.create({ data: { id: 'V-1', pseudonym: 'Villager-00000001', origin: 'SIGNUP' } });

    expect(await getCurrentConsents(prisma, 'V-1')).toEqual({ ANALYTICS: false, PERSONALIZATION: false });

    await recordConsent(prisma, 'V-1', 'ANALYTICS', true, '1');
    await recordConsent(prisma, 'V-1', 'ANALYTICS', false, '1');

    expect(await prisma.consent.count()).toBe(2);
    expect((await getCurrentConsents(prisma, 'V-1')).ANALYTICS).toBe(false);
  });
});
