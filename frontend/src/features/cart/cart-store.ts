import { useSyncExternalStore } from 'react';
import { z } from 'zod';

// Cart kept in the browser until the cart API exists (DECISIONS.md "Island home page"): a tiny
// external store, persisted in localStorage and read by React with useSyncExternalStore, so every
// counter (top bar, interiors) updates at once, even across tabs.

export const CART_STORAGE_KEY = 'store-cart';

// productId -> quantity. Anything else in localStorage is ignored.
const cartLinesSchema = z.record(z.string(), z.number().int().positive());
type CartLines = z.infer<typeof cartLinesSchema>;

let lines: CartLines = {};
let count = 0;
let isLoaded = false;
const listeners = new Set<() => void>();

/** Reads the saved cart; a missing, broken or blocked storage gives an empty cart. */
function load(): void {
  isLoaded = true;
  try {
    const parsed = cartLinesSchema.safeParse(
      JSON.parse(window.localStorage.getItem(CART_STORAGE_KEY) ?? '{}'),
    );
    lines = parsed.success ? parsed.data : {};
  } catch {
    lines = {};
  }
  count = Object.values(lines).reduce((total, quantity) => total + quantity, 0);
}

/** Saves the cart; a full or blocked storage keeps the cart for this page only. */
function save(): void {
  try {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(lines));
  } catch {
    // Private mode or quota reached: the cart still works until the page is closed.
  }
}

function notify(): void {
  listeners.forEach((listener) => listener());
}

// Another tab changed the cart: read it again.
function onStorage(event: StorageEvent): void {
  if (event.key !== CART_STORAGE_KEY) return;
  load();
  notify();
}

function subscribe(listener: () => void): () => void {
  if (listeners.size === 0) window.addEventListener('storage', onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener('storage', onStorage);
  };
}

/** Number of items in the cart (quantities added up). */
export function getCartCount(): number {
  if (!isLoaded) load();
  return count;
}

/** Adds one of this product to the cart. */
export function addToCart(productId: string): void {
  if (!isLoaded) load();
  lines = { ...lines, [productId]: (lines[productId] ?? 0) + 1 };
  count += 1;
  save();
  notify();
}

/** Forgets what was loaded (tests only). */
export function resetCartStoreForTests(): void {
  lines = {};
  count = 0;
  isLoaded = false;
}

/** The cart counter; 0 while the page is rendered on the server and hydrated. */
export function useCartCount(): number {
  return useSyncExternalStore(subscribe, getCartCount, () => 0);
}
