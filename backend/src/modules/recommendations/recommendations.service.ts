import { randomUUID } from 'node:crypto';
import type { RecoFeature } from '../../generated/prisma/enums.js';
import { prisma } from '../../lib/db.js';
import { HttpError } from '../../lib/http-error.js';
import { askReco, type RecoAnswer, type RecoRequest } from '../../lib/reco.js';
import { hasConsent } from '../consents/consents.service.js';
import { DEFAULT_SUGGESTION_LIMIT, getPreferences } from '../preferences/preferences.service.js';
import {
  findCatalogProducts,
  showableWhere,
  type CatalogProduct,
} from '../products/products.service.js';
import type { RecommendationQuery } from './recommendations.schemas.js';

/** The types the AI may answer only with the PERSONALIZATION consent (CONTRACT.md § 3). */
const PERSONAL_TYPES = new Set<RecoFeature>(['BUY_AGAIN', 'USUAL', 'FOR_YOU']);
const NO_PREFERENCES: RecoRequest['preferences'] = {
  diets: [],
  allergens: [],
  favoriteCategoryIds: [],
};

export type Recommendation = {
  product: CatalogProduct;
  reasonCode: string | null;
  reasonParams: Record<string, number> | null;
  reason: string | null;
};
/** fallback: true when the list comes from the store's best sellers, not from the AI. */
export type RecommendationList = { type: RecoFeature; fallback: boolean; items: Recommendation[] };

type Viewer = {
  villagerId: string | null; // sent to the AI only with the PERSONALIZATION consent
  allergens: string[]; // filtered by the store in any case, consent or not
  preferences: RecoRequest['preferences']; // sent to the AI: empty without consent
  limit: number;
  inCart: string[];
};

// What one list asks for, once the viewer and the product are known.
type Wanted = {
  type: RecoFeature;
  productId?: string;
  categoryId?: string; // the product's, for the SIMILAR and REPLACE fallback
  limit: number;
  exclude: string[];
  allergens: string[];
};

/** A list of suggestions: the AI's when it answers, else the store's best sellers (CONTRACT.md § 3). */
export async function getRecommendations(
  query: RecommendationQuery,
  villagerId: string | null,
): Promise<RecommendationList> {
  const viewer = await viewerOf(villagerId);
  const wanted: Wanted = {
    type: query.type,
    productId: query.productId,
    categoryId: query.productId ? await categoryOf(query.productId) : undefined,
    limit: query.limit ?? viewer.limit,
    exclude: query.productId ? [...viewer.inCart, query.productId] : viewer.inCart,
    allergens: viewer.allergens,
  };
  const answer = await askAi(wanted, viewer);
  const items = answer ? await checkAiItems(answer, wanted) : [];
  if (items.length > 0) return { type: query.type, fallback: false, items };
  return { type: query.type, fallback: true, items: await bestSellers(wanted) };
}

async function viewerOf(villagerId: string | null): Promise<Viewer> {
  if (!villagerId) {
    return {
      villagerId: null,
      allergens: [],
      preferences: NO_PREFERENCES,
      limit: DEFAULT_SUGGESTION_LIMIT,
      inCart: [],
    };
  }
  const [consented, preferences, cartItems] = await Promise.all([
    hasConsent(villagerId, 'PERSONALIZATION'),
    getPreferences(villagerId),
    prisma.cartItem.findMany({ where: { cart: { villagerId } }, select: { productId: true } }),
  ]);
  const { diets, allergens, favoriteCategoryIds, suggestionLimit } = preferences;
  return {
    villagerId: consented ? villagerId : null,
    allergens,
    preferences: consented ? { diets, allergens, favoriteCategoryIds } : NO_PREFERENCES,
    limit: suggestionLimit,
    inCart: cartItems.map((item) => item.productId),
  };
}

async function categoryOf(productId: string): Promise<string> {
  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: { categoryId: true },
  });
  if (!product) throw new HttpError(404, 'Product not found');
  return product.categoryId;
}

// A personal type without consent is never asked: its answer would use the villager's data.
async function askAi(wanted: Wanted, viewer: Viewer): Promise<RecoAnswer | null> {
  if (PERSONAL_TYPES.has(wanted.type) && !viewer.villagerId) return null;
  return askReco(wanted.type, {
    villagerId: viewer.villagerId,
    // The contract asks for one; a new one each time, so the lists are never tied to a visit.
    sessionId: randomUUID(),
    preferences: viewer.preferences,
    limit: wanted.limit,
    excludeProductIds: wanted.exclude,
    productId: wanted.productId,
  });
}

// The store checks every item again and drops the ones that fail (CONTRACT.md § 3).
async function checkAiItems(answer: RecoAnswer, wanted: Wanted): Promise<Recommendation[]> {
  const ids = answer.items
    .map((item) => item.productId)
    .filter((id) => !wanted.exclude.includes(id));
  const products = await findCatalogProducts(ids, showableWhere(wanted.allergens));
  const reasons = new Map(answer.items.toReversed().map((item) => [item.productId, item]));
  return products.slice(0, wanted.limit).map((product) => {
    const item = reasons.get(product.id);
    return {
      product,
      reasonCode: item?.reasonCode ?? null,
      reasonParams: item?.reasonParams ?? null,
      reason: item?.reason ?? null,
    };
  });
}

// The fallback: the most sold products, filtered the same way, of the same subcategory for
// SIMILAR and REPLACE. It shows no reason: none would be personal (CONTRACT.md § 3).
async function bestSellers(wanted: Wanted): Promise<Recommendation[]> {
  const product = {
    ...showableWhere(wanted.allergens),
    id: { notIn: wanted.exclude },
    ...(wanted.categoryId ? { categoryId: wanted.categoryId } : {}),
  };
  const sold = await prisma.orderItem.groupBy({
    by: ['productId'],
    where: { order: { status: 'CONFIRMED' }, product },
    _sum: { quantity: true },
    orderBy: [{ _sum: { quantity: 'desc' } }, { productId: 'asc' }],
    take: wanted.limit,
  });
  const products = await findCatalogProducts(
    sold.map((row) => row.productId),
    {},
  );
  return products.map((p) => ({ product: p, reasonCode: null, reasonParams: null, reason: null }));
}
