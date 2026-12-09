import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { app } from '../../app.js';
import { env } from '../../config/env.js';
import { resetDatabase, testPrisma as prisma } from '../../test/db.js';
import { createVillager, loginAs } from '../../test/fixtures.js';

// POST /recommendations/reactions (#39): the store says which lists it showed, which products
// were clicked and which ones the villager is not interested in (CONTRACT.md § 4.4).

const REACTIONS = [
  {
    type: 'reco_shown',
    payload: { type: 'POPULAR', productIds: ['P-1', 'P-2'], fallback: false },
  },
  { type: 'reco_clicked', payload: { type: 'POPULAR', productId: 'P-1' } },
  { type: 'reco_dismissed', payload: { type: 'SIMILAR', productId: 'P-2' } },
];

// Writes from a browser must come from the store (check-origin, CSRF).
const ORIGIN = new URL(env.SITE_ORIGIN).origin;

// A POST of reactions from the store, logged in when a cookie is given.
function postReactions(body: object, withCookie?: string) {
  const req = request(app).post('/recommendations/reactions').set('Origin', ORIGIN);
  return (withCookie ? req.set('Cookie', withCookie) : req).send(body);
}

let cookie: string;

async function grantPersonalization(): Promise<void> {
  await prisma.consent.create({
    data: { villagerId: 'V-1', purpose: 'PERSONALIZATION', granted: true, textVersion: '1.0' },
  });
}

beforeEach(async () => {
  await resetDatabase();
  await createVillager('V-1');
  cookie = await loginAs({ email: 'v1@nook.test', villagerId: 'V-1' });
});
afterAll(() => prisma.$disconnect());

describe('POST /recommendations/reactions', () => {
  it('keeps the reactions of a villager who consented, for the AI', async () => {
    await grantPersonalization();

    const res = await postReactions({ reactions: REACTIONS }, cookie);

    expect(res.status).toBe(202);
    const events = await prisma.outboxEvent.findMany({ orderBy: { type: 'asc' } });
    expect(events).toMatchObject([
      {
        type: 'reco_clicked',
        villagerId: 'V-1',
        productId: 'P-1',
        recoFeature: 'POPULAR',
        payload: { type: 'POPULAR', productId: 'P-1' },
      },
      { type: 'reco_dismissed', productId: 'P-2', recoFeature: 'SIMILAR' },
      {
        type: 'reco_shown',
        productId: null,
        recoFeature: 'POPULAR',
        payload: { productIds: ['P-1', 'P-2'], fallback: false },
      },
    ]);
  });

  it('keeps the browsing of a villager who consented: product opened, search made', async () => {
    await grantPersonalization();

    const res = await postReactions(
      {
        reactions: [
          { type: 'product_viewed', payload: { productId: 'P-1', source: 'search' } },
          { type: 'search_performed', payload: { query: ' apple juice ', resultCount: 3 } },
        ],
      },
      cookie,
    );

    expect(res.status).toBe(202);
    const events = await prisma.outboxEvent.findMany({ orderBy: { type: 'asc' } });
    expect(events).toMatchObject([
      {
        type: 'product_viewed',
        villagerId: 'V-1',
        productId: 'P-1',
        recoFeature: null,
        payload: { productId: 'P-1', source: 'search' },
      },
      {
        type: 'search_performed',
        productId: null,
        payload: { query: 'apple juice', resultCount: 3 },
      },
    ]);
  });

  it('refuses a product opened from an unknown place, and an empty search', async () => {
    const res = await postReactions(
      {
        reactions: [
          { type: 'product_viewed', payload: { productId: 'P-1', source: 'email' } },
          { type: 'search_performed', payload: { query: '  ', resultCount: 0 } },
        ],
      },
      cookie,
    );

    expect(res.status).toBe(400);
  });

  it('drops them without the consent, and for a visitor, with the same answer', async () => {
    const villager = await postReactions({ reactions: REACTIONS }, cookie);
    const visitor = await postReactions({ reactions: REACTIONS });

    expect([villager.status, visitor.status]).toEqual([202, 202]);
    expect(await prisma.outboxEvent.count()).toBe(0);
  });

  it('refuses another event type, and an unknown list', async () => {
    const added = await postReactions({
      reactions: [
        {
          type: 'reco_added_to_cart',
          payload: { type: 'POPULAR', productId: 'P-1', quantity: 1 },
        },
      ],
    });
    const unknownList = await postReactions({
      reactions: [{ type: 'reco_clicked', payload: { type: 'BEST', productId: 'P-1' } }],
    });

    expect(added.status).toBe(400);
    expect(unknownList.status).toBe(400);
    expect((await postReactions({})).status).toBe(400);
  });
});
