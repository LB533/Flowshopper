import { randomUUID } from 'node:crypto';
import type { Prisma } from '../../generated/prisma/client.js';
import type { RecoFeature } from '../../generated/prisma/enums.js';
import { prisma } from '../../lib/db.js';
import { HttpError } from '../../lib/http-error.js';
import { askReco } from '../../lib/reco.js';
import { hasConsent } from '../consents/consents.service.js';
import { getPreferences } from '../preferences/preferences.service.js';
import { cartChanged, recordVillagerEvents } from '../outbox/outbox.service.js';
import { allergenFilter, stockStatusOf, type StockStatus } from '../products/products.service.js';
import { MAX_CART_LINES, MAX_LINE_QUANTITY, type CartItemInput } from './cart.schemas.js';

/** Why a cart line cannot be ordered as it is. */
export type CartProblem = 'UNAVAILABLE' | 'NOT_ENOUGH_STOCK';

export type CartLine = {
  productId: string;
  name: string;
  imageUrl: string | null;
  priceCents: number;
  quantity: number;
  lineTotalCents: number;
  stock: StockStatus;
  problem: CartProblem | null;
};

export type CartView = {
  items: CartLine[];
  totalCents: number;
  canCheckout: boolean;
};

const CART_LINE_FIELDS = {
  quantity: true,
  product: {
    select: {
      id: true,
      name: true,
      imageUrl: true,
      priceCents: true,
      active: true,
      stock: { select: { quantity: true, alertThreshold: true } },
    },
  },
} as const;

/** The villager's cart at today's prices, with what prevents ordering it. */
export async function getCart(villagerId: string): Promise<CartView> {
  const rows = await prisma.cartItem.findMany({
    where: { cart: { villagerId } },
    select: CART_LINE_FIELDS,
    orderBy: { addedAt: 'asc' },
  });
  const items = rows.map(({ quantity, product }) => ({
    productId: product.id,
    name: product.name,
    imageUrl: product.imageUrl,
    priceCents: product.priceCents,
    quantity,
    lineTotalCents: product.priceCents * quantity,
    stock: stockStatusOf(product.stock),
    problem: problemOf(product, quantity),
  }));
  return {
    items,
    totalCents: items.reduce((sum, line) => sum + line.lineTotalCents, 0),
    canCheckout: items.length > 0 && items.every((line) => line.problem === null),
  };
}

function problemOf(
  product: { active: boolean; stock: { quantity: number } | null },
  quantity: number,
): CartProblem | null {
  if (!product.active) return 'UNAVAILABLE';
  if ((product.stock?.quantity ?? 0) < quantity) return 'NOT_ENOUGH_STOCK';
  return null;
}

/** Sets how many of a product the villager's cart holds, adding the product if needed. */
export async function setCartItem(
  villagerId: string,
  productId: string,
  input: CartItemInput,
): Promise<CartView> {
  await checkCanHold(productId, input.quantity);
  const cart = await prisma.cart.upsert({
    where: { villagerId },
    create: { villagerId },
    update: {},
    select: { id: true, items: { select: { productId: true, quantity: true } } },
  });
  const line = cart.items.find((item) => item.productId === productId);
  const isNewLine = !line;
  if (isNewLine && cart.items.length >= MAX_CART_LINES) {
    throw new HttpError(409, 'Your cart is full');
  }
  await prisma.$transaction(async (tx) => {
    await tx.cartItem.upsert({
      where: { cartId_productId: { cartId: cart.id, productId } },
      create: { cartId: cart.id, productId, quantity: input.quantity, addedFrom: input.addedFrom },
      // The feature that first led to the product is kept: the indicators measure it.
      update: { quantity: input.quantity },
    });
    const change = { productId, before: line?.quantity ?? 0, after: input.quantity };
    await recordVillagerEvents(tx, villagerId, cartChanged(change, input.addedFrom));
  });
  return getCart(villagerId);
}

