/// <reference types="node" />
// The journeys of the simulator (docs/SIMULATOR.md § Profiles). Each one uses the store's routes
// like the store does, sends the analytics of what it used, and checks every list it reads
// against the villager's allergens.
import { randomUUID } from 'node:crypto';
import { allergenViolations, type ShownProduct, type Violation } from './checks.js';
import type { Browser } from './client.js';
import { pick, type SimVillager } from './villagers.js';

export const PROFILES = ['resetti', 'gulliver', 'villager'] as const;
export type Profile = (typeof PROFILES)[number];

/** One simulated visit: who, in which browser, how fast, and where the violations go. */
export type Session = {
  browser: Browser;
  villager: SimVillager;
  random: () => number;
  pause: () => Promise<void>; // between two actions: 1 to 5 s at real speed, nothing when fast
  checkout: boolean;
  violations: Violation[];
};

type RecoList = { fallback: boolean; items: { product: ShownProduct }[] };
type ProductPage = { items: ShownProduct[] };
/** The smallest order the site server takes: 50 bells, in hundredths (checkout.service.ts). */
const MIN_ORDER_CENTS = 5_000;

type Cart = { items: { productId: string }[]; canCheckout: boolean; totalCents: number };
type Source = 'POPULAR' | 'FOR_YOU' | 'BUY_AGAIN' | 'USUAL';
type Shown = { product: ShownProduct; from: Source | null };

const SEARCHES = ['tea', 'milk', 'bread', 'apple', 'rice', 'cheese', 'juice', 'pasta', 'soap'];

/** Keeps the violations of a list the villager was shown; returns the list. */
function inspect(session: Session, list: string, products: ShownProduct[]): ShownProduct[] {
  const { email, preferences } = session.villager;
  for (const violation of allergenViolations(preferences.allergens, products)) {
    session.violations.push({ villager: email, list, ...violation });
  }
  return products;
}

/** One analytics event (feature_used); only with the ANALYTICS consent, like the store. */
async function used(session: Session, feature: string): Promise<void> {
  if (!session.villager.consents) return;
  const event = { id: randomUUID(), name: 'feature_used', feature };
  await session.browser.call('POST', '/analytics', { events: [event] });
}

async function recommendations(session: Session, path: string): Promise<ShownProduct[]> {
  const list = await session.browser.call<RecoList>('GET', `/recommendations/${path}`);
  await used(session, 'recommendation_list');
  await session.pause();
  const products = list.items.map((item) => item.product);
  return inspect(session, path.split('?')[0] ?? path, products);
}

/** A list of suggestions, each product with the type it came from (addedFrom). */
async function suggested(session: Session, path: string, from: Source): Promise<Shown[]> {
  const products = await recommendations(session, path);
  return products.map((product) => ({ product, from }));
}

/** A search, filtered by the declared allergens like the store's search bar does. */
async function search(session: Session, query: string): Promise<ShownProduct[]> {
  const { allergens } = session.villager.preferences;
  const filter = allergens.length > 0 ? `&withoutAllergens=${allergens.join(',')}` : '';
  const path = `/products?q=${encodeURIComponent(query)}${filter}`;
  const page = await session.browser.call<ProductPage>('GET', path);
  await used(session, 'product_search');
  await session.pause();
  return inspect(session, `search "${query}"`, page.items);
}

function productPage(session: Session, productId: string): Promise<ShownProduct> {
  return session.browser.call<ShownProduct>('GET', `/products/${encodeURIComponent(productId)}`);
}

async function addToCart(session: Session, shown: Shown, quantity: number): Promise<void> {
  const body = { quantity, ...(shown.from ? { addedFrom: shown.from } : {}) };
  await session.browser.call('PUT', `/cart/items/${encodeURIComponent(shown.product.id)}`, body);
  await used(session, 'cart_add');
  await session.pause();
}

/** The cart lines hold no allergens: the product pages say, for the check. */
async function inspectCart(session: Session, list: string, cart: Cart): Promise<void> {
  if (session.villager.preferences.allergens.length === 0) return;
  const products = await Promise.all(
    cart.items.map((line) => productPage(session, line.productId)),
  );
  inspect(session, list, products);
}

/** Starts the payment (Stripe test mode) only with --checkout: it calls Stripe on the Internet. */
async function maybePay(session: Session): Promise<void> {
  const cart = await session.browser.call<Cart>('GET', '/cart');
  // Under 50 bells the site server refuses the payment (Stripe's smallest charge, checkout.service).
  if (!session.checkout || !cart.canCheckout || cart.totalCents < MIN_ORDER_CENTS) return;
  await session.browser.call('POST', '/checkout');
  await used(session, 'checkout');
}

/** Resetti, in a hurry: the usual cart; without a previous order, two or three best sellers. */
async function resetti(session: Session): Promise<void> {
  const usual = await session.browser.request<Cart>('POST', '/cart/usual');
  if (usual.status === 404) {
    // No order yet: the store has no usual cart to give back (cart.service.ts).
    const popular = await suggested(session, 'popular', 'POPULAR');
    for (const choice of pick(session.random, popular, 2 + Math.floor(session.random() * 2))) {
      await addToCart(session, choice, 1);
    }
  } else {
    if (usual.status !== 200 || !usual.data) {
      throw new Error(`POST /cart/usual: status ${usual.status}`);
    }
    await used(session, 'redo_usual_cart');
    await inspectCart(session, 'usual cart', usual.data);
    await session.pause();
  }
  await maybePay(session);
}

/** Gulliver, the regular: picks 3 to 5 products from what he buys again, or the best sellers. */
async function gulliver(session: Session): Promise<void> {
  const regular = [
    ...(await suggested(session, 'buy-again', 'BUY_AGAIN')),
    ...(await suggested(session, 'usual', 'USUAL')),
  ];
  const choices = regular.length > 0 ? regular : await suggested(session, 'popular', 'POPULAR');
  for (const choice of pick(session.random, choices, 3 + Math.floor(session.random() * 3))) {
    await addToCart(session, choice, 1 + Math.floor(session.random() * 3));
  }
  await maybePay(session);
}

/** Villager, the explorer: searches, product pages and their similar products, the suggestions. */
async function explorer(session: Session): Promise<void> {
  const found: ShownProduct[] = [];
  for (const query of pick(session.random, SEARCHES, 2 + Math.floor(session.random() * 2))) {
    found.push(...(await search(session, query)));
  }
  for (const product of pick(session.random, found, 2)) {
    inspect(session, 'product page', [await productPage(session, product.id)]);
    const id = encodeURIComponent(product.id);
    await recommendations(session, `similar?productId=${id}`);
    await recommendations(session, `replace?productId=${id}`);
  }
  const shown = [
    ...(await suggested(session, 'popular', 'POPULAR')),
    ...(await suggested(session, 'for-you', 'FOR_YOU')),
  ];
  const [kept, dropped] = pick(session.random, shown, 2);
  if (kept) await addToCart(session, kept, 1);
  if (dropped) {
    await addToCart(session, dropped, 1);
    const path = `/cart/items/${encodeURIComponent(dropped.product.id)}`;
    await session.browser.call('DELETE', path);
  }
}

/** Runs one session of the profile. */
export function runProfile(profile: Profile, session: Session): Promise<void> {
  return { resetti, gulliver, villager: explorer }[profile](session);
}
