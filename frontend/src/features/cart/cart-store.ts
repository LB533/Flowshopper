import { useSyncExternalStore } from 'react';
import { z } from 'zod';
import { apiSend } from '@/lib/api/browser';
import type { ApiResult } from '@/lib/api/response';
import { cartFailureText, TOO_MANY_TEXT, type MergeNotice } from './cart-messages';
import {
  cartViewSchema,
  MAX_LINE_QUANTITY,
  usualCartSchema,
  type AddedFrom,
  type CartView,
  type UsualCart,
} from './cart.schemas';

// The cart of the page (#107), shared by every counter, "Add" button and the cart page: a tiny
// external store read by React with useSyncExternalStore, so they all change at once.
//
// - A logged-in villager's cart lives in the site server (CODING.md § 3). The layouts read it on
//   the server and hand it to `connectCart` (CartSync); every change is sent from the browser
//   and the answer, the whole new cart, replaces the one kept here.
// - A visitor's cart is kept in the browser (localStorage), as before #107. At login, it is
//   added to the villager's cart, then emptied (DECISIONS.md "Cart").

export const CART_STORAGE_KEY = 'store-cart';

// productId -> quantity. Anything else in localStorage is ignored.
const cartLinesSchema = z.record(z.string(), z.number().int().positive());
type CartLines = z.infer<typeof cartLinesSchema>;

/** unknown: the layout has not said yet who is there; local: a visitor; server: logged in. */
type Mode = 'unknown' | 'local' | 'server';

/** The result of a change, with the sentence to show when it failed. */
export type CartChange = { success: true } | { success: false; message: string };

let mode: Mode = 'unknown';
let localLines: CartLines = {};
let serverView: CartView | null = null;
let count = 0;
let mergeNotice: MergeNotice | null = null;
const listeners = new Set<() => void>();

// The changes of a logged-in cart run one after the other: each one computes its quantity from
// the cart the previous one gave back, so two quick clicks on "Add" give 2, not 1.
let queue: Promise<unknown> = Promise.resolve();

// Resolved when the layout has said who is there: a click on "Add" before that waits for it,
// so it never goes to the wrong cart.
let markReady: () => void = () => {};
let ready = new Promise<void>((resolve) => {
  markReady = resolve;
});

function readLocalLines(): CartLines {
  try {
    const parsed = cartLinesSchema.safeParse(
      JSON.parse(window.localStorage.getItem(CART_STORAGE_KEY) ?? '{}'),
    );
    return parsed.success ? parsed.data : {};
  } catch {
    // A missing, broken or blocked storage gives an empty cart.
    return {};
  }
}

function saveLocalLines(lines: CartLines): void {
  try {
    if (Object.keys(lines).length === 0) window.localStorage.removeItem(CART_STORAGE_KEY);
    else window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(lines));
  } catch {
    // Private mode or quota reached: the cart still works until the page is closed.
  }
}

// Counts the items of the cart shown now (quantities added up), then tells the components.
function update(): void {
  count =
    mode === 'server'
      ? (serverView?.items.reduce((total, line) => total + line.quantity, 0) ?? 0)
      : Object.values(localLines).reduce((total, quantity) => total + quantity, 0);
  listeners.forEach((listener) => listener());
}

// Another tab changed the visitor's cart: read it again.
function onStorage(event: StorageEvent): void {
  if (event.key !== CART_STORAGE_KEY || mode !== 'local') return;
  localLines = readLocalLines();
  update();
}

function subscribe(listener: () => void): () => void {
  if (listeners.size === 0) window.addEventListener('storage', onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener('storage', onStorage);
  };
}

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const previous = queue;
  const run = (async () => {
    await previous;
    return task();
  })();
  // The next change waits for this one, even if it fails: a failure never blocks the cart.
  queue = (async () => {
    try {
      await run;
    } catch {
      // Already handled by whoever called the change.
    }
  })();
  return run;
}

/**
 * Says who is there, from the cart the layout read on the server: the villager's cart, or null
 * for a visitor. Called again after a login, a logout or a refresh. Once logged in, a cart filled
 * before is added to the villager's cart.
 */
export function connectCart(view: CartView | null): void {
  if (view) {
    mode = 'server';
    serverView = view;
  } else {
    mode = 'local';
    serverView = null;
    localLines = readLocalLines();
  }
  markReady();
  update();
  if (view) void enqueue(mergeLocalCart);
}