async function checkCanHold(productId: string, quantity: number): Promise<void> {
  const product = await prisma.product.findFirst({
    where: { id: productId, active: true },
    select: { name: true, stock: { select: { quantity: true } } },
  });
  if (!product) throw new HttpError(404, 'Product not available');
  if ((product.stock?.quantity ?? 0) < quantity) {
    throw new HttpError(409, `Not enough stock for ${product.name}`);
  }
}

/** Takes a product out of the villager's cart; nothing happens if it was not there. */
export async function removeCartItem(villagerId: string, productId: string): Promise<CartView> {
  await deleteLines(villagerId, productId);
  return getCart(villagerId);
}

/** Empties the villager's cart. */
export async function clearCart(villagerId: string): Promise<CartView> {
  await deleteLines(villagerId);
  return getCart(villagerId);
}

// Takes one line, or all of them, out of the cart, with a cart_item_removed event for each.
async function deleteLines(villagerId: string, productId?: string): Promise<void> {
  const where = { cart: { villagerId }, ...(productId ? { productId } : {}) };
  await prisma.$transaction(async (tx) => {
    const lines = await tx.cartItem.findMany({
      where,
      select: { productId: true, quantity: true },
    });
    await tx.cartItem.deleteMany({ where });
    const events = lines.flatMap((line) =>
      cartChanged({ productId: line.productId, before: line.quantity, after: 0 }),
    );
    await recordVillagerEvents(tx, villagerId, events);
  });
}

/**
 * Takes the products of a paid order out of the villager's cart, inside the payment's
 * transaction. A product added since the checkout stays.
 */
export async function removeOrderedFromCart(
  tx: Prisma.TransactionClient,
  villagerId: string,
  productIds: string[],
): Promise<void> {
  await tx.cartItem.deleteMany({ where: { cart: { villagerId }, productId: { in: productIds } } });
}

/** Why a product of the last order was not put back in the cart. */
export type UsualSkipReason = 'UNAVAILABLE' | 'OUT_OF_STOCK' | 'CART_FULL';

export type UsualCart = {
  cart: CartView;
  added: number;
  skipped: { productId: string; name: string; reason: UsualSkipReason }[];
};

type OrderedLine = {
  quantity: number;
  product: { id: string; name: string; active: boolean; stock: { quantity: number } | null };
};

/** Most products the AI's usual list puts back in the cart in one click. */
const USUAL_CART_SIZE = 20;

const ORDERED_PRODUCT = {
  id: true,
  name: true,
  active: true,
  stock: { select: { quantity: true } },
} satisfies Prisma.ProductSelect;

// The lines to put back, and the feature to record on them (null: not a recommendation).
type UsualLines = { lines: OrderedLine[]; from: RecoFeature | null };

/**
 * "Redo my usual cart": puts the villager's usual products back in their cart, as many as the
 * stock allows: the AI's USUAL list with the consent, else the last confirmed order. Lines
 * already in the cart are kept.
 */
export async function fillWithUsualCart(villagerId: string): Promise<UsualCart> {
  const usual = (await aiUsualLines(villagerId)) ?? (await lastOrderLines(villagerId));
  const cart = await prisma.cart.upsert({
    where: { villagerId },
    create: { villagerId },
    update: {},
    select: { id: true, items: { select: { productId: true } } },
  });
  const plan = planUsualLines(
    usual.lines,
    cart.items.map((item) => item.productId),
  );
  await prisma.$transaction(async (tx) => {
    await tx.cartItem.createMany({
      data: plan.toAdd.map((line) => ({ cartId: cart.id, ...line, addedFrom: usual.from })),
      skipDuplicates: true,
    });
    // From the AI's list: also reco_added_to_cart USUAL; from the last order: cart_item_added only.
    const events = plan.toAdd.flatMap((line) =>
      cartChanged({ productId: line.productId, before: 0, after: line.quantity }, usual.from),
    );
    await recordVillagerEvents(tx, villagerId, events);
  });
  return { cart: await getCart(villagerId), added: plan.toAdd.length, skipped: plan.skipped };
}

