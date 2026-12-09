// The answer of each recommendation type (CONTRACT.md § 3), computed from the provided data with
// simple rules, the same every time. Not a model: the reasons and scores follow the meaning the
// contract gives them, so the site can show them as it will show the AI's.

import type { RecoAnswer, RecoItem, RecoRequest, RecoType } from './contract.ts';
import { POPULAR_DAYS, type MockData, type Order, type Product } from './data.ts';
import type { MockState } from './state.ts';

/** The version every type gives: a mock, not a trained model. */
export const MODEL_VERSION = 'mock-1';

/** BUY_AGAIN needs this many orders, USUAL and FOR_YOU one (§ 3, `insufficient_history`). */
const MIN_ORDERS: Partial<Record<RecoType, number>> = { BUY_AGAIN: 2, USUAL: 1, FOR_YOU: 1 };
/** The orders looked at for the reasons of BUY_AGAIN and USUAL. */
const LAST_ORDERS = 10;
const STREAK = 3;
/** A product name that says one of these is never quoted in a reason (§ 3, ALSO_BOUGHT). */
const SENSITIVE_WORDS =
  /vegan|vegetarian|gluten|milk|lactose|egg|nut|soy|fish|celery|mustard|sulphite|peanut|sesame|crustacean|mollusc|allerg|free/i;

type Context = { data: MockData; state: MockState; request: RecoRequest };

/** The answer data of one type, already following every rule of § 3. */
export function answer(
  type: RecoType,
  data: MockData,
  state: MockState,
  request: RecoRequest,
): RecoAnswer {
  const context = { data, state, request };
  const orders = ordersOf(context);
  const minOrders = MIN_ORDERS[type] ?? 0;
  if (orders.length < minOrders) return empty(type, 'insufficient_history');

  const candidates = CANDIDATES[type](context, orders);
  if (type === 'SEARCH_RERANK') {
    // Each candidate once, without a limit: the search keeps all its results (§ 3).
    const items = unique(candidates.filter((item) => isAllowed(context, item.productId)));
    return items.length > 0 ? full(type, items) : empty(type, 'no_eligible_product');
  }
  const items = unique(candidates.filter((item) => isAllowed(context, item.productId))).slice(
    0,
    request.limit,
  );
  return items.length > 0 ? full(type, items) : empty(type, 'no_eligible_product');
}

const CANDIDATES: Record<RecoType, (context: Context, orders: Order[]) => RecoItem[]> = {
  POPULAR: (context) =>
    popular(context).map(({ product, count, score }) => bestSeller(product, count, score)),

  COLD_START: (context) => {
    const favorites = new Set(context.request.preferences.favoriteCategoryIds);
    return popular(context)
      .map(({ product, count, score }) => {
        const isFavorite =
          favorites.has(product.categoryId) || favorites.has(product.parentCategoryId ?? '');
        const item = isFavorite
          ? {
              productId: product.id,
              reasonCode: 'FAVORITE_CATEGORY',
              reasonParams: { count, days: POPULAR_DAYS },
              reason: `Popular in a category you like: bought ${count} times in the last ${POPULAR_DAYS} days`,
            }
          : bestSeller(product, count, score);
        // § 3: the popularity plus 0.5 for a favorite category, divided by 1.5.
        return { ...item, score: round((score + (isFavorite ? 0.5 : 0)) / 1.5) };
      })
      .sort((a, b) => b.score - a.score);
  },

  BUY_AGAIN: (context, orders) => ownProducts(orders, { recentWeighs: false }),
  USUAL: (context, orders) => ownProducts(orders, { recentWeighs: true }),

  SIMILAR: (context) => sameShelf(context, 'SIMILAR'),
  REPLACE: (context) => sameShelf(context, 'REPLACE'),

  FOR_YOU: (context, orders) => {
    const bought = new Set(orders.flatMap((order) => [...order.productIds]));
    const anchor = mostBought(orders);
    const anchorBuyers = context.data.buyersOf.get(anchor) ?? new Set<string>();
    const anchorName = context.data.products.get(anchor)?.name ?? '';
    const ranked = [...context.data.products.values()]
      .filter((product) => !bought.has(product.id))
      .map((product) => ({
        product,
        villagers: overlap(anchorBuyers, context.data.buyersOf.get(product.id)),
      }))
      .filter(({ villagers }) => villagers > 0)
      .sort((a, b) => b.villagers - a.villagers || a.product.id.localeCompare(b.product.id));
    const top = ranked[0]?.villagers ?? 1;
    // § 3: a name that names a diet or an allergen is never quoted.
    const what = SENSITIVE_WORDS.test(anchorName) ? 'what you buy' : anchorName;
    return ranked.map(({ product, villagers }) => ({
      productId: product.id,
      score: round(villagers / top),
      reasonCode: 'ALSO_BOUGHT',
      reasonParams: { villagers },
      reason: `Villagers who buy ${what} also buy this`,
    }));
  },

  SEARCH_RERANK: (context, orders) => {
    const candidates = context.request.productIds ?? [];
    // Without a villager or a history, the site's order is kept, and nothing moves up (§ 3).
    if (orders.length === 0) return candidates.map((productId) => ({ productId }));
    const own = new Map(
      ownProducts(orders, { recentWeighs: true }).map((item) => [item.productId, item]),
    );
    const movedUp = candidates
      .filter((id) => own.has(id))
      .map((id) => {
        const item = own.get(id) as RecoItem;
        // § 3: (tier + score in the tier) / 3, the villager's products being the top tier (2).
        return { ...item, score: round((2 + (item.score ?? 0)) / 3) };
      })
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
    return [
      ...movedUp,
      ...candidates.filter((id) => !own.has(id)).map((productId) => ({ productId })),
    ];
  },
};