// Adds the cart filled before logging in to the villager's cart, product by product, then forgets
// it. A product the server refuses is dropped and counted; one that could not be sent stays on
// the device for the next time.
async function mergeLocalCart(): Promise<void> {
  const lines = readLocalLines();
  const productIds = Object.keys(lines);
  if (productIds.length === 0 || mode !== 'server') return;

  const notice: MergeNotice = { added: 0, refused: 0, kept: 0 };
  const kept: CartLines = {};
  for (const productId of productIds) {
    const quantity = Math.min(quantityInCart(productId) + lines[productId], MAX_LINE_QUANTITY);
    const result = await putLine(productId, quantity);
    if (result.success) {
      notice.added += 1;
    } else if (result.code === 0 || result.code === 401) {
      kept[productId] = lines[productId];
      notice.kept += 1;
    } else {
      notice.refused += 1;
    }
  }
  saveLocalLines(kept);
  mergeNotice = notice;
  update();
}

function quantityInCart(productId: string): number {
  return serverView?.items.find((line) => line.productId === productId)?.quantity ?? 0;
}

// Sends a change of the logged-in cart; its answer, the new cart, replaces the one kept here.
async function sendChange(
  path: string,
  method: 'PUT' | 'DELETE',
  body?: unknown,
): Promise<ApiResult<CartView>> {
  const result = await apiSend(path, { method, body, dataSchema: cartViewSchema });
  if (result.success) {
    serverView = result.data;
    update();
  }
  return result;
}

function putLine(productId: string, quantity: number, addedFrom?: AddedFrom) {
  return sendChange(`/cart/items/${encodeURIComponent(productId)}`, 'PUT', {
    quantity,
    addedFrom,
  });
}

function toChange(result: ApiResult<unknown>): CartChange {
  return result.success ? { success: true } : { success: false, message: cartFailureText(result) };
}

/**
 * Adds one of this product to the cart. `addedFrom`: the recommendation list it was added from,
 * which the indicators measure.
 */
export async function addToCart(productId: string, addedFrom?: AddedFrom): Promise<CartChange> {
  await ready;
  if (mode === 'local') {
    const quantity = (localLines[productId] ?? 0) + 1;
    if (quantity > MAX_LINE_QUANTITY) return { success: false, message: TOO_MANY_TEXT };
    localLines = { ...localLines, [productId]: quantity };
    saveLocalLines(localLines);
    update();
    return { success: true };
  }
  return changeLineQuantity(productId, 1, addedFrom);
}

/**
 * Adds or takes away units of a product in the logged-in cart (the cart page's + and −). The
 * quantity is computed when the change runs, from the cart the last change gave back. Never
 * below 1: "Remove" takes the product out.
 */
export function changeLineQuantity(
  productId: string,
  delta: number,
  addedFrom?: AddedFrom,
): Promise<CartChange> {
  return enqueue(async () => {
    const quantity = quantityInCart(productId) + delta;
    if (quantity > MAX_LINE_QUANTITY) return { success: false, message: TOO_MANY_TEXT };
    if (quantity < 1) return { success: true };
    return toChange(await putLine(productId, quantity, addedFrom));
  });
}

/** Takes a product out of the logged-in cart. */
export function removeLine(productId: string): Promise<CartChange> {
  return enqueue(async () =>
    toChange(await sendChange(`/cart/items/${encodeURIComponent(productId)}`, 'DELETE')),
  );
}

/** Empties the logged-in cart. */
export function emptyCart(): Promise<CartChange> {
  return enqueue(async () => toChange(await sendChange('/cart', 'DELETE')));
}

/** "Redo my usual cart": only after the villager's click (CODING.md § 7). */
export function redoUsualCart(): Promise<ApiResult<UsualCart>> {
  return enqueue(async () => {
    const result = await apiSend('/cart/usual', { method: 'POST', dataSchema: usualCartSchema });
    if (result.success) {
      serverView = result.data.cart;
      update();
    }
    return result;
  });
}

/** Forgets what happened to the cart filled before logging in, once the villager has seen it. */
export function dismissMergeNotice(): void {
  mergeNotice = null;
  update();
}

/** Forgets everything (tests only). */
export function resetCartStoreForTests(): void {
  mode = 'unknown';
  localLines = {};
  serverView = null;
  count = 0;
  mergeNotice = null;
  queue = Promise.resolve();
  ready = new Promise<void>((resolve) => {
    markReady = resolve;
  });
}

/** The cart counter; 0 while the page is rendered on the server and hydrated. */
export function useCartCount(): number {
  return useSyncExternalStore(
    subscribe,
    () => count,
    () => 0,
  );
}

/** The logged-in cart as last known in the browser, or null (a visitor, or not known yet). */
export function useCartView(): CartView | null {
  return useSyncExternalStore(
    subscribe,
    () => serverView,
    () => null,
  );
}

/** What became of the cart filled before logging in, until the villager closes the message. */
export function useMergeNotice(): MergeNotice | null {
  return useSyncExternalStore(
    subscribe,
    () => mergeNotice,
    () => null,
  );
}
