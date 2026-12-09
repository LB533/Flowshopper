import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { answer } from '../src/answers.ts';
import { recoAnswerSchema, type RecoRequest, type RecoType } from '../src/contract.ts';
import { loadData } from '../src/data.ts';
import { takeEvents } from '../src/events.ts';
import { MockState } from '../src/state.ts';

// test/data: 7 products and 4 villagers chosen for these cases (see the CSV files). The best
// sellers of the last 30 days are P-01 (5), P-06 (3), P-05 (2), P-02 (1), P-07 (1); P-03 was
// sold before, P-04 never and is out of stock. P-03 and P-07 have unknown allergens.
const data = loadData(fileURLToPath(new URL('./data', import.meta.url)));

function ask(type: RecoType, request: Partial<RecoRequest> = {}, state = new MockState()) {
  const result = answer(type, data, state, {
    villagerId: null,
    sessionId: 'session',
    preferences: { diets: [], allergens: [], favoriteCategoryIds: [] },
    limit: 10,
    excludeProductIds: [],
    ...request,
  });
  // Every answer follows the contract's shape and rules of uniqueness.
  recoAnswerSchema.parse(result);
  return result;
}

function ids(result: ReturnType<typeof ask>): string[] {
  return result.items.map((item) => item.productId);
}

describe('data', () => {
  it('reads the categories, the allergens and the stock like the site', () => {
    expect(data.products.size).toBe(7);
    expect(data.products.get('P-05')).toMatchObject({
      categoryId: 'beverages-juices-smoothies',
      parentCategoryId: 'beverages',
      allergens: ['sulphites'],
      allergenStatus: 'KNOWN',
    });
    // "Baby" / "Baby": the product belongs to the category itself.
    expect(data.products.get('P-07')).toMatchObject({
      categoryId: 'baby',
      parentCategoryId: null,
      allergenStatus: 'UNKNOWN',
    });
    expect(data.products.get('P-04')?.stock).toBe(0);
  });
});

describe('POPULAR', () => {
  it('gives the best sellers of the last 30 days, with their count', () => {
    const result = ask('POPULAR');

    expect(ids(result)).toEqual(['P-01', 'P-06', 'P-05', 'P-02', 'P-07']);
    expect(result.items[0]).toEqual({
      productId: 'P-01',
      score: 1,
      reasonCode: 'BEST_SELLER',
      reasonParams: { count: 5, days: 30 },
      reason: 'Bought 5 times on the island in the last 30 days',
    });
    expect(result.items[1].score).toBe(0.6);
  });

  it('never gives a declared allergen, nor a product whose allergens are unknown', () => {
    const result = ask('POPULAR', {
      preferences: { diets: [], allergens: ['gluten'], favoriteCategoryIds: [] },
    });

    // P-01 and P-02 have gluten; P-07's allergens are not known.
    expect(ids(result)).toEqual(['P-06', 'P-05']);
  });

  it('keeps to the limit and leaves the excluded products out', () => {
    expect(ids(ask('POPULAR', { limit: 2, excludeProductIds: ['P-06'] }))).toEqual([
      'P-01',
      'P-05',
    ]);
  });

  it('says why it is empty', () => {
    const everything = ['P-01', 'P-02', 'P-05', 'P-06', 'P-07'];
    expect(ask('POPULAR', { excludeProductIds: everything })).toMatchObject({
      items: [],
      emptyReason: 'no_eligible_product',
    });
  });
});

describe('COLD_START', () => {
  it('moves the favorite categories up, a parent category counting for its children', () => {
    const result = ask('COLD_START', {
      preferences: { diets: [], allergens: [], favoriteCategoryIds: ['beverages'] },
    });

    // The popularity plus 0.5 for a favorite category, divided by 1.5: P-06 (0.6 + 0.5) / 1.5,
    // before P-01 (1 / 1.5), before P-05 (0.4 + 0.5) / 1.5.
    expect(ids(result).slice(0, 3)).toEqual(['P-06', 'P-01', 'P-05']);
    expect(result.items[0]).toMatchObject({
      reasonCode: 'FAVORITE_CATEGORY',
      reasonParams: { count: 3, days: 30 },
      score: 0.733,
    });
    expect(result.items[1]).toMatchObject({ reasonCode: 'BEST_SELLER', score: 0.667 });
  });
});

describe('BUY_AGAIN and USUAL', () => {
  it('needs two orders for BUY_AGAIN, one for USUAL; an unknown villager has none', () => {
    expect(ask('BUY_AGAIN', { villagerId: 'V-B' }).emptyReason).toBe('insufficient_history');
    expect(ask('BUY_AGAIN', { villagerId: 'V-NOBODY' }).emptyReason).toBe('insufficient_history');
    expect(ask('BUY_AGAIN', { villagerId: null }).emptyReason).toBe('insufficient_history');
    expect(ids(ask('USUAL', { villagerId: 'V-B' }))).toEqual(['P-02', 'P-06']);
  });

  it('gives the reason from the villager own orders', () => {
    const result = ask('BUY_AGAIN', { villagerId: 'V-A' });

    expect(result.items).toEqual([
      {
        productId: 'P-01',
        score: 0.95,
        reasonCode: 'STREAK',
        reasonParams: { orders: 3 },
        reason: 'You bought it in your last 3 orders',
      },
      expect.objectContaining({
        productId: 'P-05',
        reasonCode: 'FREQUENT',
        reasonParams: { count: 2, orders: 3 },
      }),
      expect.objectContaining({
        productId: 'P-06',
        reasonCode: 'BOUGHT_BEFORE',
        reason: 'You have bought it once',
      }),
    ]);
  });
});

