import type { Prisma } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/db.js';
import { HttpError } from '../../lib/http-error.js';
import { stockStatusOf, type StockStatus } from '../products/products.service.js';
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
    select: { id: true, items: { select: { productId: true } } },
  });
  const isNewLine = !cart.items.some((item) => item.productId === productId);
  if (isNewLine && cart.items.length >= MAX_CART_LINES) {
    throw new HttpError(409, 'Your cart is full');
  }
  await prisma.cartItem.upsert({
    where: { cartId_productId: { cartId: cart.id, productId } },
    create: { cartId: cart.id, productId, quantity: input.quantity, addedFrom: input.addedFrom },
    // The feature that first led to the product is kept: the indicators measure it.
    update: { quantity: input.quantity },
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
  await prisma.cartItem.deleteMany({ where: { productId, cart: { villagerId } } });
  return getCart(villagerId);
}

/** Empties the villager's cart. */
export async function clearCart(villagerId: string): Promise<CartView> {
  await prisma.cartItem.deleteMany({ where: { cart: { villagerId } } });
  return getCart(villagerId);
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

/**
 * "Redo my usual cart": puts the products of the villager's last confirmed order (site or
 * history) back in their cart, as many as the stock allows. Lines already in the cart are kept.
 */
export async function fillWithUsualCart(villagerId: string): Promise<UsualCart> {
  const lastOrder = await prisma.order.findFirst({
    where: { villagerId, status: 'CONFIRMED' },
    orderBy: { confirmedAt: 'desc' },
    select: {
      items: {
        orderBy: { productId: 'asc' },
        select: {
          quantity: true,
          product: {
            select: { id: true, name: true, active: true, stock: { select: { quantity: true } } },
          },
        },
      },
    },
  });
  if (!lastOrder) throw new HttpError(404, 'No previous order to repeat');
  const cart = await prisma.cart.upsert({
    where: { villagerId },
    create: { villagerId },
    update: {},
    select: { id: true, items: { select: { productId: true } } },
  });
  const plan = planUsualLines(
    lastOrder.items,
    cart.items.map((item) => item.productId),
  );
  // Not a recommendation (the AI's "usual" list comes with #41): addedFrom stays empty.
  await prisma.cartItem.createMany({
    data: plan.toAdd.map((line) => ({ cartId: cart.id, ...line })),
    skipDuplicates: true,
  });
  return { cart: await getCart(villagerId), added: plan.toAdd.length, skipped: plan.skipped };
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
