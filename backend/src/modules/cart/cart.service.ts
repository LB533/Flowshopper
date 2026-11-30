import { prisma } from '../../lib/db.js';
import { HttpError } from '../../lib/http-error.js';
import { stockStatusOf, type StockStatus } from '../products/products.service.js';
import { MAX_CART_LINES, type CartItemInput } from './cart.schemas.js';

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