describe('SIMILAR and REPLACE', () => {
  it('gives the same shelf in stock, with the unit price gap and the Nutri-Scores', () => {
    const result = ask('SIMILAR', { productId: 'P-01' });

    // P-04 is out of stock; P-01 itself never comes back.
    expect(ids(result)).toEqual(['P-02', 'P-03']);
    expect(result.items[0]).toMatchObject({
      reasonCode: 'SAME_KIND',
      reasonParams: { priceChange: -50, nutriScore: 2, productNutriScore: 1 },
      reason: 'Same shelf, 50% cheaper, Nutri-Score B, not as good as this product',
    });
  });

  it('replaces an out-of-stock product, the cheapest first', () => {
    expect(ids(ask('REPLACE', { productId: 'P-04' }))).toEqual(['P-02', 'P-01', 'P-03']);
  });

  it('gives nothing for an unknown product', () => {
    expect(ask('SIMILAR', { productId: 'NOPE' }).emptyReason).toBe('no_eligible_product');
  });
});

describe('FOR_YOU', () => {
  it('gives what the villagers who buy the same also buy', () => {
    const result = ask('FOR_YOU', { villagerId: 'V-A' });

    // V-C bought P-01 like V-A, and P-07, which V-A never bought.
    expect(result.items).toEqual([
      {
        productId: 'P-07',
        score: 1,
        reasonCode: 'ALSO_BOUGHT',
        reasonParams: { villagers: 1 },
        reason: 'Villagers who buy Test White bread 500 g also buy this',
      },
    ]);
  });
});

describe('SEARCH_RERANK', () => {
  const productIds = ['P-02', 'P-06', 'P-05', 'P-04'];

  it('keeps the site order for a visitor, and leaves the forbidden products out', () => {
    // P-04 is out of stock.
    expect(ids(ask('SEARCH_RERANK', { query: 'x', productIds }))).toEqual(['P-02', 'P-06', 'P-05']);
  });

  it('moves the villager own products up, each candidate once', () => {
    const result = ask('SEARCH_RERANK', { villagerId: 'V-A', query: 'x', productIds });

    expect(ids(result)).toEqual(['P-05', 'P-06', 'P-02']);
    expect(result.items[0].reasonCode).toBe('FREQUENT');
    expect(result.items[2]).toEqual({ productId: 'P-02' });
  });
});

describe('events and erasure', () => {
  function event(type: string, payload: object, extra: object = {}) {
    return {
      id: crypto.randomUUID(),
      type,
      contractVersion: '1.0.0',
      occurredAt: '2026-12-08T10:00:00Z',
      sessionId: null,
      villagerId: null,
      simulated: true,
      payload,
      ...extra,
    };
  }

  it('takes the newest stock: an older event changes nothing', () => {
    const state = new MockState();
    takeEvents([event('stock_changed', { productId: 'P-01', quantity: 0 })], state);
    const older = event(
      'stock_changed',
      { productId: 'P-01', quantity: 9 },
      { occurredAt: '2026-12-08T11:00:00+02:00' },
    );
    takeEvents([older], state);

    expect(ids(ask('POPULAR', {}, state))).not.toContain('P-01');
  });

  it('never suggests a dismissed product again to that villager', () => {
    const state = new MockState();
    const dismissed = event(
      'reco_dismissed',
      { type: 'POPULAR', productId: 'P-01' },
      { villagerId: 'V-A', sessionId: 's' },
    );

    expect(takeEvents([dismissed], state).accepted).toEqual([dismissed.id]);
    expect(ids(ask('POPULAR', { villagerId: 'V-A' }, state))).not.toContain('P-01');
    expect(ids(ask('POPULAR', { villagerId: 'V-B' }, state))).toContain('P-01');
  });

  it('rejects the wrong events with their reason, and an erased villager', () => {
    const state = new MockState();
    state.erase('V-A');
    const wrong = [
      event('product_seen', {}),
      event('cart_item_added', { productId: 'P-01', quantity: 1 }),
      event('stock_changed', { productId: 'P-01', quantity: -1 }),
      event('cart_item_added', { productId: 'P-01', quantity: 1 }, { villagerId: 'V-A' }),
    ];

    expect(takeEvents(wrong, state).rejected.map((r) => r.reason)).toEqual([
      'unknown type "product_seen"',
      'villagerId is required for "cart_item_added"',
      'negative stock',
      'villager erased',
    ]);
    // After the erasure, the villager has no history any more.
    expect(ask('BUY_AGAIN', { villagerId: 'V-A' }, state).emptyReason).toBe('insufficient_history');
  });
});
