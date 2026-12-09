import { useSyncExternalStore } from 'react';

// The products the villager is not interested in ("Not interested", #39). The AI never suggests
// them again (CONTRACT.md § 4.5); the browser hides them at once, in every list, and remembers
// them, since the store's own best sellers know nothing of it. Search results still show them.

export const DISMISSED_STORAGE_KEY = 'store-reco-dismissed';
/** The newest ones are kept: an old one may come back, which is harmless. */
const MAX_KEPT = 200;

const listeners = new Set<() => void>();
let cache: ReadonlySet<string> | null = null;
const NONE: ReadonlySet<string> = new Set();

function read(): ReadonlySet<string> {
  if (cache) return cache;
  try {
    const value: unknown = JSON.parse(localStorage.getItem(DISMISSED_STORAGE_KEY) ?? '[]');
    cache = new Set(Array.isArray(value) ? value.filter((id) => typeof id === 'string') : []);
  } catch {
    cache = new Set();
  }
  return cache;
}

export function dismissProduct(productId: string): void {
  const ids = [...read(), productId].slice(-MAX_KEPT);
  cache = new Set(ids);
  try {
    localStorage.setItem(DISMISSED_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Private browsing or a full storage: hidden for this page only.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The dismissed products now, outside of React (for the reactions). */
export function dismissedNow(): ReadonlySet<string> {
  return read();
}

/** The dismissed products; none on the server and during hydration. */
export function useDismissed(): ReadonlySet<string> {
  return useSyncExternalStore(subscribe, read, () => NONE);
}

export function resetDismissedForTests(): void {
  cache = null;
  listeners.clear();
}