// The AI's usual list, without the products the villager is allergic to (the store checks again,
// CONTRACT.md § 3), each with the quantity of its last order. Null without consent or answer.
async function aiUsualLines(villagerId: string): Promise<UsualLines | null> {
  if (!(await hasConsent(villagerId, 'PERSONALIZATION'))) return null;
  const { diets, allergens, favoriteCategoryIds } = await getPreferences(villagerId);
  const answer = await askReco('USUAL', {
    villagerId,
    sessionId: randomUUID(),
    preferences: { diets, allergens, favoriteCategoryIds },
    limit: USUAL_CART_SIZE,
  });
  const ids = [...new Set(answer?.items.map((item) => item.productId))];
  if (ids.length === 0) return null;
  const [products, quantities] = await Promise.all([
    prisma.product.findMany({
      where: { id: { in: ids }, ...allergenFilter(allergens) },
      select: ORDERED_PRODUCT,
    }),
    lastQuantities(villagerId, ids),
  ]);
  const byId = new Map(products.map((product) => [product.id, product]));
  const lines = ids.flatMap((id) => {
    const product = byId.get(id);
    return product ? [{ product, quantity: quantities.get(id) ?? 1 }] : [];
  });
  return lines.length > 0 ? { lines, from: 'USUAL' } : null;
}

// The quantity of each product in the villager's most recent confirmed order that has it.
async function lastQuantities(villagerId: string, ids: string[]): Promise<Map<string, number>> {
  const rows = await prisma.orderItem.findMany({
    where: { productId: { in: ids }, order: { villagerId, status: 'CONFIRMED' } },
    orderBy: { order: { confirmedAt: 'desc' } },
    select: { productId: true, quantity: true },
  });
  const quantities = new Map<string, number>();
  for (const row of rows) {
    if (!quantities.has(row.productId)) quantities.set(row.productId, row.quantity);
  }
  return quantities;
}

// The fallback: the last confirmed order (site or history), as before #41.
async function lastOrderLines(villagerId: string): Promise<UsualLines> {
  const lastOrder = await prisma.order.findFirst({
    where: { villagerId, status: 'CONFIRMED' },
    orderBy: { confirmedAt: 'desc' },
    select: {
      items: {
        orderBy: { productId: 'asc' },
        select: { quantity: true, product: { select: ORDERED_PRODUCT } },
      },
    },
  });
  if (!lastOrder) throw new HttpError(404, 'No previous order to repeat');
  return { lines: lastOrder.items, from: null };
}

/** Which lines of the last order go back in the cart, and why the others do not. */
export function planUsualLines(
  ordered: OrderedLine[],
  inCart: string[],
): { toAdd: { productId: string; quantity: number }[]; skipped: UsualCart['skipped'] } {
  const toAdd: { productId: string; quantity: number }[] = [];
  const skipped: UsualCart['skipped'] = [];
  for (const { quantity, product } of ordered) {
    if (inCart.includes(product.id)) continue;
    const reason = skipReason(product, inCart.length + toAdd.length);
    if (reason) {
      skipped.push({ productId: product.id, name: product.name, reason });
      continue;
    }
    const stock = product.stock?.quantity ?? 0;
    toAdd.push({ productId: product.id, quantity: Math.min(quantity, stock, MAX_LINE_QUANTITY) });
  }
  return { toAdd, skipped };
}

function skipReason(product: OrderedLine['product'], cartLines: number): UsualSkipReason | null {
  if (!product.active) return 'UNAVAILABLE';
  if ((product.stock?.quantity ?? 0) <= 0) return 'OUT_OF_STOCK';
  if (cartLines >= MAX_CART_LINES) return 'CART_FULL';
  return null;
}