// The rules of § 3 every answer follows: known product, in stock, not excluded, not dismissed,
// and, when allergens are declared, without them and with known allergens.
function isAllowed({ data, state, request }: Context, productId: string): boolean {
  const product = data.products.get(productId);
  if (!product || state.stockOf(product) <= 0) return false;
  if (request.excludeProductIds.includes(productId)) return false;
  if (request.productId === productId) return false;
  if (request.villagerId && state.isDismissed(request.villagerId, productId)) return false;
  const declared = request.preferences.allergens;
  if (declared.length === 0) return true;
  return (
    product.allergenStatus === 'KNOWN' &&
    !product.allergens.some((a) => (declared as string[]).includes(a))
  );
}

// An unknown or erased villager is a villager without history (§ 3, § 5).
function ordersOf({ data, state, request }: Context): Order[] {
  const id = request.villagerId;
  if (!id || state.isErased(id)) return [];
  return data.ordersOf.get(id) ?? [];
}

function popular({ data }: Context): { product: Product; count: number; score: number }[] {
  const sold = [...data.recentSales.entries()]
    .map(([id, count]) => ({ product: data.products.get(id) as Product, count }))
    .sort((a, b) => b.count - a.count || a.product.id.localeCompare(b.product.id));
  const top = sold[0]?.count ?? 1;
  // § 3: the purchases of the product divided by those of the first product.
  return sold.map((entry) => ({ ...entry, score: round(entry.count / top) }));
}

function bestSeller(product: Product, count: number, score: number): RecoItem {
  return {
    productId: product.id,
    score,
    reasonCode: 'BEST_SELLER',
    reasonParams: { count, days: POPULAR_DAYS },
    reason: `Bought ${count} times on the island in the last ${POPULAR_DAYS} days`,
  };
}

// The villager's own products, with the reason codes of BUY_AGAIN and USUAL (§ 3).
function ownProducts(orders: Order[], { recentWeighs }: { recentWeighs: boolean }): RecoItem[] {
  const last = orders.slice(-LAST_ORDERS);
  const counts = new Map<
    string,
    { inLast: number; total: number; weight: number; streak: number }
  >();
  orders.forEach((order, index) => {
    // Recent orders weigh more for USUAL: the last one 1, the one before 0.9, and so on.
    const age = orders.length - 1 - index;
    for (const id of order.productIds) {
      const entry = counts.get(id) ?? { inLast: 0, total: 0, weight: 0, streak: 0 };
      entry.total += 1;
      entry.weight += recentWeighs ? 0.9 ** age : 1;
      if (age < LAST_ORDERS) entry.inLast += 1;
      counts.set(id, entry);
    }
  });
  for (const [id, entry] of counts) {
    let streak = 0;
    for (let i = orders.length - 1; i >= 0 && orders[i].productIds.has(id); i -= 1) streak += 1;
    entry.streak = streak;
  }
  const maxWeight = recentWeighs
    ? orders.reduce((sum, _, index) => sum + 0.9 ** (orders.length - 1 - index), 0)
    : orders.length;
  return [...counts.entries()]
    .map(([productId, entry]) => ({
      productId,
      // A share of the orders, kept under 1: a probability is never certain.
      score: round(Math.min(0.95, entry.weight / maxWeight)),
      ...ownReason(entry, last.length),
    }))
    .sort((a, b) => b.score - a.score || a.productId.localeCompare(b.productId));
}

