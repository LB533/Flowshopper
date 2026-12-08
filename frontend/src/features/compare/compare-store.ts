'use client';

import { useSyncExternalStore } from 'react';
import { toggleId } from './compare-logic';

// The products chosen for the comparison, kept in this browser only (localStorage): nothing is
// sent to the site server, and the comparison works for a visitor too.
const KEY = 'fs-compare';
const NONE: string[] = [];
const listeners = new Set<() => void>();
let cached: { raw: string | null; ids: string[] } = { raw: null, ids: NONE };

function read(): string[] {
  const raw = window.localStorage.getItem(KEY);
  if (raw === cached.raw) return cached.ids;
  let ids: string[] = NONE;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) ids = parsed.filter((id): id is string => typeof id === 'string');
  } catch {
    // A broken value is forgotten: nothing to compare.
  }
  cached = { raw, ids };
  return ids;
}

function write(ids: string[]): void {
  window.localStorage.setItem(KEY, JSON.stringify(ids));
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Another tab of the store changed the list.
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

/** The products chosen; none on the server and during hydration. */
export function useCompared(): string[] {
  return useSyncExternalStore(subscribe, read, () => NONE);
}

/** Adds or takes out a product; false when 3 are already chosen. */
export function toggleCompared(id: string): boolean {
  const { ids, isRefused } = toggleId(read(), id);
  if (!isRefused) write(ids);
  return !isRefused;
}

/** Chooses exactly these products (the comparison page, after "Remove"). */
export function setCompared(ids: string[]): void {
  write(ids);
}