function ownReason(
  entry: { inLast: number; total: number; streak: number },
  lastCount: number,
): Pick<RecoItem, 'reasonCode' | 'reasonParams' | 'reason'> {
  if (entry.streak >= STREAK) {
    return {
      reasonCode: 'STREAK',
      reasonParams: { orders: entry.streak },
      reason: `You bought it in your last ${entry.streak} orders`,
    };
  }
  if (entry.inLast >= 2) {
    return {
      reasonCode: 'FREQUENT',
      reasonParams: { count: entry.inLast, orders: lastCount },
      reason: `In ${entry.inLast} of your last ${lastCount} orders`,
    };
  }
  if (entry.streak === 1) return { reasonCode: 'LAST_ORDER', reason: 'In your last order' };
  return {
    reasonCode: 'BOUGHT_BEFORE',
    reasonParams: { count: entry.total },
    reason:
      entry.total === 1 ? 'You have bought it once' : `You have bought it ${entry.total} times`,
  };
}

// SIMILAR and REPLACE: the same shelf, from facts of the catalog only (§ 3, SAME_KIND). REPLACE
// puts the cheaper ones first, SIMILAR the best Nutri-Scores.
function sameShelf({ data, request }: Context, type: 'SIMILAR' | 'REPLACE'): RecoItem[] {
  const product = data.products.get(request.productId ?? '');
  if (!product) return [];
  const shelf = [...data.products.values()].filter(
    (other) => other.categoryId === product.categoryId && other.id !== product.id,
  );
  const items = shelf.map((other) => sameKind(product, other));
  const key = (item: RecoItem) =>
    type === 'REPLACE'
      ? (item.reasonParams?.priceChange ?? 0)
      : (item.reasonParams?.nutriScore ?? 6);
  return items
    .sort((a, b) => key(a) - key(b) || a.productId.localeCompare(b.productId))
    .map((item, index, all) => ({ ...item, score: round(1 - index / Math.max(all.length, 1)) }));
}

function sameKind(product: Product, other: Product): RecoItem {
  const params: Record<string, number> = {};
  const parts = ['Same shelf'];
  // The unit price gap, only for the same unit (§ 3).
  if (product.unitPrice && other.unitPrice && product.unitPriceBasis === other.unitPriceBasis) {
    const change = Math.round(((other.unitPrice - product.unitPrice) / product.unitPrice) * 100);
    params.priceChange = change;
    if (change < 0) parts.push(`${-change}% cheaper`);
    if (change > 0) parts.push(`${change}% more expensive`);
  }
  if (product.nutriScore && other.nutriScore) {
    params.nutriScore = other.nutriScore;
    params.productNutriScore = product.nutriScore;
    const letter = 'ABCDE'[other.nutriScore - 1];
    const compared =
      other.nutriScore === product.nutriScore
        ? 'like this product'
        : other.nutriScore < product.nutriScore
          ? 'better than this product'
          : 'not as good as this product';
    parts.push(`Nutri-Score ${letter}, ${compared}`);
  }
  return {
    productId: other.id,
    reasonCode: 'SAME_KIND',
    reasonParams: params,
    reason: parts.join(', '),
  };
}

function mostBought(orders: Order[]): string {
  const counts = new Map<string, number>();
  for (const order of orders)
    for (const id of order.productIds) counts.set(id, (counts.get(id) ?? 0) + 1);
  return (
    [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? ''
  );
}

function overlap(a: Set<string>, b: Set<string> | undefined): number {
  if (!b) return 0;
  let count = 0;
  for (const id of a) if (b.has(id)) count += 1;
  return count;
}

function unique(items: RecoItem[]): RecoItem[] {
  const seen = new Set<string>();
  return items.filter((item) => !seen.has(item.productId) && seen.add(item.productId));
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function full(type: RecoType, items: RecoItem[]): RecoAnswer {
  return { type, modelVersion: MODEL_VERSION, items, emptyReason: null };
}

function empty(type: RecoType, emptyReason: NonNullable<RecoAnswer['emptyReason']>): RecoAnswer {
  return { type, modelVersion: MODEL_VERSION, items: [], emptyReason };
}
